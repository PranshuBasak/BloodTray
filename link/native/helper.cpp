// A helper program without a window that BloodTray talks to over its stdin and stdout. It is in a job that
// Windows ends with the last handle to it, so it is gone when BloodTray is, also after a crash of BloodTray.
//
// A thread reads what it says and one writes what it is told, so nobody who asks here ever waits.
#include "common.h"
#include <atomic>
#include <condition_variable>
#include <deque>
#include <memory>
#include <mutex>
#include <thread>
#include <vector>

namespace {
// What may wait in each direction. The helper stands still when nobody reads.
constexpr size_t MostRead = 8 << 20, MostWrite = 4 << 20, Piece = 1 << 16;

struct Helper {
    Handle job, process, input, output;
    std::thread reader, writer;
    std::mutex lock;
    std::condition_variable moved;
    std::string said;
    std::deque<std::string> told;
    size_t telling = 0;
    bool over = false, stop = false;
};

std::mutex table;
std::vector<std::pair<uint64_t, std::shared_ptr<Helper>>> helpers;
uint64_t last = 0;

std::shared_ptr<Helper> find(uint64_t number) {
    std::lock_guard guard(table);
    for (auto& [n, one] : helpers)
        if (n == number) return one;
    return {};
}

void read_all(Helper& h) {
    std::vector<char> piece(Piece);
    for (;;) {
        DWORD came = 0;
        const bool good = ReadFile(h.output.h, piece.data(), Piece, &came, nullptr) && came;
        std::unique_lock guard(h.lock);
        if (!good || h.stop) break;
        h.said.append(piece.data(), came);
        h.moved.wait(guard, [&] { return h.stop || h.said.size() < MostRead; });
    }
    std::lock_guard guard(h.lock);
    h.over = true;
    h.moved.notify_all();
}

void write_all(Helper& h) {
    for (;;) {
        std::string next;
        {
            std::unique_lock guard(h.lock);
            h.moved.wait(guard, [&] { return h.stop || h.over || !h.told.empty(); });
            if (h.stop || h.over) return;
            next = std::move(h.told.front());
            h.told.pop_front();
        }
        size_t at = 0;
        while (at < next.size()) {
            DWORD went = 0;
            if (!WriteFile(h.input.h, next.data() + at, static_cast<DWORD>(next.size() - at), &went, nullptr)) return;
            at += went;
        }
        std::lock_guard guard(h.lock);
        h.telling -= next.size();
    }
}

struct Attributes {
    std::vector<uint8_t> room;
    LPPROC_THREAD_ATTRIBUTE_LIST list = nullptr;
    explicit Attributes(DWORD count) {
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(nullptr, count, 0, &size);
        room.resize(size);
        auto* at = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(room.data());
        if (InitializeProcThreadAttributeList(at, count, 0, &size)) list = at;
    }
    ~Attributes() { if (list) DeleteProcThreadAttributeList(list); }
    Attributes(const Attributes&) = delete;
    Attributes& operator=(const Attributes&) = delete;
};

bool start(Helper& h, const std::wstring& program, std::wstring line, std::wstring environment) {
    h.job.h = CreateJobObjectW(nullptr, nullptr);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    // One process: a helper starts no others.
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_ACTIVE_PROCESS | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION;
    limits.BasicLimitInformation.ActiveProcessLimit = 1;
    if (!h.job || !SetInformationJobObject(h.job.h, JobObjectExtendedLimitInformation, &limits, sizeof(limits))) return false;
    SECURITY_ATTRIBUTES inherited{sizeof(inherited), nullptr, TRUE};
    Handle in, out, none(CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &inherited, OPEN_EXISTING, 0, nullptr));
    if (!none || !CreatePipe(&in.h, &h.input.h, &inherited, Piece) || !CreatePipe(&h.output.h, &out.h, &inherited, Piece)) return false;
    SetHandleInformation(h.input.h, HANDLE_FLAG_INHERIT, 0);
    SetHandleInformation(h.output.h, HANDLE_FLAG_INHERIT, 0);
    Attributes about(2);
    HANDLE passed[] = {in.h, out.h, none.h}, job = h.job.h;
    // Only these three handles go to the helper, and it is in the job before it runs at all.
    if (!about.list || !UpdateProcThreadAttribute(about.list, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, passed, sizeof(passed), nullptr, nullptr) ||
        !UpdateProcThreadAttribute(about.list, 0, PROC_THREAD_ATTRIBUTE_JOB_LIST, &job, sizeof(job), nullptr, nullptr)) return false;
    STARTUPINFOEXW how{};
    how.StartupInfo.cb = sizeof(how);
    how.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    how.StartupInfo.hStdInput = in.h;
    how.StartupInfo.hStdOutput = out.h;
    how.StartupInfo.hStdError = none.h;
    how.lpAttributeList = about.list;
    wchar_t home[MAX_PATH] = {};
    GetSystemDirectoryW(home, MAX_PATH);
    PROCESS_INFORMATION made{};
    if (!CreateProcessW(program.c_str(), line.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT | EXTENDED_STARTUPINFO_PRESENT,
                        environment.data(), home, &how.StartupInfo, &made)) return false;
    CloseHandle(made.hThread);
    h.process.h = made.hProcess;
    return true;
}

