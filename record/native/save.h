// A file that is being written, see save.cpp.
#pragma once
#include "capture.h"
#include "sound.h"

namespace bloodtray_record {

struct SaveParams {
    std::wstring path;
    unsigned width = 0, height = 0, fps = 60, mbps = 16, audio_kbps = 192;
    bool hevc = false, sound = false;
    std::wstring ffmpeg;       // Without Media Foundation, or if `force_ffmpeg`.
    bool force_ffmpeg = false;
};

// Puts encoded pictures and sound into a file. All times are in 100 ns of the file. Everything throws.
struct Muxer {
    virtual ~Muxer() {}
    virtual void video(const Packet& p, long long at, long long duration) = 0;
    virtual void audio(const int16_t* pcm, int64_t samples, int64_t at) = 0;
    virtual void finish() = 0;
};
std::unique_ptr<Muxer> make_mf_muxer(const SaveParams& p, const Packet& first);
std::unique_ptr<Muxer> make_ffmpeg_muxer(const SaveParams& p, const Packet& first);

// The parameter sets at the start of a keyframe, each after 0 0 0 1.
std::vector<unsigned char> parameter_sets(const std::vector<unsigned char>& frame, bool hevc);
// Where the units of `data` begin and end, without their start codes.
std::vector<std::pair<size_t, size_t>> units(const std::vector<unsigned char>& data);

struct SaveState {
    int32_t status = 0;        // 0 while it is written, 1 when it is whole, negative when it failed.
    long long backlog = 0;     // Bytes that are not in the file yet.
    long long written = 0;     // Bytes of the file.
    long long room = -1;       // Bytes that are free where it is, -1 if Windows does not say.
    long long frames = 0;
    long long length = 0;      // In 100 ns.
};

class Save : public Listener, public std::enable_shared_from_this<Save> {
public:
    explicit Save(SaveParams p);
    ~Save() override;
    void video(std::shared_ptr<const Packet> p);
    // What comes after `at` is left out until the next picture.
    void pause(long long at);
    void end(long long at);
    void block(const Block& b) override;
    void ended() override;
    SaveState state();
    // Gives up. What there is of the file is no video.
    void drop();

private:
    enum What { VIDEO, PAUSE, END };
    struct Item { What what; std::shared_ptr<const Packet> packet; long long at; };
    struct Span { long long from, until, at; };  // `at` is where `from` lies in the file.
    void run();
    void work();
    void flush_picture(long long until);
    void write_sound(bool all);
    void silence_to(int64_t sample);
    void look_at_disk(bool now);
    SaveParams p_;
    std::mutex mutex_;
    std::condition_variable came_;
    std::deque<Item> items_;
    std::deque<Block> blocks_;
    bool sound_over_ = false, dropped_ = false;
    long long queued_ = 0;
    SaveState state_;
    // Only the writing thread uses these.
    std::unique_ptr<Muxer> muxer_;
    std::shared_ptr<const Packet> pending_;
    long long pending_at_ = 0;
    std::vector<Span> spans_;
    std::deque<Block> mine_;
    long long seen_ = 0, stop_ = -1, handed_ = 0, least_ = 0;
    int64_t samples_ = 0;
    ULONGLONG looked_ = 0;
    std::thread thread_;
};

}  // namespace bloodtray_record
