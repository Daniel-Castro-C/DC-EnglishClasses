import base64
import json
import threading
import time
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from unittest.mock import patch

from live import Session, handler_for, SAMPLES


def chunk(role="teacher", seq=0, count=16):
    return {"kind": "chunk", "role": role, "seq": seq,
            "pcm": base64.b64encode(b"\x00\x00" * count).decode()}


class LiveTest(unittest.TestCase):
    def test_roles_and_finish(self):
        s = Session()
        self.assertFalse(s.receive(chunk()))
        self.assertTrue(s.receive({"kind": "start", "protocol": 3}))
        self.assertTrue(s.receive(chunk("teacher")))
        self.assertTrue(s.receive(chunk("student", count=SAMPLES)))
        self.assertEqual(s.tasks.get_nowait()[:2], ("teacher", 0))
        self.assertEqual(s.tasks.get_nowait()[:2], ("student", 0))
        self.assertTrue(s.receive({"kind": "stop"}))
        self.assertIsNone(s.tasks.get_nowait())
        self.assertFalse(s.receive(chunk("teacher", 1)))
        self.assertFalse(s.receive({"kind": "start", "protocol": 3}))

    def test_sequence_failure(self):
        s = Session()
        s.receive({"kind": "start", "protocol": 3})
        s.receive(chunk())
        self.assertFalse(s.receive(chunk()))
        self.assertEqual(s.state, "aborted")
        self.assertIsNone(s.tasks.get_nowait())

    def test_timeout(self):
        s = Session()
        s.receive({"kind": "start", "protocol": 3})
        s.last -= 16
        s.watchdog()
        self.assertEqual(s.state, "aborted")

    def test_queue_limit(self):
        s = Session()
        s.receive({"kind": "start", "protocol": 3})
        for i in range(40):
            self.assertTrue(s.receive(chunk(seq=i)))
        self.assertFalse(s.receive(chunk(seq=40)))
        self.assertEqual(s.state, "aborted")

    def test_invalid_data(self):
        for value in [{"role": []}, {"seq": True}, {"pcm": "!!!!"}, {"pcm": "AA=="}]:
            s = Session()
            s.receive({"kind": "start", "protocol": 3})
            data = chunk()
            data.update(value)
            self.assertFalse(s.receive(data))
            self.assertEqual(s.state, "aborted")

    def test_loopback_token(self):
        s = Session()
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler_for(s))
        port = server.server_address[1]
        t = threading.Thread(target=server.serve_forever, daemon=True)
        t.start()
        def post(token, data):
            c = HTTPConnection("127.0.0.1", port, timeout=2)
            try:
                c.request("POST", "/live", json.dumps(data),
                          {"X-DC-Test-Token": token, "Content-Type": "application/json"})
                r = c.getresponse()
                r.read()
                return r.status
            finally:
                c.close()
        try:
            with patch("live.PORT", port):
                self.assertEqual(post("wrong", {"kind": "start", "protocol": 3}), 403)
                self.assertEqual(s.state, "ready")
                self.assertEqual(post(s.token, {"kind": "probe", "protocol": 2}), 409)
                self.assertEqual(post(s.token, {"kind": "probe", "protocol": 3}), 200)
                self.assertEqual(s.state, "ready")
                self.assertEqual(post(s.token, {"kind": "start", "protocol": 3}), 200)
                self.assertEqual(post(s.token, {"kind": "probe", "protocol": 3}), 409)
                self.assertEqual(post(s.token, chunk("student")), 200)
                self.assertEqual(post(s.token, {"kind": "abort"}), 200)
                self.assertEqual(s.state, "aborted")
        finally:
            server.shutdown()
            server.server_close()
            t.join()


if __name__ == "__main__":
    unittest.main()
