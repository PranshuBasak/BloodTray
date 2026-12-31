// What the speed test needs of Windows: transfers over WinHTTP, each on a thread of its own, that only
// count what goes through. What to fetch, from where and for how long is decided in Blood.
#include <windows.h>
#include <winhttp.h>
#include <atomic>
#include <chrono>
#include <cstdint>
#include <memory>
#include <string>
#include <thread>
#include <vector>

namespace {
using std::chrono::steady_clock;

constexpr DWORD ConnectMs = 4000, WaitMs = 10000;
constexpr size_t Piece = 1 << 16;

enum Kind : uint32_t { Probe = 0, Down = 1, Up = 2 };
enum State : int32_t { Running = 0, Done = 1, Failed = 2 };

// Shared by the thread and whoever started it, so that stopping never has to wait for the network.
struct Line {
    std::wstring address;
    Kind kind;
    uint64_t most;
    std::atomic<bool> stop{false};
    std::atomic<int32_t> state{Running};
    std::atomic<uint64_t> bytes{0};
    // The status of the answer, or the number of the error of Windows.
    std::atomic<uint32_t> code{0};
    // How long an answer took, in microseconds, 0 for none.
    std::atomic<uint64_t> waited{0};
};

struct Handle {
    HINTERNET h = nullptr;
    explicit Handle(HINTERNET handle) : h(handle) {}
    // Closing must not cover up the error that led to it.
    ~Handle() {
        if (!h) return;
        const DWORD error = GetLastError();
        WinHttpCloseHandle(h);
        SetLastError(error);
    }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
    explicit operator bool() const { return h != nullptr; }
};

bool send_all(Line& line, HINTERNET request) {
    // Not one letter over and over, which something on the way could squeeze.
    std::vector<uint8_t> piece(Piece);
    uint32_t seed = 2463534242u;
    for (auto& byte : piece) {
        seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5;
        byte = static_cast<uint8_t>(seed);
    }
    uint64_t left = line.most;
    while (left && !line.stop) {
        DWORD sent = 0;
        const auto size = static_cast<DWORD>(left < Piece ? left : Piece);
        if (!WinHttpWriteData(request, piece.data(), size, &sent) || !sent) return false;
        line.bytes += sent;
        left -= sent;
    }
    return !line.stop;
}

bool receive_all(Line& line, HINTERNET request, bool count) {
    std::vector<uint8_t> piece(Piece);
    while (!line.stop) {
        DWORD got = 0;
        if (!WinHttpReadData(request, piece.data(), static_cast<DWORD>(piece.size()), &got)) return false;
        if (!got) return true;
        if (count) line.bytes += got;
        if (line.kind == Down && line.most && line.bytes >= line.most) return true;
    }
    return false;
}

// One request on `connection`. True if it was answered well and to its end.
bool ask(Line& line, HINTERNET connection, const std::wstring& path, bool secure) {
    Handle request(WinHttpOpenRequest(connection, line.kind == Up ? L"POST" : L"GET", path.c_str(), nullptr,
        WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_REFRESH | (secure ? WINHTTP_FLAG_SECURE : 0)));
    if (!request) return false;
    // Nothing of the user's goes along: no cookies, and no sign-in with the account of Windows.
    DWORD off = WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION;
    WinHttpSetOption(request.h, WINHTTP_OPTION_DISABLE_FEATURE, &off, sizeof(off));
    if (line.kind == Probe) WinHttpAddRequestHeaders(request.h, L"Range: bytes=0-0", static_cast<DWORD>(-1), WINHTTP_ADDREQ_FLAG_ADD);
    const DWORD length = line.kind == Up ? static_cast<DWORD>(line.most) : 0;
    const auto begun = steady_clock::now();
    if (!WinHttpSendRequest(request.h, WINHTTP_NO_ADDITIONAL_HEADERS, 0, WINHTTP_NO_REQUEST_DATA, 0, length, 0)) return false;
    if (line.kind == Up && !send_all(line, request.h)) return false;
    if (!WinHttpReceiveResponse(request.h, nullptr)) return false;
    const auto took = std::chrono::duration_cast<std::chrono::microseconds>(steady_clock::now() - begun).count();
    DWORD status = 0, size = sizeof(status);
    if (!WinHttpQueryHeaders(request.h, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX,
            &status, &size, WINHTTP_NO_HEADER_INDEX)) return false;
    line.code = status;
    if (status < 200 || status > 299 || (line.kind == Probe && status != 206 && status != 200)) return false;
    if (line.kind == Probe) {
        // A server that sends the whole file is not asked for it again.
        if (status == 200) {
            DWORD whole = 0;
            size = sizeof(whole);
            if (!WinHttpQueryHeaders(request.h, WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER,
                    WINHTTP_HEADER_NAME_BY_INDEX, &whole, &size, WINHTTP_NO_HEADER_INDEX) || whole > Piece) {
                line.waited = static_cast<uint64_t>(took > 0 ? took : 1);
                return true;
            }
        }
        const uint64_t now = static_cast<uint64_t>(took > 0 ? took : 1), best = line.waited;
        if (!best || now < best) line.waited = now;
    }
    return receive_all(line, request.h, line.kind == Down);
}

void run(std::shared_ptr<Line> line) {
    auto finish = [&](bool well) {
        if (!well && !line->code) line->code = GetLastError();
        line->state = well ? Done : Failed;
    };
    URL_COMPONENTS parts{};
    parts.dwStructSize = sizeof(parts);
    parts.dwHostNameLength = parts.dwUrlPathLength = parts.dwExtraInfoLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(line->address.c_str(), 0, 0, &parts)) return finish(false);
    const std::wstring host(parts.lpszHostName, parts.dwHostNameLength);
    std::wstring path(parts.lpszUrlPath, parts.dwUrlPathLength);
    path.append(parts.lpszExtraInfo, parts.dwExtraInfoLength);
    Handle session(WinHttpOpen(L"BloodTray", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0));
    if (!session) return finish(false);
    WinHttpSetTimeouts(session.h, ConnectMs, ConnectMs, WaitMs, line->kind == Probe ? ConnectMs : WaitMs);
    Handle connection(WinHttpConnect(session.h, host.c_str(), parts.nPort, 0));
    if (!connection) return finish(false);
    const bool secure = parts.nScheme == INTERNET_SCHEME_HTTPS;
    if (line->kind != Probe) return finish(ask(*line, connection.h, path, secure));
    // The first request also opens the connection, so only the later ones count.
    if (!ask(*line, connection.h, path, secure)) return finish(false);
    line->waited = 0;
    for (uint64_t i = 1; i < line->most && !line->stop; ++i) {
        if (!ask(*line, connection.h, path, secure)) return finish(line->waited != 0);
    }
    finish(line->waited != 0);
}

