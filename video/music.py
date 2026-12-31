"""The film's music, made from nothing: 60 seconds at 120 beats a minute. Run: python music.py music.wav"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

R = 44100
LENGTH = 60.5
N = int(R * LENGTH)
rng = np.random.default_rng(103)
mix = np.zeros((N, 2))
wet = np.zeros((N, 2))


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def put(sound, at, gain=1.0, pan=0.0, send=0.0):
    i = int(at * R)
    sound = sound[: max(0, N - i)]
    sides = np.stack([sound * np.cos((pan + 1) * np.pi / 4), sound * np.sin((pan + 1) * np.pi / 4)], 1) * gain * 1.41
    mix[i : i + len(sound)] += sides
    wet[i : i + len(sound)] += sides * send


def low(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=R, output="sos"), x)


def high(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=R, output="sos"), x)


def span(seconds):
    return np.arange(int(R * seconds)) / R


def pad(notes, seconds, bright):
    t = span(seconds)
    x = sum(2 * ((hz(n) * d * t + p) % 1) - 1 for n in notes for d, p in ((0.996, 0.1), (1, 0.4), (1.0045, 0.8)))
    ramp = np.minimum(1, np.minimum(t / 0.5, (seconds - t) / 0.45))
    return low(x, bright, 4) * ramp / (3 * len(notes))


def pluck(note, seconds=0.7):
    t = span(seconds)
    f = hz(note)
    return (np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 16) * np.sin(4 * np.pi * f * t)) * np.exp(-t * 7)) * np.minimum(1, t / 0.003)


def kick():
    t = span(0.35)
    return np.sin(2 * np.pi * (48 * t + 5.2 * (1 - np.exp(-t * 32)))) * np.exp(-t * 9)


def hat(decay=70):
    t = span(0.12)
    return high(rng.standard_normal(len(t)), 7500) * np.exp(-t * decay)


def clap():
    t = span(0.3)
    x = rng.standard_normal(len(t))
    return high(low(x, 6500), 900) * (np.exp(-t * 20) + 0.7 * np.exp(-((t - 0.012) % 0.4) * 60)) * 0.6


def bass(note, seconds):
    t = span(seconds)
    x = np.sin(2 * np.pi * hz(note) * t) + 0.35 * np.sin(4 * np.pi * hz(note) * t)
    return np.tanh(1.4 * x) * np.minimum(1, np.minimum(t / 0.01, (seconds - t) / 0.05))


def rise(seconds):
    t = span(seconds)
    x = high(rng.standard_normal(len(t)), 900) * (t / seconds) ** 2.6
    f = 180 * 2 ** (2.2 * t / seconds)
    return 0.55 * x + 0.35 * np.sin(2 * np.pi * np.cumsum(f) / R) * (t / seconds) ** 2


def hitting():
    t = span(2.6)
    return 0.9 * np.sin(2 * np.pi * (38 * t + 7 * (1 - np.exp(-t * 18)))) * np.exp(-t * 2.2) + 0.35 * low(rng.standard_normal(len(t)), 1400) * np.exp(-t * 4.5)


def whoosh(seconds=0.7):
    t = span(seconds)
    x = rng.standard_normal(len(t))
    return (low(high(x, 500), 3800)) * np.sin(np.pi * t / seconds) ** 2


def tick():
    t = span(0.05)
    return high(rng.standard_normal(len(t)), 2500) * np.exp(-t * 160) + 0.5 * np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 130)


def lub(deep=1.0):
    """A heart: two dull blows, the second lighter."""
    t = span(0.55)
    one = np.sin(2 * np.pi * (44 * t + 1.9 * (1 - np.exp(-t * 34)))) * np.exp(-t * 13) * np.minimum(1, t / 0.004)
    two = np.zeros(len(t))
    late = int(0.2 * R)
    two[late:] = one[: len(t) - late] * 0.62
    skin = low(rng.standard_normal(len(t)), 420) * np.exp(-t * 30) * 0.5
    return (one + two + skin) * deep


def growl(note, seconds):
    """The bass of this film: two saws a little apart, closing."""
    t = span(seconds)
    f = hz(note)
    x = 2 * ((f * t) % 1) - 1 + 2 * ((f * 1.006 * t + 0.3) % 1) - 1
    dull, clear = low(x, 260, 2), low(x, 1500, 2)
    x = dull + clear * np.exp(-t * 11) * 0.7 + 0.9 * np.sin(2 * np.pi * f * t)
    return np.tanh(x) * np.minimum(1, np.minimum(t / 0.006, (seconds - t) / 0.03))


def stab(notes):
    t = span(0.5)
    x = sum(2 * ((hz(n) * d * t + p) % 1) - 1 for n in notes for d, p in ((0.995, 0.2), (1.005, 0.7)))
    return low(x, 2600, 2) * np.exp(-t * 9) * np.minimum(1, t / 0.004) / len(notes)


# D minor, B flat, F, C: two seconds each. The numbers are piano keys.
CHORDS = [([50, 57, 62, 65], 26), ([53, 58, 62, 65], 22), ([53, 57, 60, 69], 29), ([52, 55, 60, 67], 24)]
STILL = (0, 1, 2, 3, 21, 22)  # the hook, the icon, and "Your files stay on your PC."
for bar in range(27):
    at = bar * 2
    notes, root = CHORDS[bar % 4]
    if bar >= 2:
        put(pad(notes, 2.4, 700 if bar in STILL else 1700), at, 0.3 if bar in STILL else 0.33, 0, 0.5)
    if bar in STILL:
        continue
    full = 18 <= bar < 21
    if bar == 13:  # a breath, while text is picked from a picture
        put(growl(root + 12, 1.9), at, 0.16)
        continue
    for beat in range(4):
        put(kick(), at + beat * 0.5, 0.66)
        put(hat(), at + beat * 0.5 + 0.25, 0.14, 0.25)
        if beat % 2 and bar >= 6:
            put(clap(), at + beat * 0.5, 0.21, 0, 0.35)
        if bar >= 8:
            put(hat(130), at + beat * 0.5 + 0.125, 0.05, -0.3)
            put(hat(130), at + beat * 0.5 + 0.375, 0.06, -0.3)
    # Off the beat, so that the drum has its place.
    for i, up in ((1, 0), (2, 0), (3, 12), (5, 0), (6, 0), (7, 0), (9, 0), (10, 12), (11, 0), (13, 0), (14, 0), (15, 12)):
        put(growl(root + 12 + (up if bar >= 6 else 0), 0.115), at + i * 0.125, 0.25)
    for i in (0, 3, 6, 11) if bar % 2 == 0 else (0, 3, 6, 10, 14):
        put(stab([n + 12 for n in notes]), at + i * 0.125, 0.3 if full else 0.21, [-0.35, 0.35][i % 2], 0.55)
    if bar >= 10:
        for i in range(8):
            put(pluck(notes[[0, 2, 1, 3, 2, 3, 1, 2][i]] + 24), at + i * 0.25, 0.13 if full else 0.09, [-0.6, 0.6][i % 2], 0.6)

# What is seen is heard. First the heart, once for each word.
put(pad([38, 45, 50], 4.4, 300), 0, 0.3, 0, 0.4)
for i in range(4):
    put(lub(), i * 0.75, 0.95, 0, 0.25)
    put(tick(), i * 0.75, 0.2, 0, 0.5)
t = span(0.9)  # the line goes flat
put(np.sin(2 * np.pi * 880 * t) * np.minimum(1, np.minimum(t / 0.02, (0.9 - t) / 0.5)), 3.05, 0.045, 0, 0.5)
put(whoosh(0.7), 3.3, 0.14)
for i in range(3):
    put(lub(), 5 + i, 0.8, 0.3, 0.3)
for i, n in enumerate((69, 74, 77)):
    put(pluck(n, 1.4), 5 + i * 0.09, 0.22, 0.4, 0.9)  # the light goes on
put(tick(), 7.45, 0.6, 0.5, 0.2)
put(rise(1.4), 6.25, 0.13)
put(hitting(), 7.65, 0.5, 0, 0.3)
put(whoosh(0.7), 11.45, 0.24)
put(hitting(), 12, 0.32, 0, 0.3)
for i in range(3):
    put(tick(), 12.95 + i * 0.1, 0.25, -0.4)
put(tick(), 13.93, 0.8, -0.3, 0.3)  # the keys
put(hitting(), 14, 0.34, 0, 0.3)
put(whoosh(0.6), 15.6, 0.24)
for i in range(8):
    put(tick(), 16.5 + i * 0.375, 0.24, -0.4, 0.2)
for i, n in enumerate((74, 81)):
    put(pluck(n, 1), 18 + i * 0.5, 0.24, 0.3, 0.7)
put(whoosh(0.6), 19.7, 0.2)
for i, n in enumerate((62, 65, 69, 72, 74)):
    put(pluck(n + 12, 0.9), 21 + i, 0.26, 0, 0.7)
put(whoosh(0.9), 26.4, 0.13, 0.3)
put(tick(), 27.45, 0.7, 0.3, 0.3)
put(pluck(81, 1.2), 27.5, 0.22, 0, 0.8)
put(whoosh(0.4), 28.4, 0.16)
for i in range(7):
    put(pluck([62, 65, 69, 72, 74, 77, 81][i], 0.5), 30.25 + i * 0.125, 0.19, i / 6 - 0.2, 0.5)
put(whoosh(0.7), 31.4, 0.2)
put(whoosh(0.5), 32.85, 0.16)
put(rise(1.8), 34.2, 0.14)
put(hitting(), 36, 0.46, 0, 0.3)
for n in range(43):  # 60 to 103, each heard: the same course as the number's
    p = (n + 0.5) / 43
    eased = np.sqrt(p / 2) if p < 0.5 else 1 - np.sqrt((1 - p) / 2)
    put(tick(), 37 + 1.95 * eased, 0.1 + 0.12 * p, np.sin(n) * 0.5)
put(hitting(), 39, 0.55, 0, 0.35)
put(whoosh(0.8), 41.2, 0.24)
for i in range(4):
    put(lub(), 42 + i, 0.75, 0, 0.3)
for i in range(3):
    put(tick(), 43.5 + i * 0.5, 0.3, -0.3, 0.4)
put(rise(2.6), 43.4, 0.16)
put(hitting(), 46, 0.55, 0, 0.3)
put(whoosh(0.7), 49.8, 0.2)
put(rise(1.8), 52.2, 0.13)
put(hitting(), 54, 0.6, 0, 0.4)
for i, n in enumerate((62, 65, 69, 74, 81)):
    put(pluck(n + 12, 2.4), 54 + i * 0.07, 0.2, (i - 2) / 4, 0.9)
put(pad([50, 57, 62, 65], 3.2, 1500), 54, 0.34, 0, 0.6)
put(pad([50, 57, 62, 66], 3.4, 1300), 56.6, 0.3, 0, 0.7)  # it ends in major
for i in range(4):
    put(lub(), 56 + i, 0.8 - i * 0.12, 0, 0.3)

# A room: noise that dies away.
t = span(1.9)
for side in range(2):
    room = high(low(rng.standard_normal(len(t)), 5200), 250) * np.exp(-t * 3.4)
    size = 2 ** int(np.ceil(np.log2(N + len(t))))
    tail = np.fft.irfft(np.fft.rfft(wet[:, side], size) * np.fft.rfft(room, size), size)[:N]
    mix[:, side] += tail * 0.016

t = np.arange(N) / R
mix *= np.minimum(1, np.clip((60.0 - t) / 2.0, 0, 1))[:, None]
mix = np.tanh(mix * 1.25)
mix *= 0.89 / np.abs(mix).max()
wavfile.write(sys.argv[1], R, (mix * 32767).astype(np.int16))
print("peak", np.abs(mix).max(), "loudness (rms, dB)", 20 * np.log10(np.sqrt((mix**2).mean())))
