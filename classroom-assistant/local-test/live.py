"""Private two-device streaming proof. No persistence or cloud inference."""
import base64
import binascii
import hmac
import json
import os
import queue
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import tkinter as tk
from tkinter import messagebox

os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["DO_NOT_TRACK"] = "1"
os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"
PORT = 8765
SAMPLES = 16384
MAX_SECONDS = 120
ROLES = ("teacher", "student")


class Session:
    def __init__(self):
        self.token = secrets.token_hex(16)
        self.lock = threading.RLock()
        self.tasks = queue.Queue(maxsize=40)
        self.events = queue.Queue()
        self.state = "ready"
        self.started = self.last = 0
        self.expected = dict.fromkeys(ROLES, 0)

    def abort(self, reason):
        with self.lock:
            if self.state == "aborted":
                return
            self.state = "aborted"
            while True:
                try:
                    self.tasks.get_nowait()
                except queue.Empty:
                    break
            self.events.put(("abort", reason))
            # Wake the worker even when no chunks were queued.
            self.tasks.put_nowait(None)

    def receive(self, data):
        with self.lock:
            kind = data.get("kind")
            now = time.monotonic()
            if kind == "probe":
                return data.get("protocol") == 3 and self.state == "ready"
            if kind == "start" and data.get("protocol") == 3 and self.state == "ready":
                self.state = "running"
                self.started = self.last = now
                self.events.put(("status", "Ao vivo — teste autorizado"))
                return True
            if self.state != "running":
                return False
            if now - self.started > MAX_SECONDS + 15:
                self.abort("Tempo máximo excedido.")
                return False
            if kind == "abort":
                self.abort("Teste cancelado ou conexão alterada. Dados descartados.")
                return True
            if kind == "stop":
                self.state = "draining"
                self.events.put(("status", "Encerrado no navegador. Finalizando os últimos blocos..."))
                try:
                    self.tasks.put_nowait(None)
                    return True
                except queue.Full:
                    self.abort("Fila excedida. Teste descartado.")
                    return False
            if kind != "chunk":
                return False
            role, seq, encoded = data.get("role"), data.get("seq"), data.get("pcm")
            if role not in ROLES or type(seq) is not int or seq != self.expected[role] or seq >= 140:
                self.abort("Sequência de áudio inválida.")
                return False
            if not isinstance(encoded, str) or not 4 <= len(encoded) <= 43692:
                self.abort("Bloco de áudio inválido.")
                return False
            try:
                pcm = base64.b64decode(encoded, validate=True)
            except (ValueError, binascii.Error):
                self.abort("Bloco inválido.")
                return False
            if not 0 < len(pcm) <= SAMPLES * 2 or len(pcm) % 2:
                self.abort("Tamanho de áudio inválido.")
                return False
            try:
                self.tasks.put_nowait((role, seq, pcm))
            except queue.Full:
                self.abort("O processamento não acompanhou a captura. Teste descartado.")
                return False
            self.expected[role] += 1
            self.last = now
            return True

    def watchdog(self):
        with self.lock:
            if self.state == "running" and (time.monotonic() - self.last > 15 or time.monotonic() - self.started > MAX_SECONDS + 15):
                self.abort("A conexão local foi interrompida. Teste descartado.")


def handler_for(session):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def setup(self):
            super().setup()
            self.connection.settimeout(5)

        def do_POST(self):
            status = 403
            reason = "code-or-host"
            if (self.path == "/live" and self.headers.get("Host") == f"127.0.0.1:{PORT}"
                    and hmac.compare_digest(self.headers.get("X-DC-Test-Token", "").encode(), session.token.encode())
                    and self.headers.get("Content-Type") == "application/json"):
                try:
                    size = int(self.headers.get("Content-Length", "0"))
                    if not 0 < size <= 48000:
                        raise ValueError("Invalid size")
                    data = json.loads(self.rfile.read(size))
                    if not isinstance(data, dict):
                        status, reason = 400, "bad-request"
                    elif data.get("kind") in ("start", "probe") and data.get("protocol") != 3:
                        status, reason = 409, "protocol"
                    elif session.receive(data):
                        status, reason = 200, "ok"
                    else:
                        status, reason = 409, "session-" + session.state
                except (ValueError, UnicodeError, OSError, TypeError):
                    status, reason = 400, "bad-request"
            if status != 200:
                print(f"Conexao local: HTTP {status} ({reason})", flush=True)
            self.send_response(status)
            self.send_header("X-DC-Status", reason)
            self.send_header("Content-Length", "0")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
    return Handler


def transcribe_worker(session, model):
    import numpy as np
    from utterance import UtteranceBuffer
    buffers = {role: UtteranceBuffer() for role in ROLES}

    def infer(role, utterances):
        for offset, audio in utterances:
            with session.lock:
                if session.state == "aborted":
                    return
            segments, _ = model.transcribe(
                audio, language="en", beam_size=5, vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 500, "speech_pad_ms": 250},
                condition_on_previous_text=False, temperature=0.0,
            )
            segments = [s for s in segments if s.text.strip()]
            if segments:
                row = (offset + segments[0].start, role, " ".join(s.text.strip() for s in segments))
                with session.lock:
                    if session.state != "aborted":
                        session.events.put(("rows", [row]))

    try:
        while True:
            task = session.tasks.get()
            with session.lock:
                if session.state == "aborted":
                    return
            if task is None:
                for role in ROLES:
                    infer(role, buffers[role].finish())
                with session.lock:
                    if session.state == "draining":
                        session.state = "finished"
                        session.events.put(("status", "Teste concluído. Texto apenas nesta janela."))
                return
            role, seq, pcm = task
            audio = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
            infer(role, buffers[role].feed(audio))
    except Exception as exc:
        print("Falha na inferência:", type(exc).__name__, flush=True)
        session.abort("Falha no Whisper. Reinicie o teste.")


