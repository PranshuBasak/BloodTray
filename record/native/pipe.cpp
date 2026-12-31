// ffmpeg as encoder and as writer of files, for a Windows without Media Foundation and without NVENC. Two
// child processes: one gets raw pictures and gives back H.264 in FLV, whose tags say how long they are. The
// other gets pictures and sound in Matroska and writes the MP4.
#include "save.h"

#include <cmath>
#include <cstring>

namespace bloodtray_record {
namespace {

struct Child {
    HANDLE process = nullptr, job = nullptr, in = nullptr, out = nullptr;

    // `line` is what follows the program's name. With `reads`, what the program gives is read from `out`.
    void start(const std::wstring& program, const std::wstring& line, bool reads) {
        if (program.empty()) throw static_cast<int>(NO_FFMPEG);
        SECURITY_ATTRIBUTES pass{sizeof(pass), nullptr, TRUE};
        HANDLE theirs_in = nullptr, theirs_out = nullptr;
        HANDLE nothing = CreateFileW(L"NUL", GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &pass, OPEN_EXISTING, 0, nullptr);
        bool ok = CreatePipe(&theirs_in, &in, &pass, 1 << 20) && SetHandleInformation(in, HANDLE_FLAG_INHERIT, 0);
        if (reads) ok = ok && CreatePipe(&out, &theirs_out, &pass, 1 << 20) && SetHandleInformation(out, HANDLE_FLAG_INHERIT, 0);
        else theirs_out = nothing;
        // It ends with this program, whatever happens to it.
        job = CreateJobObjectW(nullptr, nullptr);
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION limit{};
        limit.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        ok = ok && job && SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limit, sizeof(limit));
        // Only these handles go to the child, not those that another thread is making for its own.
        HANDLE given[] = {theirs_in, theirs_out, nothing};
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
        std::vector<char> room(size);
        auto list = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(room.data());
        const SIZE_T count = reads ? 3 : 2;
        HANDLE* first = given;
        if (!reads) given[1] = nothing;
        ok = ok && InitializeProcThreadAttributeList(list, 1, 0, &size) &&
             UpdateProcThreadAttribute(list, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, first, count * sizeof(HANDLE), nullptr, nullptr);
        if (ok) {
            STARTUPINFOEXW info{};
            info.StartupInfo.cb = sizeof(info);
            info.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
            info.StartupInfo.hStdInput = theirs_in;
            info.StartupInfo.hStdOutput = theirs_out;
            info.StartupInfo.hStdError = nothing;
            info.lpAttributeList = list;
            PROCESS_INFORMATION made{};
            std::wstring command = L"\"" + program + L"\" " + line;
            ok = CreateProcessW(program.c_str(), command.data(), nullptr, nullptr, TRUE,
                CREATE_NO_WINDOW | CREATE_SUSPENDED | EXTENDED_STARTUPINFO_PRESENT, nullptr, nullptr, &info.StartupInfo, &made) != 0;
            if (ok) {
                process = made.hProcess;
                if (!AssignProcessToJobObject(job, process)) {
                    TerminateProcess(process, 1);
                    ok = false;
                }
                ResumeThread(made.hThread);
                CloseHandle(made.hThread);
            }
            DeleteProcThreadAttributeList(list);
        }
        CloseHandle(theirs_in);
        if (reads) CloseHandle(theirs_out);
        CloseHandle(nothing);
        if (!ok) {
            close();
            throw static_cast<int>(NO_FFMPEG);
        }
    }
    void write(const void* data, size_t size) {
        auto at = static_cast<const char*>(data);
        while (size) {
            DWORD n = 0;
            if (!in || !WriteFile(in, at, DWORD(std::min<size_t>(size, 1 << 20)), &n, nullptr) || !n) throw static_cast<int>(PIPE_BROKEN);
            at += n;
            size -= n;
        }
    }
    void end_input() {
        if (in) CloseHandle(in);
        in = nullptr;
    }
    // Whether it has ended by itself, and well.
    bool wait(DWORD ms) {
        DWORD code = 1;
        return process && WaitForSingleObject(process, ms) == WAIT_OBJECT_0 && GetExitCodeProcess(process, &code) && code == 0;
    }
    void close() {
        end_input();
        // The job takes the process with it.
        if (job) CloseHandle(job);
        if (process) {
            WaitForSingleObject(process, 3000);
            CloseHandle(process);
        }
        if (out) CloseHandle(out);
        job = process = out = nullptr;
    }
    ~Child() { close(); }
};

struct PipeEncoder : Encoder {
    Child child;
    Readback back;
    unsigned width, height;
    std::vector<uint8_t> picture;
    std::mutex mutex;
    std::deque<Packet> ready;
    std::deque<long long> times;
    bool broken = false;
    std::vector<unsigned char> header;
    std::thread reader;

