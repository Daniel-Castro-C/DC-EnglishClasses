"""Manual offline inference on the two explicitly authorized self-test files."""
import os
from pathlib import Path
from time import perf_counter
import tkinter as tk
from tkinter import filedialog, messagebox

os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
os.environ["DO_NOT_TRACK"] = "1"

def main():
    root = tk.Tk()
    root.withdraw()
    if not messagebox.askyesno("DC Classroom Assistant", "Este teste é apenas para os áudios dos seus dois dispositivos. Não selecione gravações de alunos. Continuar?"):
        return
    paths = {}
    for role in ("teacher", "student"):
        path = filedialog.askopenfilename(title=f"Selecione dc-selftest-{role}.webm", filetypes=[("Áudio WebM", "*.webm")], initialdir=str(Path.home() / "Downloads"))
        if not path:
            return
        if not Path(path).name.lower().startswith(f"dc-selftest-{role}"):
            messagebox.showerror("Arquivo incorreto", f"Selecione o arquivo dc-selftest-{role}.webm.")
            return
        paths[role] = Path(path)
    if paths["teacher"].resolve() == paths["student"].resolve():
        messagebox.showerror("Arquivos", "Selecione dois arquivos distintos.")
        return
    from faster_whisper import WhisperModel
    from faster_whisper.utils import download_model
    model_dir = Path(os.environ["LOCALAPPDATA"]) / "DCClassroomAssistant" / "selftest" / "model-base"
    marker = model_dir / ".ready"
    if not marker.exists():
        if not messagebox.askyesno("Modelo local", "Primeira execução: baixar o modelo Whisper Base gratuitamente? Apenas o modelo será baixado. Nenhum áudio será enviado."):
            return
        print("Baixando modelo aberto Whisper Base...", flush=True)
        model_dir.mkdir(parents=True, exist_ok=True)
        download_model("base", output_dir=str(model_dir))
        marker.touch()
    print("Transcrevendo localmente pela CPU...", flush=True)
    model = WhisperModel(str(model_dir), device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
    output = []
    for role, path in paths.items():
        t = perf_counter()
        segments, _ = model.transcribe(str(path), language="en", beam_size=3, vad_filter=True, condition_on_previous_text=False)
        text = " ".join(s.text.strip() for s in segments).strip() or "[No speech detected]"
        output.append(f"{role.upper()} ({perf_counter()-t:.1f}s)\n{text}")
    root.deiconify()
    root.title("DC Classroom Assistant — Resultado do teste")
    root.geometry("680x330")
    root.configure(bg="#e9eee8")
    tk.Label(root, text="Transcrição local — teste de trilhas", font=("Segoe UI", 17, "bold"), bg="#e9eee8", fg="#1e3d2f").pack(pady=14)
    widget = tk.Text(root, wrap="word", font=("Segoe UI", 13), padx=14, pady=14)
    widget.insert("1.0", "\n\n".join(output))
    widget.configure(state="disabled")
    widget.pack(fill="both", expand=True, padx=18, pady=8)
    tk.Button(root, text="Fechar", command=root.destroy).pack(pady=10)
    root.mainloop()

if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"Falha no teste: {exc}", flush=True)
        try:
            messagebox.showerror("Falha no teste", str(exc))
        except Exception:
            pass
        raise SystemExit(1)
