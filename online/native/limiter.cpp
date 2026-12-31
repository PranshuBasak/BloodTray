// The limiter: QUANT's bandwidth shaper over WinDivert 2.2, and what its page asks Windows. Only inbound
// TCP and UDP data is paced. No packet contents leave the receive buffer, and packets go on unchanged.
//
// Two processes work together. BloodTray itself starts a copy of itself with administrator rights, which
// Windows asks the user about, and shares a little memory with it: the limit goes one way, the counts
// the other. The copy ends when the limit is taken away or when BloodTray is gone.
#include <initguid.h>
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <iphlpapi.h>
#include <bcrypt.h>
#include <shlobj_core.h>
#include <knownfolders.h>
#include <tlhelp32.h>
#include <shellapi.h>
#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <string>
#include <thread>
#include <vector>
#include <set>
#include <memory>
#include <mutex>
#include <unordered_map>
#include <evntrace.h>
#include <evntcons.h>

namespace {
using namespace std::chrono;
// Real-time Windows network events. Only PID and received byte counts are
// shared with the UI. No trace file is created.
constexpr size_t MaxSamples=1024;
struct Sample { DWORD pid; DWORD reserved; UINT64 bytes; };
struct Meter {
    volatile LONG generation;
    volatile LONG heartbeat;
    DWORD count;
    Sample samples[MaxSamples];
};
struct Shared {
    volatile LONG64 rate;
    volatile LONG64 total;
    volatile LONG status;
    DWORD owner;
    wchar_t image[MAX_PATH];
    DWORD target;
    UINT64 created;
    Meter meter;
};
struct Traffic {
    std::mutex lock;
    std::unordered_map<DWORD,UINT64> pending;
};
constexpr GUID NetworkProvider={0x7dd42a49,0x5329,0x4832,{0x8d,0xfd,0x43,0xd9,0x79,0x15,0x3a,0x88}};

void WINAPI received(PEVENT_RECORD event) {
    auto& header=event->EventHeader;
    if (!IsEqualGUID(header.ProviderId,NetworkProvider)) return;
    // Microsoft-Windows-Kernel-Network v0: PID, size, destination, source.
    const auto id=header.EventDescriptor.Id;
    if (header.EventDescriptor.Version!=0 || (id!=11 && id!=27 && id!=43 && id!=59)) return;
    const bool v6=id==27 || id==59;
    if (!event->UserData || event->UserDataLength<(v6?40:16)) return;
    auto raw=static_cast<const BYTE*>(event->UserData);
    if (!v6 && raw[8]==127) return;
    static constexpr BYTE loop[16]={0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1};
    if (v6 && !memcmp(raw+8,loop,sizeof(loop))) return;
    DWORD pid,size;
    memcpy(&pid,raw,sizeof(pid));
    memcpy(&size,raw+4,sizeof(size));
    if (!pid || !size) return;
    auto& t=*static_cast<Traffic*>(event->UserContext);
    std::lock_guard guard(t.lock);
    t.pending[pid]+=size;
}
void publish(Traffic& traffic,Meter& meter,UINT64 elapsed) {
    std::unordered_map<DWORD,UINT64> counts;
    {
        std::lock_guard guard(traffic.lock);
        counts.swap(traffic.pending);
    }
    std::vector<Sample> samples;
    for (auto [pid,bytes]:counts)
        samples.push_back({pid,0,bytes*1000/std::max<UINT64>(elapsed,1)});
    std::sort(samples.begin(),samples.end(),[](auto a,auto b){return a.bytes>b.bytes;});
    InterlockedIncrement(&meter.generation);
    meter.count=static_cast<DWORD>(std::min(MaxSamples,samples.size()));
    std::copy_n(samples.begin(),meter.count,meter.samples);
    InterlockedIncrement(&meter.generation);
}

int measure(Shared* data,HANDLE parent,const wchar_t* key) {
    const std::wstring name=std::wstring(L"BloodTray-Downloads-")+key;
    struct Properties { EVENT_TRACE_PROPERTIES props; wchar_t logger[128]; } p{};
    p.props.Wnode.BufferSize=sizeof(p);
    p.props.Wnode.Flags=WNODE_FLAG_TRACED_GUID;
    p.props.Wnode.ClientContext=1;
    p.props.LogFileMode=EVENT_TRACE_REAL_TIME_MODE;
    p.props.FlushTimer=1;
    p.props.LoggerNameOffset=offsetof(Properties,logger);
    TRACEHANDLE session=0;
    if (StartTraceW(&session,name.c_str(),&p.props)!=ERROR_SUCCESS) return 20;
    auto stop=[&]{ControlTraceW(session,nullptr,&p.props,EVENT_TRACE_CONTROL_STOP);};
    if (EnableTraceEx2(session,&NetworkProvider,EVENT_CONTROL_CODE_ENABLE_PROVIDER,
            TRACE_LEVEL_INFORMATION,0,0,0,nullptr)!=ERROR_SUCCESS) {stop();return 21;}
    Traffic traffic;
    EVENT_TRACE_LOGFILEW log{};
    log.LoggerName=const_cast<wchar_t*>(name.c_str());
    log.ProcessTraceMode=PROCESS_TRACE_MODE_REAL_TIME|PROCESS_TRACE_MODE_EVENT_RECORD;
    log.EventRecordCallback=received;
    log.Context=&traffic;
    auto handle=OpenTraceW(&log);
    if (handle==INVALID_PROCESSTRACE_HANDLE) {stop();return 22;}
    std::atomic<bool> done(false);
    std::thread consumer([&]{ProcessTrace(&handle,1,nullptr,nullptr);done=true;});
    auto previous=GetTickCount64();
    InterlockedExchange(&data->status,1);
    while (!done && data->rate && WaitForSingleObject(parent,100)==WAIT_TIMEOUT) {
        if (GetTickCount()-static_cast<DWORD>(data->meter.heartbeat)>15000) break;
        auto now=GetTickCount64();
        if (now-previous>=1000) {
            publish(traffic,data->meter,now-previous);
            previous=now;
        }
    }
    stop();
    CloseTrace(handle);
    consumer.join();
    return 0;
}

UINT64 birth(HANDLE h) {
    FILETIME created{},exited{},kernel{},user{};
    if (!GetProcessTimes(h,&created,&exited,&kernel,&user)) return 0;
    return (static_cast<UINT64>(created.dwHighDateTime)<<32)|created.dwLowDateTime;
}

struct Session {
    HANDLE mapping = nullptr, process = nullptr;
    Shared* data = nullptr;
    ~Session() {
        if (data) {
            InterlockedExchange64(&data->rate, 0);
            UnmapViewOfFile(data);
        }
        if (mapping) CloseHandle(mapping);
        if (process) CloseHandle(process);
    }
};
std::wstring channel(const wchar_t* key) {
    return std::wstring(L"Local\\BloodTrayLimiter-") + key;
}

struct Api {
    HANDLE (WINAPI *open)(const char*,int,INT16,UINT64);
    BOOL (WINAPI *receive)(HANDLE,void*,UINT,UINT*,void*);
    BOOL (WINAPI *send)(HANDLE,const void*,UINT,UINT*,const void*);
    BOOL (WINAPI *shutdown)(HANDLE,int);
    BOOL (WINAPI *close)(HANDLE);
    bool init(HMODULE dll) {
        open = reinterpret_cast<decltype(open)>(GetProcAddress(dll,"WinDivertOpen"));
        receive = reinterpret_cast<decltype(receive)>(GetProcAddress(dll,"WinDivertRecv"));
        send = reinterpret_cast<decltype(send)>(GetProcAddress(dll,"WinDivertSend"));
        shutdown = reinterpret_cast<decltype(shutdown)>(GetProcAddress(dll,"WinDivertShutdown"));
        close = reinterpret_cast<decltype(close)>(GetProcAddress(dll,"WinDivertClose"));
        return open && receive && send && shutdown && close;
    }
};

// Snapshot owning PIDs, including multiple browser processes with the same executable.
std::set<DWORD> owners(const std::wstring& image) {
    std::set<DWORD> ids;
    HANDLE h = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0);
    if (h == INVALID_HANDLE_VALUE) return ids;
    PROCESSENTRY32W e{};
    e.dwSize = sizeof(e);
    if (Process32FirstW(h,&e)) do {
        if (!_wcsicmp(e.szExeFile,image.c_str())) ids.insert(e.th32ProcessID);
    } while (Process32NextW(h,&e));
    CloseHandle(h);
    return ids;
}

