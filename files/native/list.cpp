// Lists folders on a few threads of its own. Which folders, and what becomes of what is in them, is
// decided in Blood: it asks for folders by a number and takes their lists as they come.

#include "text.h"

#include <chrono>
#include <condition_variable>
#include <deque>
#include <memory>
#include <mutex>
#include <thread>
#include <utility>
#include <vector>

using namespace bloodtray_files;

namespace {

struct Wanted {
    uint64_t id;
    std::wstring path;
};

struct Lister {
    std::mutex lock;
    std::condition_variable asked;
    std::condition_variable answered;
    std::vector<Wanted> wanted;
    std::deque<std::string> lists;
    bool closed = false;
};

template <class T>
void put(std::string& out, T value) {
    out.append(reinterpret_cast<const char*>(&value), sizeof value);
}

// One folder: its number, 1 if it could be read to its end, how many entries, then for each its
// attributes, its size, the length of its name and the name.
std::string list_of(const Wanted& w) {
    std::string out;
    put<uint64_t>(out, w.id);
    put<uint32_t>(out, 1);
    put<uint32_t>(out, 0);
    uint32_t count = 0;
    uint32_t whole = 1;
    std::wstring pattern = any_length(w.path);
    if (pattern.back() != L'\\') pattern += L'\\';
    pattern += L'*';
    WIN32_FIND_DATAW found;
    HANDLE h = FindFirstFileExW(pattern.c_str(), FindExInfoBasic, &found, FindExSearchNameMatch, nullptr, FIND_FIRST_EX_LARGE_FETCH);
    if (h == INVALID_HANDLE_VALUE) {
        // The root of an empty drive has not even "." in it.
        whole = GetLastError() == ERROR_FILE_NOT_FOUND;
    } else {
        do {
            const wchar_t* name = found.cFileName;
            if (name[0] == L'.' && (name[1] == 0 || (name[1] == L'.' && name[2] == 0))) continue;
            std::string text = narrow(name, wcslen(name));
            put<uint32_t>(out, told_attributes(found.dwFileAttributes, found.dwReserved0));
            put<uint64_t>(out, (static_cast<uint64_t>(found.nFileSizeHigh) << 32) | found.nFileSizeLow);
            put<uint32_t>(out, static_cast<uint32_t>(text.size()));
            out += text;
            ++count;
        } while (FindNextFileW(h, &found));
        whole = GetLastError() == ERROR_NO_MORE_FILES;
        FindClose(h);
    }
    memcpy(out.data() + 8, &whole, 4);
    memcpy(out.data() + 12, &count, 4);
    return out;
}

void serve(std::shared_ptr<Lister> l) {
    std::unique_lock<std::mutex> hold(l->lock);
    for (;;) {
        l->asked.wait(hold, [&] { return l->closed || !l->wanted.empty(); });
        if (l->closed) return;
        // The last one first: that keeps the row of waiting folders short.
        Wanted w = std::move(l->wanted.back());
        l->wanted.pop_back();
        hold.unlock();
        std::string list;
        try {
            list = list_of(w);
        } catch (...) {
            list.clear();
            put<uint64_t>(list, w.id);
            put<uint32_t>(list, 0);
            put<uint32_t>(list, 0);
        }
        hold.lock();
        if (l->closed) return;
        l->lists.push_back(std::move(list));
        l->answered.notify_one();
    }
}

}  // namespace

// 0 if no thread can be started.
extern "C" uint64_t bloodtray_files_lister_open(uint32_t threads) {
    try {
        auto l = std::make_shared<Lister>();
        uint32_t started = 0;
        for (; started < threads; ++started) {
            try {
                // On its own, so that a drive that does not answer holds up nobody who closes this.
                std::thread(serve, l).detach();
            } catch (...) {
                break;
            }
        }
        if (started == 0) return 0;
        return reinterpret_cast<uint64_t>(new std::shared_ptr<Lister>(std::move(l)));
    } catch (...) {
        return 0;
    }
}

// 0 if there is no memory for it: then no list comes.
extern "C" uint32_t bloodtray_files_lister_ask(uint64_t lister, uint64_t id, const uint8_t* path, size_t len) {
    auto& l = *reinterpret_cast<std::shared_ptr<Lister>*>(lister);
    try {
        Wanted w{id, wide(path, len)};
        {
            std::lock_guard<std::mutex> hold(l->lock);
            l->wanted.push_back(std::move(w));
        }
        l->asked.notify_one();
        return 1;
    } catch (...) {
        return 0;
    }
}

// Puts as many whole lists as fit into `out`, after waiting at most `wait_ms` for the first, and says
// how long they are together: 0 if there is none yet. More than there is room for is the length of
// the next list, which stays.
extern "C" size_t bloodtray_files_lister_take(uint64_t lister, uint32_t wait_ms, uint8_t* out, size_t room) {
    auto& l = *reinterpret_cast<std::shared_ptr<Lister>*>(lister);
    std::unique_lock<std::mutex> hold(l->lock);
    l->answered.wait_for(hold, std::chrono::milliseconds(wait_ms), [&] { return !l->lists.empty(); });
    size_t used = 0;
    while (!l->lists.empty()) {
        const std::string& next = l->lists.front();
        if (next.size() > room - used) {
            if (used == 0) return next.size();
            break;
        }
        memcpy(out + used, next.data(), next.size());
        used += next.size();
        l->lists.pop_front();
    }
    return used;
}

// The threads end by themselves, each after the entry it is at.
extern "C" void bloodtray_files_lister_close(uint64_t lister) {
    auto* l = reinterpret_cast<std::shared_ptr<Lister>*>(lister);
    {
        std::lock_guard<std::mutex> hold((*l)->lock);
        (*l)->closed = true;
        (*l)->wanted.clear();
        (*l)->lists.clear();
    }
    (*l)->asked.notify_all();
    delete l;
}
