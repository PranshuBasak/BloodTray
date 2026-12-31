// One source of sound laid on the clock of the pictures. A sound card counts its samples with a quartz of
// its own, which runs up to some hundred millionths faster or slower than Windows' clock: in ten minutes
// that is tens of milliseconds. So every packet is put where the time that Windows gives with it says, and
// a difference that grows slowly is taken out by stretching packets by a sample or two, which nobody hears.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>

namespace bloodtray_record {

constexpr int RATE = 48000;

// How many samples 100 ns times `hns` are.
inline int64_t samples_of(long long hns) { return hns * 6 / 1250; }

class Timeline {
    static constexpr int64_t kRoom = 4 * RATE;  // Of the ring, in samples of both channels.
    static constexpr int64_t kGap = RATE * 30 / 1000;  // From here on it is a gap and no drift.
    static constexpr int64_t kSmallGap = RATE * 2 / 1000;
    std::vector<float> ring_ = std::vector<float>(size_t(kRoom) * 2);
    int64_t next_ = -1;   // Where the next sample goes, -1 before the first.
    double error_ = 0;    // How far that is behind the clock, smoothed.
    std::vector<float> bent_;

    void write(const float* x, int64_t n) {
        for (int64_t i = 0; i < n; i++, next_++) {
            float* to = &ring_[size_t(next_ % kRoom) * 2];
            to[0] = x ? x[i * 2] : 0;
            to[1] = x ? x[i * 2 + 1] : 0;
        }
    }
    void jump(int64_t at) {
        if (next_ < 0 || at - next_ > kRoom) next_ = std::max<int64_t>(at - kRoom, 0);
        if (at > next_) write(nullptr, at - next_);
        error_ = 0;
    }

public:
    // `n` samples of both channels whose first one belongs to the time `at`, both in samples since the
    // start. `x` is null for silence. `broken` is a packet before which Windows has lost some.
    void put(const float* x, int64_t n, int64_t at, bool broken) {
        if (n <= 0 || at + n <= 0) return;
        if (at < 0) {
            if (x) x += -at * 2;
            n += at;
            at = 0;
        }
        const int64_t off = next_ < 0 ? kGap : at - next_;
        if (next_ < 0 || off >= kGap || (broken && off >= kSmallGap)) {
            jump(at);
        } else if (off <= -kGap || (broken && off <= -kSmallGap)) {
            // Something of it is there already.
            const int64_t known = std::min(-off, n);
            if (x) x += known * 2;
            n -= known;
            error_ = 0;
            if (n <= 0) return;
        } else {
            // Single stamps can be a little off, their middle is not.
            error_ += (double(off) - error_) * std::min(1.0, double(n) / (RATE / 2));
            // Half a hundredth is nothing to the ear. What stands more than 5 ms off is not drift but the rest
            // of a gap, and goes within a second.
            const int64_t most = std::max<int64_t>(n / (std::fabs(error_) > RATE / 200 ? 50 : 200), 1);
            const int64_t bend = std::clamp<int64_t>(int64_t(std::lround(error_ * 0.1)), -most, most);
            if (bend && n + bend > 1 && n > 1) {
                const int64_t m = n + bend;
                if (x) {
                    bent_.resize(size_t(m) * 2);
                    for (int64_t i = 0; i < m; i++) {
                        const double p = double(i) * double(n - 1) / double(m - 1);
                        const int64_t a = std::min<int64_t>(int64_t(p), n - 2);
                        const float t = float(p - double(a));
                        for (int c = 0; c < 2; c++) bent_[size_t(i) * 2 + c] = x[a * 2 + c] * (1 - t) + x[a * 2 + 2 + c] * t;
                    }
                    x = bent_.data();
                }
                error_ -= double(bend);
                n = m;
            }
        }
        write(x, n);
    }
    // The end of what is known.
    int64_t end() const { return next_; }
    // Adds `n` samples from `at` on to `to`, louder or quieter by `gain`. What is not known is silent.
    void mix(float* to, int64_t at, int64_t n, float gain) const {
        const int64_t from = std::max({at, next_ - kRoom, int64_t(0)}), until = std::min(at + n, next_);
        for (int64_t i = from; i < until; i++) {
            const float* x = &ring_[size_t(i % kRoom) * 2];
            to[(i - at) * 2] += x[0] * gain;
            to[(i - at) * 2 + 1] += x[1] * gain;
        }
    }
    void forget() { next_ = -1; error_ = 0; }
};

}  // namespace bloodtray_record