template<class Table, class Read>
void ports(Read read,const std::set<DWORD>& ids,std::set<USHORT>& result,std::set<USHORT>& others) {
    DWORD size = 0;
    if (read(nullptr,&size) != ERROR_INSUFFICIENT_BUFFER) return;
    std::vector<BYTE> buffer(size);
    if (read(buffer.data(),&size) != NO_ERROR) return;
    auto table = reinterpret_cast<const Table*>(buffer.data());
    for (DWORD i=0;i<table->dwNumEntries;++i) {
        const auto& row = table->table[i];
        if (row.dwOwningPid) (ids.count(row.dwOwningPid)?result:others).insert(ntohs(static_cast<USHORT>(row.dwLocalPort)));
    }
}

const std::string FilterBase = "inbound and !loopback and ";

// The filter for these ports, without the ones that others have too.
std::string rules_for(std::set<USHORT> tcp,std::set<USHORT> udp,const std::set<USHORT>& otherTcp,const std::set<USHORT>& otherUdp) {
    // Do not accidentally rate-limit another process on a shared local port.
    for (auto port:otherTcp) tcp.erase(port);
    for (auto port:otherUdp) udp.erase(port);
    std::string rules;
    auto add = [&](std::string proto,const std::set<USHORT>& list) {
        if (list.empty()) return;
        if (!rules.empty()) rules += " or ";
        rules += "(" + proto + ".PayloadLength > 0 and (";
        bool first = true;
        for (auto port:list) {
            if (!first) rules += " or ";
            rules += proto + ".DstPort == " + std::to_string(port);
            first = false;
        }
        rules += "))";
    };
    add("tcp",tcp);
    add("udp",udp);
    return rules.empty() ? "" : FilterBase + "(" + rules + ")";
}

