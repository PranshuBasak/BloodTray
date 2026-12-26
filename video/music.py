"""The film's music, made from nothing: 48 seconds at 120 beats a minute. Run: python music.py music.wav"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

R = 44100
LENGTH = 48.5
N = int(R * LENGTH)
rng = np.random.default_rng(7)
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


# A minor, F, C, G: two seconds each. The numbers are piano keys.
CHORDS = [([57, 60, 64, 71], 33), ([53, 57, 60, 67], 29), ([55, 60, 64, 67], 36), ([55, 59, 62, 69], 31)]
for bar in range(24):
    at = bar * 2
    notes, root = CHORDS[bar % 4]
    quiet = bar < 4 or bar in (15, 16)
    put(pad(notes, 2.4, 650 if bar < 4 else 1100 if quiet else 1900), at, 0.34 if quiet else 0.4, 0, 0.5)
    if bar >= 2:
        for i in range(8):
            n = notes[[0, 2, 1, 3, 2, 0, 3, 1][i]] + (24 if i in (3, 6) else 12)
            put(pluck(n), at + i * 0.25, (0.1 if bar < 4 else 0.17) * (1 if i % 2 == 0 else 0.75), [-0.5, 0.5][i % 2], 0.6)
    if 4 <= bar < 15 or 17 <= bar < 23:
        for beat in range(4):
            put(kick(), at + beat * 0.5, 0.62)
            put(hat(), at + beat * 0.5 + 0.25, 0.13, 0.25)
            if bar >= 8:
                put(hat(120), at + beat * 0.5 + 0.125, 0.05, -0.3)
                put(hat(120), at + beat * 0.5 + 0.375, 0.05, -0.3)
            if beat % 2 and bar >= 6:
                put(clap(), at + beat * 0.5, 0.2, 0, 0.35)
        for beat in range(4):
            put(bass(root, 0.21), at + beat * 0.5 + 0.25, 0.3)
    elif bar in (15, 16):
        put(bass(root, 1.9), at, 0.2)

# What is seen is heard.
for i in range(3):
    put(tick(), 0.1 + i * 0.75, 0.34, 0, 0.4)
put(whoosh(0.5), 3.5, 0.12)
for i, n in enumerate((69, 76, 81)):
    put(pluck(n, 1.4), 5 + i * 0.09, 0.26, 0.4, 0.9)  # the light goes on
put(tick(), 7.45, 0.6, 0.5, 0.2)
put(rise(1.2), 6.45, 0.13)
put(hitting(), 7.6, 0.5, 0, 0.3)
put(whoosh(), 11.4, 0.2)
put(whoosh(1.0), 13, 0.26)
for bar in range(4):
    put(whoosh(0.55), 15.85 + bar * 2, 0.15, [-0.4, 0.4][bar % 2])
put(rise(2), 22, 0.12)
put(hitting(), 24, 0.42, 0, 0.3)
put(rise(3.7), 30.1, 0.18)
put(hitting(), 34, 0.55, 0, 0.3)
put(whoosh(0.8), 38.2, 0.2)
put(rise(1.6), 41.4, 0.12)
put(hitting(), 43, 0.55, 0, 0.4)
for i, n in enumerate((69, 72, 76, 81, 88)):
    put(pluck(n, 2), 43 + i * 0.07, 0.2, (i - 2) / 4, 0.9)
put(pad([57, 60, 64, 69], 3.4, 1500), 45.1, 0.26, 0, 0.7)

# A room: noise that dies away.
t = span(1.9)
for side in range(2):
    room = high(low(rng.standard_normal(len(t)), 5200), 250) * np.exp(-t * 3.4)
    size = 2 ** int(np.ceil(np.log2(N + len(t))))
    tail = np.fft.irfft(np.fft.rfft(wet[:, side], size) * np.fft.rfft(room, size), size)[:N]
    mix[:, side] += tail * 0.016

t = np.arange(N) / R
mix *= np.minimum(1, np.clip((48.2 - t) / 2.2, 0, 1))[:, None]
mix = np.tanh(mix * 1.25)
mix *= 0.89 / np.abs(mix).max()
wavfile.write(sys.argv[1], R, (mix * 32767).astype(np.int16))
print("peak", np.abs(mix).max(), "loudness (rms, dB)", 20 * np.log10(np.sqrt((mix**2).mean())))