void finish(Helper& h) {
    {
        std::lock_guard guard(h.lock);
        h.stop = true;
        h.moved.notify_all();
    }
    TerminateJobObject(h.job.h, 1);
    if (h.writer.joinable()) h.writer.join();
    if (h.reader.joinable()) h.reader.join();
}
}  // namespace

// Starts `program` with the command line `line`. `environment` is `NAME=value` texts, each ended by a zero.
extern "C" uint64_t bloodtray_link_helper_start(const uint8_t* program, size_t program_length, const uint8_t* line, size_t line_length,
                                              const uint8_t* environment, size_t environment_length) {
    auto h = std::make_shared<Helper>();
    std::wstring all = wide(environment, environment_length);
    all.append(2, L'\0');
    if (!start(*h, wide(program, program_length), wide(line, line_length), std::move(all))) return 0;
    h->reader = std::thread([p = h.get()] { read_all(*p); });
    h->writer = std::thread([p = h.get()] { write_all(*p); });
    std::lock_guard guard(table);
    helpers.emplace_back(++last, std::move(h));
    return last;
}

// Takes what it has said, at most as much as there is room for. -1 once it is gone and all is taken.
extern "C" int64_t bloodtray_link_helper_read(uint64_t number, uint8_t* out, size_t room) {
    const auto h = find(number);
    if (!h) return -1;
    std::lock_guard guard(h->lock);
    const size_t count = h->said.size() < room ? h->said.size() : room;
    if (!count) return h->over ? -1 : 0;
    memcpy(out, h->said.data(), count);
    h->said.erase(0, count);
    h->moved.notify_all();
    return static_cast<int64_t>(count);
}

// Has `text` written to it. 0 if so much waits already that this is not taken, or it is gone.
extern "C" uint32_t bloodtray_link_helper_write(uint64_t number, const uint8_t* text, size_t length) {
    const auto h = find(number);
    if (!h) return 0;
    std::lock_guard guard(h->lock);
    if (h->over || h->telling + length > MostWrite) return 0;
    h->telling += length;
    h->told.emplace_back(reinterpret_cast<const char*>(text), length);
    h->moved.notify_all();
    return 1;
}

// How many bytes wait to be written to it.
extern "C" uint64_t bloodtray_link_helper_waiting(uint64_t number) {
    const auto h = find(number);
    if (!h) return 0;
    std::lock_guard guard(h->lock);
    return h->telling;
}

extern "C" uint32_t bloodtray_link_helper_pid(uint64_t number) {
    const auto h = find(number);
    return h ? GetProcessId(h->process.h) : 0;
}

// Ends it. It is gone when this returns.
extern "C" void bloodtray_link_helper_stop(uint64_t number) {
    std::shared_ptr<Helper> h;
    {
        std::lock_guard guard(table);
        for (size_t i = 0; i < helpers.size(); ++i)
            if (helpers[i].first == number) {
                h = std::move(helpers[i].second);
                helpers.erase(helpers.begin() + static_cast<ptrdiff_t>(i));
                break;
            }
    }
    if (!h) return;
    finish(*h);
    WaitForSingleObject(h->process.h, 2000);
}