std::string filter(const std::wstring& image,DWORD target=0) {
    if (image.empty() && !target) return FilterBase + "(tcp.PayloadLength > 0 or udp.PayloadLength > 0)";
    auto ids = target ? std::set<DWORD>{target} : owners(image);
    if (ids.empty()) return {};
    std::set<USHORT> tcp,udp,otherTcp,otherUdp;
    auto t = [](ULONG family) {return [family](void* p,DWORD* n) {
        return GetExtendedTcpTable(p,n,FALSE,family,TCP_TABLE_OWNER_PID_CONNECTIONS,0);
    };};
    auto u = [](ULONG family) {return [family](void* p,DWORD* n) {
        return GetExtendedUdpTable(p,n,FALSE,family,UDP_TABLE_OWNER_PID,0);
    };};
    ports<MIB_TCPTABLE_OWNER_PID>(t(AF_INET),ids,tcp,otherTcp);
    ports<MIB_TCP6TABLE_OWNER_PID>(t(AF_INET6),ids,tcp,otherTcp);
    ports<MIB_UDPTABLE_OWNER_PID>(u(AF_INET),ids,udp,otherUdp);
    ports<MIB_UDP6TABLE_OWNER_PID>(u(AF_INET6),ids,udp,otherUdp);
    return rules_for(tcp,udp,otherTcp,otherUdp);
}

