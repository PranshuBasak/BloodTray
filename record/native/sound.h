// The sound of a recording, see sound.cpp.
#pragma once
#include <atomic>
#include <condition_variable>
#include <deque>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include "timeline.h"

namespace bloodtray_record {

// 20 ms of 48 kHz, two channels.
constexpr int BLOCK = RATE / 50;
using Pcm = std::vector<int16_t>;

struct Block {
    int64_t index;  // Its time is `index` * 20 ms.
    std::shared_ptr<const Pcm> pcm;
};

// Gets every block, in order.
struct Listener {
    virtual ~Listener() {}
    virtual void block(const Block& b) = 0;
    virtual void ended() = 0;
};

// Where the sound comes from.
enum SoundKind { DEVICES = 0, PROCESS = 1, TONE = 2, LOST = 3 };

struct SoundParams {
    long long zero = 0;
    int kind = DEVICES;
    unsigned process = 0;           // For PROCESS: whose sound, for tests.
    bool system = true, mic = false;
    int system_gain = 100, mic_gain = 100;  // In percent.
    std::wstring output, input;     // Devices by Windows' names for them, empty for the usual ones.
};

class Sound {
public:
    explicit Sound(const SoundParams& p);
    ~Sound();
    void set(bool system, int system_gain, bool mic, int mic_gain);
    void keep(size_t blocks);
    // From now on `l` gets the blocks, after those of the last while that lie at or after `from`.
    void listen(const std::shared_ptr<Listener>& l, long long from);
    // Bit 0: the computer's sound was lost since the last call. Bit 1: the microphone. Bit 2: the sound has
    // ended for good.
    uint32_t news() { return news_.exchange(ended_ ? 4 : 0) | (ended_ ? 4 : 0); }
    size_t bytes();

private:
    void run();
    void deliver(Block b);
    SoundParams p_;
    std::mutex mutex_;
    std::deque<Block> history_;
    std::vector<std::weak_ptr<Listener>> listeners_;
    size_t keep_ = 50;
    std::atomic<uint32_t> levels_, news_{0};
    std::atomic<bool> live_{true}, ended_{false};
    std::thread thread_;
};

// The devices as lines of `id \t name \t 1 for a microphone`.
std::string sound_devices();
// For tests: when the tones of this program began, by the stamps of Windows on the packets of its own loopback.
uint64_t process_onsets(int64_t* out, uint64_t room);
// Opens the loopback of the usual device without starting it. 0, or what Windows says.
int32_t try_loopback();

}  // namespace bloodtray_record
