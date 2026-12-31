// Writes a recording or a clip on a thread of its own, so that a slow disk never holds up the pictures.
//
// Pictures and sound come with times of the one clock. Where the recording was paused, both are cut at the
// same time, so they still fit. The way of MP4 through Media Foundation is QUANT's, see capture.h.
#include "save.h"
#include "mf.h"

namespace bloodtray_record {
namespace {

constexpr long long SECOND = 10000000;
constexpr long long MEGABYTE = 1024 * 1024;

struct MfScope {
    bool com, started;
    MfScope() : com(SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))), started(SUCCEEDED(MFStartup(MF_VERSION, 0))) {}
    ~MfScope() {
        if (started) MFShutdown();
        if (com) CoUninitialize();
    }
};

// The encoded pictures go through as they are, the sound to the AAC encoder of Windows.
struct MfMuxer : Muxer {
    MfScope scope;
    ComPtr<IMFSinkWriter> writer;
    DWORD video_stream = 0, audio_stream = 0;

    MfMuxer(const SaveParams& p, const Packet& first) {
        if (!scope.started) throw static_cast<int>(NO_ENCODER);
        const auto headers = parameter_sets(first.bytes, p.hevc);
        if (headers.empty()) throw static_cast<int>(E_INVALIDARG);
        ComPtr<IMFAttributes> a;
        check(MFCreateAttributes(&a, 2));
        check(a->SetUINT32(MF_SINK_WRITER_DISABLE_THROTTLING, 1));
        check(a->SetGUID(MF_TRANSCODE_CONTAINERTYPE, MFTranscodeContainerType_MPEG4));
        // The name need not end in .mp4: the attribute says what it is.
        check(MFCreateSinkWriterFromURL(p.path.c_str(), nullptr, a.Get(), &writer));
        ComPtr<IMFMediaType> v;
        check(MFCreateMediaType(&v));
        check(v->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Video));
        check(v->SetGUID(MF_MT_SUBTYPE, p.hevc ? MFVideoFormat_HEVC : MFVideoFormat_H264));
        check(MFSetAttributeSize(v.Get(), MF_MT_FRAME_SIZE, p.width, p.height));
        check(MFSetAttributeRatio(v.Get(), MF_MT_FRAME_RATE, p.fps, 1));
        check(MFSetAttributeRatio(v.Get(), MF_MT_PIXEL_ASPECT_RATIO, 1, 1));
        check(v->SetUINT32(MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive));
        check(v->SetUINT32(MF_MT_AVG_BITRATE, p.mbps * 1000000));
        check(v->SetBlob(MF_MT_MPEG_SEQUENCE_HEADER, headers.data(), UINT32(headers.size())));
        // Media Foundation encoders do not tag the stream. The MP4 colr box does.
        check(v->SetUINT32(MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709));
        check(v->SetUINT32(MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709));
        check(v->SetUINT32(MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709));
        check(v->SetUINT32(MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235));
        check(writer->AddStream(v.Get(), &video_stream));
        check(writer->SetInputMediaType(video_stream, v.Get(), nullptr));
        if (p.sound) {
            const auto format = [&](bool aac) {
                ComPtr<IMFMediaType> t;
                check(MFCreateMediaType(&t));
                check(t->SetGUID(MF_MT_MAJOR_TYPE, MFMediaType_Audio));
                check(t->SetGUID(MF_MT_SUBTYPE, aac ? MFAudioFormat_AAC : MFAudioFormat_PCM));
                check(t->SetUINT32(MF_MT_AUDIO_BITS_PER_SAMPLE, 16));
                check(t->SetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND, RATE));
                check(t->SetUINT32(MF_MT_AUDIO_NUM_CHANNELS, 2));
                if (aac) {
                    // The Windows AAC encoder offers 96 to 192 kb/s.
                    const UINT32 kbps = std::clamp(p.audio_kbps, 96u, 192u) / 32 * 32;
                    check(t->SetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, kbps * 125));
                    check(t->SetUINT32(MF_MT_AAC_PAYLOAD_TYPE, 0));
                } else {
                    check(t->SetUINT32(MF_MT_AUDIO_BLOCK_ALIGNMENT, 4));
                    check(t->SetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND, RATE * 4));
                }
                return t;
            };
            check(writer->AddStream(format(true).Get(), &audio_stream));
            check(writer->SetInputMediaType(audio_stream, format(false).Get(), nullptr));
        }
        check(writer->BeginWriting());
    }
    static ComPtr<IMFSample> sample(const void* bytes, size_t size, long long at, long long duration) {
        ComPtr<IMFMediaBuffer> buffer;
        ComPtr<IMFSample> s;
        check(MFCreateMemoryBuffer(DWORD(std::max<size_t>(size, 1)), &buffer));
        BYTE* to = nullptr;
        check(buffer->Lock(&to, nullptr, nullptr));
        memcpy(to, bytes, size);
        buffer->Unlock();
        check(buffer->SetCurrentLength(DWORD(size)));
        check(MFCreateSample(&s));
        check(s->AddBuffer(buffer.Get()));
        check(s->SetSampleTime(at));
        check(s->SetSampleDuration(std::max<long long>(duration, 1)));
        return s;
    }
    void video(const Packet& p, long long at, long long duration) override {
        auto s = sample(p.bytes.data(), p.bytes.size(), at, duration);
        if (p.key) check(s->SetUINT32(MFSampleExtension_CleanPoint, 1));
        check(writer->WriteSample(video_stream, s.Get()));
    }
    void audio(const int16_t* pcm, int64_t samples, int64_t at) override {
        auto s = sample(pcm, size_t(samples) * 4, at * SECOND / RATE, samples * SECOND / RATE);
        check(writer->WriteSample(audio_stream, s.Get()));
    }
    void finish() override { check(writer->Finalize()); }
};

}  // namespace