    PipeEncoder(const std::wstring& program, unsigned w, unsigned h, unsigned fps, unsigned mbps, int speed)
        : width(w), height(h), picture(size_t(w) * h * 3 / 2) {
        const auto n = [](unsigned v) { return std::to_wstring(v); };
        // No picture can be asked for by itself, so one in a quarter of a second needs none before it: a
        // recording begins, and goes on after a pause, with such a one.
        child.start(program,
            L"-v error -f rawvideo -pix_fmt nv12 -s " + n(w) + L"x" + n(h) + L" -r " + n(fps) +
            L" -use_wallclock_as_timestamps 1 -i pipe:0 -an -fps_mode passthrough -enc_time_base 1:1000 -c:v libx264 -preset " +
            (speed == 0 ? L"ultrafast" : speed == 2 ? L"faster" : L"superfast") +
            L" -tune zerolatency -pix_fmt yuv420p -b:v " + n(mbps) + L"M -maxrate " + n(mbps * 2) + L"M -bufsize " + n(mbps * 2) +
            L"M -g 100000 -force_key_frames expr:gte(t,n_forced*0.25)"
            L" -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv -flush_packets 1 -f flv pipe:1", true);
        reader = std::thread([this] {
            try { read(); } catch (...) {}
            std::lock_guard lock(mutex);
            broken = true;
        });
    }
    ~PipeEncoder() {
        child.end_input();
        // With the process gone the reading ends too.
        child.wait(500);
        if (child.job) TerminateJobObject(child.job, 1);
        if (reader.joinable()) reader.join();
    }
    void need(void* to, size_t size) {
        auto at = static_cast<char*>(to);
        while (size) {
            DWORD n = 0;
            if (!ReadFile(child.out, at, DWORD(size), &n, nullptr) || !n) throw static_cast<int>(PIPE_BROKEN);
            at += n;
            size -= n;
        }
    }
    static void unit(std::vector<unsigned char>& to, const unsigned char* from, size_t size) {
        to.insert(to.end(), {0, 0, 0, 1});
        to.insert(to.end(), from, from + size);
    }
    void read() {
        unsigned char start[13], tag[11], tail[4];
        need(start, sizeof(start));
        std::vector<unsigned char> body;
        for (;;) {
            need(tag, sizeof(tag));
            body.resize(size_t(tag[1]) << 16 | tag[2] << 8 | tag[3]);
            if (!body.empty()) need(body.data(), body.size());
            need(tail, sizeof(tail));
            if ((tag[0] & 31) != 9 || body.size() < 5 || (body[0] & 15) != 7) continue;
            if (body[1] == 0) {
                // The parameter sets: a count and then length and bytes of each.
                header.clear();
                size_t at = 5 + 5;
                for (int list = 0; list < 2 && at < body.size(); list++) {
                    int count = list ? body[at] : body[at] & 31;
                    for (at++; count > 0 && at + 2 <= body.size(); count--) {
                        const size_t size = size_t(body[at]) << 8 | body[at + 1];
                        if (at + 2 + size > body.size()) break;
                        unit(header, &body[at + 2], size);
                        at += 2 + size;
                    }
                }
            } else if (body[1] == 1) {
                Packet p;
                p.key = body[0] >> 4 == 1;
                if (p.key) p.bytes = header;
                for (size_t at = 5; at + 4 <= body.size();) {
                    const size_t size = size_t(body[at]) << 24 | size_t(body[at + 1]) << 16 | size_t(body[at + 2]) << 8 | body[at + 3];
                    if (at + 4 + size > body.size()) break;
                    // The parameter sets are there already.
                    const int kind = size ? body[at + 4] & 31 : 0;
                    if (size && kind != 7 && kind != 8) unit(p.bytes, &body[at + 4], size);
                    at += 4 + size;
                }
                std::lock_guard lock(mutex);
                if (times.empty()) throw static_cast<int>(PIPE_BROKEN);
                p.ts = times.front();
                times.pop_front();
                ready.push_back(std::move(p));
            }
        }
    }
    void encode(ID3D11Texture2D* frame, long long ts, bool, std::deque<Packet>& out) override {
        back.read(frame, width, height, picture.data());
        {
            std::lock_guard lock(mutex);
            if (broken) throw static_cast<int>(PIPE_BROKEN);
            times.push_back(ts);
        }
        child.write(picture.data(), picture.size());
        poll(out);
    }
    // Without waiting: what is not ready comes with the next turn.
    void poll(std::deque<Packet>& out) override {
        std::lock_guard lock(mutex);
        while (!ready.empty()) {
            out.push_back(std::move(ready.front()));
            ready.pop_front();
        }
    }
};

// Matroska, as much of it as ffmpeg needs to read two streams with their times.
struct Mkv : Muxer {
    Child child;
    std::vector<unsigned char> cluster;
    long long cluster_at = -1;
    bool sound;