def main():
    root = tk.Tk()
    root.withdraw()
    if not messagebox.askyesno("DC Classroom Assistant", "Este teste é somente para você, nos seus dois dispositivos. Sem alunos ou terceiros. Continuar?"):
        root.destroy()
        return
    home = Path(os.environ["LOCALAPPDATA"]) / "DCClassroomAssistant" / "selftest"
    small = messagebox.askyesnocancel(
        "Modelo de transcrição",
        "SIM: Whisper Small.en (recomendado, maior precisão em inglês; primeiro download gratuito de cerca de 485 MB).\n"
        "NÃO: Whisper Base já instalado (mais rápido, para comparação).\n"
        "CANCELAR: sair."
    )
    if small is None:
        root.destroy()
        return
    model_name = "small.en" if small else "base"
    model_dir = home / ("model-small-en" if small else "model-base")
    if not (model_dir / ".ready").exists():
        if not small:
            messagebox.showerror("Modelo local", "Execute TESTAR_TRANSCRICAO.cmd primeiro para preparar o modelo Base.")
            root.destroy()
            return
        print("Baixando Whisper Small.en — apenas o modelo, nenhum áudio...", flush=True)
        from faster_whisper.utils import download_model
        model_dir.mkdir(parents=True, exist_ok=True)
        download_model("small.en", output_dir=str(model_dir))
        (model_dir / ".ready").touch()
    print(f"Carregando Whisper {model_name} localmente...", flush=True)
    from faster_whisper import WhisperModel
    model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
    session = Session()
    print("Versao 0.4.2 — protocolo 3 — porta local 8765", flush=True)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler_for(session))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    threading.Thread(target=transcribe_worker, args=(session, model), daemon=True).start()
    root.title("DC Classroom Assistant 0.4.2 — Teste ao vivo")
    root.geometry("760x550")
    root.minsize(580, 400)
    root.configure(bg="#e9eee8")
    tk.Label(root, text="Transcrição ao vivo", bg="#e9eee8", fg="#1e3d2f", font=("Segoe UI", 20, "bold")).pack(pady=(15, 3))
    status = tk.StringVar(value=f"Pronto — Whisper {model_name} — aguardando confirmação")
    tk.Label(root, textvariable=status, bg="#e9eee8", fg="#1e3d2f", wraplength=650, font=("Segoe UI", 11)).pack(pady=6)
    codebar = tk.Frame(root, bg="#e9eee8")
    codebar.pack(pady=8)
    tk.Label(codebar, text="Código:", bg="#e9eee8").pack(side="left")
    field = tk.Entry(codebar, width=36, font=("Consolas", 11))
    field.insert(0, session.token)
    field.configure(state="readonly")
    field.pack(side="left", padx=5)
    def copy():
        root.clipboard_clear()
        root.clipboard_append(session.token)
        root.update_idletasks()
    tk.Button(codebar, text="Copiar código", command=copy).pack(side="left")
    tk.Label(root, text="Cole o código na extensão do Edge. As falas aparecem após uma pausa.", bg="#e9eee8").pack()
    body = tk.Frame(root, bg="#e9eee8")
    body.pack(fill="both", expand=True, padx=18, pady=12)
    scroll = tk.Scrollbar(body)
    widget = tk.Text(body, wrap="word", font=("Segoe UI", 13), padx=15, pady=10, yscrollcommand=scroll.set, state="disabled")
    scroll.config(command=widget.yview)
    scroll.pack(side="right", fill="y")
    widget.pack(side="left", fill="both", expand=True)
    widget.tag_config("teacher", foreground="#526075", font=("Segoe UI", 10, "bold"))
    widget.tag_config("student", foreground="#1e3d2f", font=("Segoe UI", 10, "bold"))
    rows = []
    def render():
        widget.config(state="normal")
        widget.delete("1.0", "end")
        for ts, role, text in sorted(rows):
            widget.insert("end", f"{int(ts)//60:02d}:{int(ts)%60:02d}  {role.upper()}\n", role)
            widget.insert("end", text + "\n\n")
        widget.config(state="disabled")
        widget.see("end")
    def discard():
        session.abort("Teste descartado. Reinicie o aplicativo para testar novamente.")
    def poll():
        session.watchdog()
        changed = False
        while True:
            try:
                kind, value = session.events.get_nowait()
            except queue.Empty:
                break
            if kind == "rows":
                rows.extend(value)
                changed = True
            elif kind == "abort":
                rows.clear()
                changed = True
                status.set(value)
            else:
                status.set(value)
        if changed:
            render()
        root.after(150, poll)
    def close():
        session.abort("Fechado")
        server.shutdown()
        server.server_close()
        root.destroy()
    tk.Button(root, text="Cancelar e descartar", command=discard).pack(pady=(0, 12))
    root.protocol("WM_DELETE_WINDOW", close)
    root.deiconify()
    poll()
    root.mainloop()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Falha no teste ao vivo: {exc}", flush=True)
        try:
            messagebox.showerror("Falha no teste ao vivo", str(exc))
        except Exception:
            pass
        raise SystemExit(1)