std::unique_ptr<Muxer> make_mf_muxer(const SaveParams& p, const Packet& first) { return std::make_unique<MfMuxer>(p, first); }

std::vector<std::pair<size_t, size_t>> units(const std::vector<unsigned char>& data) {
    std::vector<std::pair<size_t, size_t>> found;
    size_t start = SIZE_MAX, zeroes = 0;
    for (size_t i = 0; i < data.size(); i++) {
        if (data[i] == 1 && zeroes >= 2) {
            if (start != SIZE_MAX && i - zeroes > start) found.push_back({start, i - zeroes});
            start = i + 1;
        }
        zeroes = data[i] ? 0 : zeroes + 1;
    }
    if (start < data.size()) found.push_back({start, data.size()});
    return found;
}

std::vector<unsigned char> parameter_sets(const std::vector<unsigned char>& frame, bool hevc) {
    std::vector<unsigned char> sets;
    for (auto [from, until] : units(frame)) {
        const int kind = hevc ? frame[from] >> 1 & 63 : frame[from] & 31;
        if (hevc ? kind < 32 || kind > 34 : kind != 7 && kind != 8) continue;
        sets.insert(sets.end(), {0, 0, 0, 1});
        sets.insert(sets.end(), frame.begin() + from, frame.begin() + until);
    }
    return sets;
}

Save::Save(SaveParams p) : p_(std::move(p)) {
    sound_over_ = !p_.sound;
    look_at_disk(true);
    thread_ = std::thread([this] { run(); });
}

Save::~Save() {
    drop();
    if (thread_.joinable()) thread_.join();
}

void Save::drop() {
    std::lock_guard lock(mutex_);
    dropped_ = true;
    came_.notify_all();
}

void Save::video(std::shared_ptr<const Packet> p) {
    std::lock_guard lock(mutex_);
    queued_ += p->bytes.size();
    items_.push_back({VIDEO, std::move(p), 0});
    came_.notify_all();
}

void Save::pause(long long at) {
    std::lock_guard lock(mutex_);
    items_.push_back({PAUSE, nullptr, at});
    came_.notify_all();
}

void Save::end(long long at) {
    std::lock_guard lock(mutex_);
    items_.push_back({END, nullptr, at});
    came_.notify_all();
}

void Save::block(const Block& b) {
    std::lock_guard lock(mutex_);
    if (!p_.sound || state_.status) return;
    queued_ += b.pcm->size() * 2;
    blocks_.push_back(b);
    came_.notify_all();
}

void Save::ended() {
    std::lock_guard lock(mutex_);
    sound_over_ = true;
    came_.notify_all();
}

SaveState Save::state() {
    std::lock_guard lock(mutex_);
    auto s = state_;
    s.backlog += queued_;
    return s;
}

void Save::run() {
    int32_t status = 1;
    try { work(); } catch (int e) { status = e < 0 ? e : -1; } catch (...) { status = -1; }
    // Closes the file.
    try { muxer_.reset(); } catch (...) {}
    std::lock_guard lock(mutex_);
    state_.status = status;
    items_.clear();
    blocks_.clear();
    queued_ = 0;
}

// How much Media Foundation still holds: its throttling is off, and it does not say. Sound and headers make
// the file grow too, so what counts is how far it is behind its best.
void Save::look_at_disk(bool now) {
    const ULONGLONG at = GetTickCount64();
    if (!now && at - looked_ < 250) return;
    looked_ = at;
    long long size = 0, room = -1;
    WIN32_FILE_ATTRIBUTE_DATA file{};
    if (GetFileAttributesExW(p_.path.c_str(), GetFileExInfoStandard, &file)) size = (long long)file.nFileSizeHigh << 32 | file.nFileSizeLow;
    ULARGE_INTEGER left{};
    const auto folder = p_.path.substr(0, p_.path.find_last_of(L"\\/") + 1);
    if (GetDiskFreeSpaceExW(folder.c_str(), &left, nullptr, nullptr)) room = (long long)std::min<ULONGLONG>(left.QuadPart, INT64_MAX);
    least_ = std::min(least_, handed_ - size);
    std::lock_guard lock(mutex_);
    // Up to a megabyte is on its way in any case.
    state_.backlog = std::max(0LL, handed_ - size - least_ - MEGABYTE);
    state_.written = size;
    state_.room = room;
}