// Carry fractional transmission time across packets. Catch up after timer jitter,
// but never bank unused bandwidth during long idle periods.
struct Pacer {
    steady_clock::time_point due = steady_clock::now();
    template<class Stopped>
    void wait(UINT bytes, LONG64 rate, Stopped stopped) {
        const auto now = steady_clock::now();
        due = std::max(due,now-milliseconds(15));
        due += nanoseconds(1000000000LL*bytes/std::clamp<LONG64>(rate,12500,1250000000));
        while (!stopped()) {
            auto left = due-steady_clock::now();
            if (left < milliseconds(1)) break;
            std::this_thread::sleep_for(std::min(duration_cast<milliseconds>(left),milliseconds(20)));
        }
    }
};

int shape(Api& api, Shared* data,HANDLE parent,const std::wstring& image,HANDLE target=nullptr,DWORD pid=0) {
    auto alive = [&] {return data->rate>0 && WaitForSingleObject(parent,0)==WAIT_TIMEOUT && (!target || WaitForSingleObject(target,0)==WAIT_TIMEOUT);};
    std::string current;
    HANDLE handle = INVALID_HANDLE_VALUE;
    std::thread pump;
    std::atomic<bool> drain(false), failed(false);
    Pacer pace;
    auto release = [&] {
        if (handle == INVALID_HANDLE_VALUE) return;
        drain = true;
        api.shutdown(handle,1);
        pump.join();
        api.close(handle);
        handle = INVALID_HANDLE_VALUE;
    };
    while (alive()) {
        auto next = filter(image,pid);
        if (next != current) {
            release();
            current = next;
            if (!current.empty()) {
                handle = api.open(current.c_str(),0,0,0);
                if (handle == INVALID_HANDLE_VALUE) return 10;
                drain = false;
                pump = std::thread([&] {
                    alignas(8) BYTE address[80]{};
                    BYTE packet[65575];
                    UINT len = 0;
                    while (api.receive(handle,packet,sizeof(packet),&len,address)) {
                        if (!drain) pace.wait(len,data->rate,[&]{return drain.load() || !data->rate;});
                        if (api.send(handle,packet,len,nullptr,address)) {
                            InterlockedExchangeAdd64(&data->total,len);
                        } else {
                            failed = true;
                            break;
                        }
                    }
                    if (!drain) failed = true;
                });
            }
        }
        InterlockedExchange(&data->status,current.empty()?2:1);
        for (int n=0;n<10 && alive() && !failed;++n) Sleep(40);
        if (failed) break;
    }
    release();
    return failed?11:0;
}
}

// Everything below is called from Blood. Texts are UTF-8 without an end mark.
namespace {
std::wstring wide(const uint8_t* text,uint64_t length) {
    if (!length || length>32768) return {};
    const auto from=reinterpret_cast<const char*>(text);
    const int size=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,from,static_cast<int>(length),nullptr,0);
    if (size<=0) return {};
    std::wstring out(static_cast<size_t>(size),L'\0');
    MultiByteToWideChar(CP_UTF8,0,from,static_cast<int>(length),out.data(),size);
    return out;
}
std::string narrow(const wchar_t* text) {
    const int size=WideCharToMultiByte(CP_UTF8,0,text,-1,nullptr,0,nullptr,nullptr);
    if (size<=1) return {};
    std::string out(static_cast<size_t>(size),'\0');
    WideCharToMultiByte(CP_UTF8,0,text,-1,out.data(),size,nullptr,nullptr);
    out.pop_back();
    return out;
}
// Puts `text` into `out` if it has the room, and says how long it is.
uint64_t give(const std::string& text,uint8_t* out,uint64_t room) {
    if (text.size()<=room) memcpy(out,text.data(),text.size());
    return text.size();
}
// A name that no other program can guess before it is used.
std::wstring new_key() {
    BYTE raw[16];
    if (BCryptGenRandom(nullptr,raw,sizeof(raw),BCRYPT_USE_SYSTEM_PREFERRED_RNG)) return {};
    std::wstring key;
    for (auto byte:raw) {key+=L"0123456789abcdef"[byte>>4];key+=L"0123456789abcdef"[byte&15];}
    return key;
}
Session* of(uint64_t handle) {return reinterpret_cast<Session*>(handle);}