    using Bytes = std::vector<unsigned char>;
    static void number(Bytes& to, uint64_t v, int size) { for (int i = size - 1; i >= 0; i--) to.push_back(uint8_t(v >> 8 * i)); }
    static void id(Bytes& to, uint32_t v) { number(to, v, v > 0xffffff ? 4 : v > 0xffff ? 3 : v > 0xff ? 2 : 1); }
    static void element(Bytes& to, uint32_t name, const Bytes& body) {
        id(to, name);
        number(to, uint64_t(1) << 56 | body.size(), 8);
        to.insert(to.end(), body.begin(), body.end());
    }
    static void element(Bytes& to, uint32_t name, uint64_t v) { Bytes b; number(b, v, 8); element(to, name, b); }
    static void element(Bytes& to, uint32_t name, const char* v) { element(to, name, Bytes(v, v + strlen(v))); }

    // Of H.264, what MP4 and Matroska keep apart from the pictures.
    static Bytes private_data(const Packet& first) {
        Bytes sps, pps;
        int many = 0;
        for (auto [a, b] : units(first.bytes)) {
            const int kind = first.bytes[a] & 31;
            if (kind == 7 && sps.empty()) sps.assign(first.bytes.begin() + a, first.bytes.begin() + b);
            if (kind != 8) continue;
            number(pps, b - a, 2);
            pps.insert(pps.end(), first.bytes.begin() + a, first.bytes.begin() + b);
            many++;
        }
        if (sps.size() < 4 || !many) throw static_cast<int>(E_INVALIDARG);
        Bytes c{1, sps[1], sps[2], sps[3], 0xff, 0xe1};
        number(c, sps.size(), 2);
        c.insert(c.end(), sps.begin(), sps.end());
        c.push_back(uint8_t(many));
        c.insert(c.end(), pps.begin(), pps.end());
        return c;
    }
    Mkv(const SaveParams& p, const Packet& first) : sound(p.sound) {
        if (p.hevc) throw static_cast<int>(NO_ENCODER);
        const auto config = private_data(first);
        if (p.path.find(L'"') != std::wstring::npos) throw static_cast<int>(E_INVALIDARG);
        child.start(p.ffmpeg, std::wstring(L"-v error -y -f matroska -i pipe:0 -map 0:v -c:v copy ") +
            (sound ? L"-map 0:a -c:a aac -b:a " + std::to_wstring(p.audio_kbps) + L"k " : L"") +
            L"-video_track_timescale 90000 -f mp4 \"" + p.path + L"\"", false);
        Bytes head, body, tracks, track, detail;
        element(body, 0x4282, "matroska");
        element(body, 0x4287, 4);
        element(body, 0x4285, 2);
        element(head, 0x1A45DFA3, body);
        // Of a length that is not known.
        id(head, 0x18538067);
        number(head, 0x01ffffffffffffff, 8);
        body.clear();
        element(body, 0x2AD7B1, 100000);  // Times in tenths of a millisecond.
        element(body, 0x4D80, "BloodTray");
        element(body, 0x5741, "BloodTray");
        element(head, 0x1549A966, body);
        element(detail, 0xB0, p.width);
        element(detail, 0xBA, p.height);
        element(track, 0xD7, 1);
        element(track, 0x73C5, 1);
        element(track, 0x83, 1);
        element(track, 0x86, "V_MPEG4/ISO/AVC");
        element(track, 0x63A2, config);
        element(track, 0xE0, detail);
        element(tracks, 0xAE, track);
        if (sound) {
            track.clear();
            detail.clear();
            Bytes rate;
            const float hz = RATE;
            uint32_t bits;
            memcpy(&bits, &hz, 4);
            number(rate, bits, 4);
            element(detail, 0xB5, rate);
            element(detail, 0x9F, 2);
            element(detail, 0x6264, 16);
            element(track, 0xD7, 2);
            element(track, 0x73C5, 2);
            element(track, 0x83, 2);
            element(track, 0x86, "A_PCM/INT/LIT");
            element(track, 0xE1, detail);
            element(tracks, 0xAE, track);
        }
        element(head, 0x1654AE6B, tracks);
        child.write(head.data(), head.size());
    }
    void flush() {
        if (cluster_at < 0) return;
        Bytes all;
        element(all, 0x1F43B675, cluster);
        child.write(all.data(), all.size());
        cluster.clear();
        cluster_at = -1;
    }
    void block(int track, long long at, bool key, const Bytes& bytes) {
        const long long t = at / 1000;
        if (cluster_at >= 0 && (std::llabs(t - cluster_at) > 20000 || cluster.size() > 4000000)) flush();
        if (cluster_at < 0) {
            cluster_at = t;
            element(cluster, 0xE7, uint64_t(t));
        }
        Bytes b{uint8_t(0x80 | track)};
        number(b, uint16_t(int16_t(t - cluster_at)), 2);
        b.push_back(key ? 0x80 : 0);
        b.insert(b.end(), bytes.begin(), bytes.end());
        element(cluster, 0xA3, b);
    }
    void video(const Packet& p, long long at, long long) override {
        Bytes b;
        b.reserve(p.bytes.size() + 16);
        for (auto [from, until] : units(p.bytes)) {
            number(b, until - from, 4);
            b.insert(b.end(), p.bytes.begin() + from, p.bytes.begin() + until);
        }
        block(1, at, p.key, b);
        // Without sound the pictures would wait for the next cluster.
        if (!sound) flush();
    }
    void audio(const int16_t* pcm, int64_t samples, int64_t at) override {
        auto raw = reinterpret_cast<const unsigned char*>(pcm);
        block(2, at * 1250 / 6, true, Bytes(raw, raw + samples * 4));
    }
    void finish() override {
        flush();
        child.end_input();
        if (!child.wait(60000)) throw static_cast<int>(PIPE_BROKEN);
    }
};

}  // namespace

std::unique_ptr<Encoder> make_ffmpeg(ID3D11Device*, const std::wstring& program, unsigned w, unsigned h, unsigned fps, unsigned mbps, int speed) {
    return std::make_unique<PipeEncoder>(program, w, h, fps, mbps, speed);
}

std::unique_ptr<Muxer> make_ffmpeg_muxer(const SaveParams& p, const Packet& first) { return std::make_unique<Mkv>(p, first); }

}  // namespace bloodtray_record
