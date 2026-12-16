import unittest
import numpy as np
from utterance import UtteranceBuffer, RATE
from live import SAMPLES


def sound(seconds, volume=0.04):
    return np.full(round(seconds * RATE), volume, dtype=np.float32)


class TestUtterance(unittest.TestCase):
    def test_speech_across_packet_boundary_is_one_utterance(self):
        source = np.concatenate([sound(0.6, 0), sound(1.0), sound(0.3, 0), sound(1.3), sound(1.2, 0)])
        buffer = UtteranceBuffer()
        rows = []
        for i in range(0, len(source), SAMPLES):
            rows.extend(buffer.feed(source[i:i+SAMPLES]))
        rows.extend(buffer.finish())
        self.assertEqual(len(rows), 1)
        offset, audio = rows[0]
        self.assertAlmostEqual(offset, 0.26, delta=0.1)
        self.assertAlmostEqual(np.count_nonzero(audio) / RATE, 2.3, delta=0.02)

    def test_independent_roles_and_silence(self):
        teacher, student = UtteranceBuffer(), UtteranceBuffer()
        self.assertFalse(teacher.feed(sound(2, 0)))
        self.assertFalse(student.feed(sound(1)))
        self.assertFalse(teacher.finish())
        self.assertEqual(len(student.finish()), 1)

    def test_two_turns_separated_by_pause(self):
        source = np.concatenate([sound(1), sound(1.2, 0), sound(1.3), sound(1.2, 0)])
        buffer = UtteranceBuffer()
        rows = buffer.feed(source) + buffer.finish()
        self.assertEqual(len(rows), 2)
        self.assertGreater(rows[1][0], 1.7)

    def test_long_speech_bounded(self):
        buffer = UtteranceBuffer()
        rows = buffer.feed(sound(25)) + buffer.finish()
        self.assertEqual(len(rows), 2)
        self.assertLessEqual(len(rows[0][1]), 20 * RATE)
        self.assertAlmostEqual(sum(len(x[1]) for x in rows)/RATE, 25, delta=0.05)

    def test_short_noise_ignored(self):
        buffer = UtteranceBuffer()
        self.assertFalse(buffer.feed(np.concatenate([sound(0.04), sound(2, 0)])))
        self.assertFalse(buffer.finish())


if __name__ == '__main__':
    unittest.main()