std::shared_ptr<Line>& of(uint64_t handle) { return *reinterpret_cast<std::shared_ptr<Line>*>(handle); }
}

// Starts a transfer of `address`: `kind` 0 asks `most` times for its first byte and times the answers, 1
// fetches it, 2 sends `most` bytes there. Returns its handle, or 0.
extern "C" uint64_t bloodtray_online_line_start(const uint8_t* address, uint64_t length, uint32_t kind, uint64_t most) {
    if (!length || length > 2048 || kind > Up || (kind == Up && most > 1000000000)) return 0;
    auto line = std::make_shared<Line>();
    const int units = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, reinterpret_cast<const char*>(address), static_cast<int>(length), nullptr, 0);
    if (units <= 0) return 0;
    line->address.resize(static_cast<size_t>(units));
    MultiByteToWideChar(CP_UTF8, 0, reinterpret_cast<const char*>(address), static_cast<int>(length), line->address.data(), units);
    line->kind = static_cast<Kind>(kind);
    line->most = most;
    try {
        std::thread(run, line).detach();
        return reinterpret_cast<uint64_t>(new std::shared_ptr<Line>(line));
    } catch (...) {
        return 0;
    }
}

extern "C" int32_t bloodtray_online_line_state(uint64_t handle) { return of(handle)->state; }
extern "C" uint64_t bloodtray_online_line_bytes(uint64_t handle) { return of(handle)->bytes; }
extern "C" uint32_t bloodtray_online_line_code(uint64_t handle) { return of(handle)->code; }
extern "C" uint64_t bloodtray_online_line_waited(uint64_t handle) { return of(handle)->waited; }

// Gives the handle back. A transfer that still runs ends by itself with its next piece.
extern "C" void bloodtray_online_line_stop(uint64_t handle) {
    of(handle)->stop = true;
    delete &of(handle);
}

// Nanoseconds since some moment, from the same clock all along.
extern "C" uint64_t bloodtray_online_now() {
    return static_cast<uint64_t>(std::chrono::duration_cast<std::chrono::nanoseconds>(steady_clock::now().time_since_epoch()).count());
}
