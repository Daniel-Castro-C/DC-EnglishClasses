"""Separate per-speaker endpointing; packets are not transcription boundaries."""
from collections import deque
import numpy as np

RATE = 16000
FRAME = 320  # 20 ms
PRE = 20
END = 45
MAX = 1000  # 20 sec, bounded even with no pause


class UtteranceBuffer:
    def __init__(self):
        self.pending = np.empty(0, dtype=np.float32)
        self.position = 0
        self.pre = deque(maxlen=PRE)
        self.frames = []
        self.start = 0
        self.loud = self.quiet = self.voiced = 0
        self.floor = 0.001

    def _emit(self):
        result = None
        if self.frames and self.voiced >= 5:
            result = (self.start / RATE, np.concatenate(self.frames))
        self.frames = []
        self.pre.clear()
        self.loud = self.quiet = self.voiced = 0
        return result

    def _frame(self, frame):
        index = self.position
        self.position += len(frame)
        rms = float(np.sqrt(np.mean(frame * frame)))
        threshold = min(0.015, max(0.0025, self.floor * 3))
        speech = rms >= threshold
        if not self.frames:
            self.pre.append(frame)
            self.loud = self.loud + 1 if speech else 0
            if not speech:
                self.floor = self.floor * 0.95 + rms * 0.05
            if self.loud >= 3:
                self.start = max(0, index - (len(self.pre) - 1) * FRAME)
                self.frames = list(self.pre)
                self.voiced = self.loud
                self.pre.clear()
        else:
            self.frames.append(frame)
            self.voiced += int(speech)
            self.quiet = 0 if speech else self.quiet + 1
            if self.quiet >= END or len(self.frames) >= MAX:
                return self._emit()
        return None

    def feed(self, samples):
        data = np.concatenate((self.pending, np.asarray(samples, dtype=np.float32)))
        n = len(data) // FRAME * FRAME
        self.pending = data[n:].copy()
        output = []
        for i in range(0, n, FRAME):
            item = self._frame(data[i:i + FRAME])
            if item is not None:
                output.append(item)
        return output

    def finish(self):
        output = []
        if self.pending.size:
            item = self._frame(np.pad(self.pending, (0, FRAME - len(self.pending))))
            self.pending = np.empty(0, dtype=np.float32)
            if item is not None:
                output.append(item)
        item = self._emit()
        if item is not None:
            output.append(item)
        return output