// The question that Windows puts to the user. It waits for the answer on a thread of its own, so that
// whoever asked can go: a copy that is allowed only then finds that nobody shares memory with it.
struct Question {
    std::wstring program, args;
    std::unique_ptr<Session> session;
    std::mutex lock;
    std::condition_variable answered;
    bool over=false;
};
void put(std::shared_ptr<Question> q) {
    SHELLEXECUTEINFOW info{};
    info.cbSize=sizeof(info);
    info.fMask=SEE_MASK_NOCLOSEPROCESS|SEE_MASK_NOASYNC;
    info.lpVerb=L"runas";
    info.lpFile=q->program.c_str();
    info.lpParameters=q->args.c_str();
    info.nShow=SW_HIDE;
    const bool com=SUCCEEDED(CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED|COINIT_DISABLE_OLE1DDE));
    const bool started=ShellExecuteExW(&info) && info.hProcess;
    if (com) CoUninitialize();
    std::lock_guard guard(q->lock);
    if (started && q->session) q->session->process=info.hProcess;
    else {
        if (started) CloseHandle(info.hProcess);
        q->session.reset();
    }
    q->over=true;
    q->answered.notify_all();
}
std::shared_ptr<Question>& asked(uint64_t handle) {return *reinterpret_cast<std::shared_ptr<Question>*>(handle);}
}

// Read interface counters without starting WinDivert or an elevated trace: pairs of an adapter's id and
// the bytes it has received. Prefer hardware adapters so a VPN and its transport are not counted twice.
extern "C" int32_t bloodtray_online_adapters(uint8_t* out,uint64_t room) {
    MIB_IF_TABLE2* table = nullptr;
    if (GetIfTable2(&table) != NO_ERROR) return -1;
    uint64_t count = 0;
    for (bool hardware : {true, false}) {
        for (DWORD i = 0; i < table->NumEntries && (count+1)*16 <= room; ++i) {
            const auto& row = table->Table[i];
            if (row.OperStatus != IfOperStatusUp || row.Type == IF_TYPE_SOFTWARE_LOOPBACK ||
                row.InterfaceAndOperStatusFlags.FilterInterface ||
                (hardware && !row.InterfaceAndOperStatusFlags.HardwareInterface)) continue;
            const UINT64 pair[2] = {row.InterfaceLuid.Value, row.InOctets};
            memcpy(out+count++*16,pair,sizeof(pair));
        }
        if (count) break;
    }
    FreeMibTable(table);
    return static_cast<int32_t>(count);
}

// The programs that run, each as a line of its number, its parent's number and its name.
extern "C" uint64_t bloodtray_online_processes(uint8_t* out,uint64_t room) {
    std::string lines;
    HANDLE h = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS,0);
    if (h == INVALID_HANDLE_VALUE) return 0;
    PROCESSENTRY32W e{};
    e.dwSize = sizeof(e);
    if (Process32FirstW(h,&e)) do {
        if (e.th32ProcessID) lines += std::to_string(e.th32ProcessID)+"\t"+std::to_string(e.th32ParentProcessID)+"\t"+narrow(e.szExeFile)+"\n";
    } while (Process32NextW(h,&e));
    CloseHandle(h);
    return give(lines,out,room);
}

// When the process started, 0 if it is gone or protected. With its number that names it for good.
extern "C" uint64_t bloodtray_online_birth(uint32_t pid) {
    auto h=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,FALSE,pid);
    if (!h) return 0;
    auto time=birth(h);
    CloseHandle(h);
    return time;
}

