// One question to a web service, on a thread of its own, so that it can be given up at any time.
#include "desk.h"

#include <winhttp.h>

#include <atomic>
#include <memory>
#include <mutex>
#include <thread>

using namespace bloodtray_desk;

namespace {

constexpr size_t kMostBytes = 1 << 20;
constexpr int kWaitMs = 6000;

struct Question {
    std::mutex lock;  // Guards the handles, and `over`.
    HINTERNET session = nullptr;
    HINTERNET connection = nullptr;
    HINTERNET request = nullptr;
    bool over = false;  // Given up.
    std::string body;
    std::atomic<int32_t> status{-1};  // -1 while it runs, 0 if it failed, or the number that the service gave.

    // Takes a new handle, unless it was given up meanwhile.
    bool keep(HINTERNET& place, HINTERNET made) {
        std::lock_guard<std::mutex> hold(lock);
        if (made && over) {
            WinHttpCloseHandle(made);
            return false;
        }
        place = made;
        return made != nullptr;
    }
    // What waits on the handles then fails at once.
    void close() {
        std::lock_guard<std::mutex> hold(lock);
        over = true;
        for (HINTERNET* one : {&request, &connection, &session}) {
            if (*one) WinHttpCloseHandle(*one);
            *one = nullptr;
        }
    }
};

int32_t ask(Question& q, const std::wstring& url) {
    URL_COMPONENTS parts{};
    parts.dwStructSize = sizeof parts;
    wchar_t host[256] = {};
    parts.lpszHostName = host;
    parts.dwHostNameLength = 256;
    parts.dwUrlPathLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(url.c_str(), static_cast<DWORD>(url.size()), 0, &parts)) return 0;
    bool secure = parts.nScheme == INTERNET_SCHEME_HTTPS;
    // Without encryption only to this PC, where the tests have a service of their own.
    if (!secure && wcscmp(host, L"127.0.0.1") != 0) return 0;
    std::wstring path(parts.lpszUrlPath);
    if (!q.keep(q.session, WinHttpOpen(L"BloodTray", secure ? WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY : WINHTTP_ACCESS_TYPE_NO_PROXY, nullptr, nullptr, 0))) return 0;
    WinHttpSetTimeouts(q.session, kWaitMs, kWaitMs, kWaitMs, kWaitMs);
    if (!q.keep(q.connection, WinHttpConnect(q.session, host, parts.nPort, 0))) return 0;
    if (!q.keep(q.request, WinHttpOpenRequest(q.connection, L"GET", path.c_str(), nullptr, nullptr, nullptr, secure ? WINHTTP_FLAG_SECURE : 0))) return 0;
    DWORD none = WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_AUTHENTICATION;
    WinHttpSetOption(q.request, WINHTTP_OPTION_DISABLE_FEATURE, &none, sizeof none);
    if (!WinHttpSendRequest(q.request, nullptr, 0, nullptr, 0, 0, 0) || !WinHttpReceiveResponse(q.request, nullptr)) return 0;
    DWORD status = 0, size = sizeof status;
    if (!WinHttpQueryHeaders(q.request, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, nullptr, &status, &size, nullptr)) return 0;
    for (;;) {
        char some[8192];
        DWORD n = 0;
        if (!WinHttpReadData(q.request, some, sizeof some, &n)) return 0;
        if (n == 0) return static_cast<int32_t>(status);
        if (q.body.size() + n > kMostBytes) return 0;
        q.body.append(some, n);
    }
}

using Shared = std::shared_ptr<Question>;
Shared* question_of(uint64_t handle) { return reinterpret_cast<Shared*>(handle); }

}  // namespace

// Asks for `url`. Returns the question, to be closed, or 0.
extern "C" uint64_t bloodtray_desk_ask(const uint8_t* url, size_t len) {
    try {
        auto question = std::make_shared<Question>();
        std::wstring address = wide(url, len);
        std::thread([question, address] {
            int32_t status = 0;
            try {
                status = ask(*question, address);
            } catch (...) {
            }
            question->status = status;
        }).detach();
        return reinterpret_cast<uint64_t>(new Shared(question));
    } catch (...) {
        return 0;
    }
}

// -1 while there is no answer, 0 if there is none, else the number the service gave with it.
extern "C" int32_t bloodtray_desk_answered(uint64_t question) {
    return question ? (*question_of(question))->status.load() : 0;
}

// The text of an answer that has come.
extern "C" size_t bloodtray_desk_answer(uint64_t question, uint8_t* out, size_t room) {
    if (!question || (*question_of(question))->status <= 0) return 0;
    return give((*question_of(question))->body, out, room);
}

// Ends the question. One without an answer is given up.
extern "C" void bloodtray_desk_ask_close(uint64_t question) {
    if (!question) return;
    (*question_of(question))->close();
    delete question_of(question);
}