void Save::flush_picture(long long until) {
    if (!pending_) return;
    muxer_->video(*pending_, pending_at_, std::max<long long>(until - pending_->ts, 1));
    handed_ += pending_->bytes.size();
    pending_.reset();
}

void Save::silence_to(int64_t sample) {
    static const Pcm none(size_t(BLOCK) * 2);
    while (samples_ < sample) {
        const int64_t n = std::min<int64_t>(sample - samples_, BLOCK);
        muxer_->audio(none.data(), n, samples_);
        samples_ += n;
    }
}

// Writes the blocks whose place in the file is settled: everything up to the newest picture, or up to the
// end. With `all`, what is missing becomes silence.
void Save::write_sound(bool all) {
    while (!mine_.empty()) {
        const long long from = mine_.front().index * (SECOND / 50), until = from + SECOND / 50;
        if (!all && until > seen_ && (stop_ < 0 || from < stop_)) break;
        for (auto& s : spans_) {
            // A span without an end goes on.
            const int64_t a = std::max(samples_of(from), samples_of(s.from));
            const int64_t b = std::min(samples_of(from) + BLOCK, s.until < 0 ? INT64_MAX : samples_of(s.until));
            if (a >= b) continue;
            const int64_t at = samples_of(s.at) + a - samples_of(s.from);
            silence_to(at);
            // Two spans can meet within a sample.
            const int64_t skip = samples_ - at;
            if (skip >= b - a) continue;
            muxer_->audio(mine_.front().pcm->data() + (a + skip - samples_of(from)) * 2, b - a - skip, samples_);
            samples_ += b - a - skip;
        }
        mine_.pop_front();
    }
    // While it is paused, only the last sound can still be wanted.
    if (!spans_.empty() && spans_.back().until >= 0 && !all) while (mine_.size() > 150) mine_.pop_front();
}

void Save::work() {
    long long stopped_at = 0;  // Of the clock of GetTickCount64, once the end is known.
    for (;;) {
        std::deque<Item> items;
        bool over = false;
        {
            std::unique_lock lock(mutex_);
            came_.wait_for(lock, std::chrono::milliseconds(250), [&] { return dropped_ || !items_.empty() || !blocks_.empty(); });
            if (dropped_) throw static_cast<int>(HRESULT_FROM_WIN32(ERROR_CANCELLED));
            items.swap(items_);
            while (!blocks_.empty()) {
                mine_.push_back(std::move(blocks_.front()));
                blocks_.pop_front();
            }
            over = sound_over_;
        }
        for (auto& item : items) {
            if (stop_ >= 0) break;
            if (item.what == VIDEO) {
                const auto& p = item.packet;
                if (!muxer_) {
                    if (!p->key) continue;
                    muxer_ = p_.force_ffmpeg || !has_media_foundation() ? make_ffmpeg_muxer(p_, *p) : make_mf_muxer(p_, *p);
                    spans_.push_back({p->ts, -1, 0});
                } else if (spans_.back().until >= 0) {
                    // It goes on, with a picture that needs none before it.
                    if (!p->key) continue;
                    const auto& s = spans_.back();
                    spans_.push_back({p->ts, -1, s.at + s.until - s.from});
                }
                flush_picture(p->ts);
                pending_ = p;
                pending_at_ = spans_.back().at + p->ts - spans_.back().from;
                seen_ = p->ts;
                std::lock_guard lock(mutex_);
                state_.frames++;
                state_.length = pending_at_;
            } else {
                if (muxer_ && spans_.back().until < 0) {
                    const long long at = std::max(item.at, pending_ ? pending_->ts + 1 : spans_.back().from);
                    flush_picture(at);
                    spans_.back().until = at;
                }
                if (item.what == END) {
                    stop_ = item.at;
                    stopped_at = GetTickCount64();
                }
            }
        }
        if (stop_ >= 0 && !muxer_) throw static_cast<int>(NO_FRAMES);
        size_t sounds = 0;
        if (p_.sound && muxer_) {
            const bool whole = stop_ >= 0 && (over || (!mine_.empty() && (mine_.back().index + 1) * (SECOND / 50) >= spans_.back().until));
            // A sound that no longer comes must not keep the file from its end.
            const bool late = stop_ >= 0 && GetTickCount64() - stopped_at > 2000;
            write_sound(whole || late);
            if (whole || late) over = true;
            for (auto& b : mine_) sounds += b.pcm->size() * 2;
        }
        {
            std::lock_guard lock(mutex_);
            // What this thread holds counts as well.
            queued_ = static_cast<long long>(sounds);
            for (auto& i : items_) if (i.packet) queued_ += i.packet->bytes.size();
            for (auto& b : blocks_) queued_ += b.pcm->size() * 2;
        }
        look_at_disk(false);
        if (stop_ >= 0 && (!p_.sound || over)) break;
    }
    const auto& s = spans_.back();
    const long long length = s.at + s.until - s.from;
    if (p_.sound) silence_to(samples_of(length));
    muxer_->finish();
    look_at_disk(true);
    std::lock_guard lock(mutex_);
    state_.length = length;
}

}  // namespace bloodtray_record