// Asks the user, through Windows, for a copy of this program with administrator rights that limits, or
// with a negative `rate` only measures. `folder` is where the driver was fetched to. Returns the question,
// which `bloodtray_online_limiter_take` ends, or 0 if it cannot be put.
extern "C" uint64_t bloodtray_online_limiter_start(const uint8_t* image,uint64_t image_length,const uint8_t* folder,uint64_t folder_length,int64_t rate,uint32_t pid,uint64_t created) {
    const auto name=wide(image,image_length), from=wide(folder,folder_length), key=new_key();
    // A quote ends an argument, and a backslash before the last one takes its meaning. No folder here has
    // either.
    if ((!from.empty() && from.back()==L'\\') || key.empty() || name.size()>=MAX_PATH || from.find(L'"')!=std::wstring::npos || (rate>=0 && from.empty())) return 0;
    auto s=std::make_unique<Session>();
    s->mapping=CreateFileMappingW(INVALID_HANDLE_VALUE,nullptr,PAGE_READWRITE,0,sizeof(Shared),channel(key.c_str()).c_str());
    if (!s->mapping || GetLastError()==ERROR_ALREADY_EXISTS) return 0;
    s->data=static_cast<Shared*>(MapViewOfFile(s->mapping,FILE_MAP_ALL_ACCESS,0,0,sizeof(Shared)));
    if (!s->data) return 0;
    s->data->owner=GetCurrentProcessId();
    s->data->rate=rate;
    s->data->target=pid;
    s->data->created=created;
    if (wcscpy_s(s->data->image,MAX_PATH,name.c_str())) return 0;
    std::vector<wchar_t> exe(32768);
    const DWORD length=GetModuleFileNameW(nullptr,exe.data(),32768);
    if (!length || length>=32768) return 0;
    auto q=std::make_shared<Question>();
    q->program=exe.data();
    q->args=L"--limiter "+key;
    q->args+=rate<0?L" monitor":L" \""+from+L"\"";
    q->session=std::move(s);
    try {
        auto handle=std::make_unique<std::shared_ptr<Question>>(q);
        std::thread(put,q).detach();
        return reinterpret_cast<uint64_t>(handle.release());
    } catch (...) {
        return 0;
    }
}

// Waits up to `ms` for the user's answer. 0 once there is one.
extern "C" uint32_t bloodtray_online_limiter_asks(uint64_t question,uint32_t ms) {
    auto& q=*asked(question);
    std::unique_lock guard(q.lock);
    return q.answered.wait_for(guard,milliseconds(ms),[&]{return q.over;})?0:1;
}

// Ends the question. Returns the limit that was allowed, or 0 if it was refused or not answered.
extern "C" uint64_t bloodtray_online_limiter_take(uint64_t question) {
    auto q=asked(question);
    delete &asked(question);
    std::lock_guard guard(q->lock);
    // Without an answer the memory is given back now, so that a copy that comes later ends at once.
    auto session=std::move(q->session);
    return q->over?reinterpret_cast<uint64_t>(session.release()):0;
}

// Sets the limit and says how things stand: -1 the copy has ended, 0 it starts, 1 it limits, 2 there is
// nothing to limit. `total` gets the bytes let through so far.
extern "C" int32_t bloodtray_online_limiter_poll(uint64_t handle,int64_t rate,int64_t* total) {
    auto s=of(handle);
    if (WaitForSingleObject(s->process,0)!=WAIT_TIMEOUT) return -1;
    InterlockedExchange64(&s->data->rate,rate);
    *total=InterlockedCompareExchange64(&s->data->total,0,0);
    return s->data->status;
}

// What each process receives a second, pairs of its number and the bytes. -1 the copy has ended, -2
// there is nothing new to read just now.
extern "C" int32_t bloodtray_online_limiter_rates(uint64_t handle,uint8_t* out,uint64_t room) {
    auto s=of(handle);
    if (WaitForSingleObject(s->process,0)!=WAIT_TIMEOUT) return -1;
    auto& m=s->data->meter;
    InterlockedExchange(&m.heartbeat,GetTickCount());
    auto before=InterlockedCompareExchange(&m.generation,0,0);
    if (!before || before%2) return -2;
    auto n=static_cast<DWORD>(std::min<uint64_t>({m.count,room/16,MaxSamples}));
    for (DWORD i=0;i<n;++i) {
        const UINT64 pair[2]={m.samples[i].pid,m.samples[i].bytes};
        memcpy(out+i*16,pair,sizeof(pair));
    }
    return before==InterlockedCompareExchange(&m.generation,0,0)?static_cast<int32_t>(n):-2;
}

// Takes the limit away. The copy sees it at once and ends by itself.
extern "C" void bloodtray_online_limiter_stop(uint64_t handle) {delete of(handle);}

// Program Files, where only administrators can write.
extern "C" uint64_t bloodtray_online_program_files(uint8_t* out,uint64_t room) {
    PWSTR path=nullptr;
    std::string found;
    if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_ProgramFiles,KF_FLAG_DEFAULT,nullptr,&path))) found=narrow(path);
    CoTaskMemFree(path);
    return give(found,out,room);
}

// What the copy does: measures, or with the path of the driver's DLL limits, until it is no longer wanted.
extern "C" int32_t bloodtray_online_limiter_work(const uint8_t* key_text,uint64_t key_length,const uint8_t* dll_text,uint64_t dll_length) {
    const auto key=wide(key_text,key_length), path=wide(dll_text,dll_length);
    HANDLE mapping=OpenFileMappingW(FILE_MAP_ALL_ACCESS,FALSE,channel(key.c_str()).c_str());
    if (!mapping) return 2;
    auto data=static_cast<Shared*>(MapViewOfFile(mapping,FILE_MAP_ALL_ACCESS,0,0,sizeof(Shared)));
    CloseHandle(mapping);
    if (!data) return 3;
    auto image=std::wstring(data->image,MAX_PATH);
    image.resize(wcsnlen(image.c_str(),MAX_PATH));
    HANDLE parent=OpenProcess(SYNCHRONIZE,FALSE,data->owner);
    int status=4;
    if (parent && path.empty()) {
        InterlockedExchange(&data->meter.heartbeat,GetTickCount());
        status=measure(data,parent,key.c_str());
        CloseHandle(parent);
    } else if (parent) {
        const DWORD pid=data->target;
        HANDLE target=pid?OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION|SYNCHRONIZE,FALSE,pid):nullptr;
        const bool valid=!pid || (target && data->created && birth(target)==data->created);
        auto dll=LoadLibraryExW(path.c_str(),nullptr,LOAD_LIBRARY_SEARCH_SYSTEM32|LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR);
        Api api{};
        if (valid && dll && api.init(dll)) status=shape(api,data,parent,image,target,pid);
        if (target) CloseHandle(target);
        if (dll) FreeLibrary(dll);
        CloseHandle(parent);
    }
    UnmapViewOfFile(data);
    return status;
}

// For the tests, which never start the copy: the filter for a process, or for the ports in `mine` and
// `others`, each three bytes, 0 for TCP or 1 for UDP and the port.
extern "C" uint64_t bloodtray_online_limiter_filter(uint32_t pid,uint8_t* out,uint64_t room) {return give(filter({},pid),out,room);}
extern "C" uint64_t bloodtray_online_limiter_rules(const uint8_t* mine,uint64_t mine_length,const uint8_t* others,uint64_t others_length,uint8_t* out,uint64_t room) {
    std::set<USHORT> sets[2][2];
    auto read=[](const uint8_t* list,uint64_t length,std::set<USHORT>* into) {
        for (uint64_t i=0;i+3<=length;i+=3) into[list[i]&1].insert(static_cast<USHORT>(list[i+1]|list[i+2]<<8));
    };
    read(mine,mine_length,sets[0]);
    read(others,others_length,sets[1]);
    return give(rules_for(sets[0][0],sets[0][1],sets[1][0],sets[1][1]),out,room);
}
// And how long the shaper holds `bytes` back at `rate` bytes a second, in microseconds.
extern "C" uint64_t bloodtray_online_limiter_pace(uint32_t bytes,int64_t rate) {
    const auto begun=steady_clock::now();
    Pacer p;
    for (UINT n=0;n<bytes;n+=1250) p.wait(std::min(1250u,bytes-n),rate,[]{return false;});
    return static_cast<uint64_t>(duration_cast<microseconds>(steady_clock::now()-begun).count());
}
