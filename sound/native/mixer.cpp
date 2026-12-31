// What Windows knows and lets change about sound: the devices, the programs that play on one, their volume
// and their device, and the input of a microphone. Every answer is a text of lines and tabs, or "!" and the
// number of the error. What is changed, and whether at all, is decided in Blood.
#include "com.h"
#include <audiopolicy.h>
#include <devicetopology.h>
#include <endpointvolume.h>
#include <ks.h>
#include <ksmedia.h>
#include <mmdeviceapi.h>
#include <propsys.h>
#include <roapi.h>
#include <tlhelp32.h>
#include <winstring.h>
#include <wrl/client.h>
#include <cmath>
#include <cstdio>

using Microsoft::WRL::ComPtr;

namespace {

// PKEY_Device_FriendlyName, whose header needs others that are not in the toolchain.
const PROPERTYKEY FriendlyName = {{0xa45c254e, 0xdf1c, 0x4efd, {0x80, 0x20, 0x67, 0xd1, 0x46, 0xa8, 0x50, 0xe0}}, 14};

std::string error(HRESULT hr) {
    char text[16];
    snprintf(text, sizeof(text), "!%d", static_cast<int>(hr));
    return text;
}

// A name in a line: without what would end it.
std::string plain(std::string text) {
    for (auto& c : text) if (static_cast<unsigned char>(c) < 32) c = ' ';
    return text;
}

HRESULT all_devices(ComPtr<IMMDeviceEnumerator>& all) {
    return CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, IID_PPV_ARGS(&all));
}

HRESULT device_of(const std::wstring& id, EDataFlow way, ComPtr<IMMDevice>& device) {
    ComPtr<IMMDeviceEnumerator> all;
    ComPtr<IMMEndpoint> end;
    HRESULT hr = all_devices(all);
    if (SUCCEEDED(hr)) hr = all->GetDevice(id.c_str(), &device);
    if (SUCCEEDED(hr)) hr = device.As(&end);
    EDataFlow found = eAll;
    if (SUCCEEDED(hr)) hr = end->GetDataFlow(&found);
    return SUCCEEDED(hr) && found != way ? E_INVALIDARG : hr;
}

HRESULT sessions_of(const std::wstring& id, ComPtr<IAudioSessionEnumerator>& list) {
    ComPtr<IMMDevice> device;
    ComPtr<IAudioSessionManager2> manager;
    HRESULT hr = device_of(id, eRender, device);
    if (SUCCEEDED(hr)) hr = device->Activate(__uuidof(IAudioSessionManager2), CLSCTX_ALL, nullptr, &manager);
    if (SUCCEEDED(hr)) hr = manager->GetSessionEnumerator(&list);
    return hr;
}

struct Session {
    DWORD pid = 0;
    AudioSessionState state = AudioSessionStateExpired;
    ComPtr<ISimpleAudioVolume> volume;
};

// False for one that is over or that Windows does not tell about.
bool session_at(IAudioSessionEnumerator* list, int place, Session& s) {
    ComPtr<IAudioSessionControl> control;
    ComPtr<IAudioSessionControl2> more;
    return SUCCEEDED(list->GetSession(place, &control)) && SUCCEEDED(control.As(&more)) && SUCCEEDED(control.As(&s.volume)) &&
        SUCCEEDED(more->GetProcessId(&s.pid)) && SUCCEEDED(more->GetState(&s.state)) && s.state != AudioSessionStateExpired;
}

// The control for the gain of the input's own amplifier, if the way from the plug to Windows has one. It
// never goes through a mixer into the way of another input.
HRESULT amplifier(IMMDevice* device, ComPtr<IAudioVolumeLevel>& level) {
    ComPtr<IDeviceTopology> topology;
    ComPtr<IConnector> plug, other;
    ComPtr<IPart> part;
    HRESULT hr = device->Activate(__uuidof(IDeviceTopology), CLSCTX_ALL, nullptr, &topology);
    if (SUCCEEDED(hr)) hr = topology->GetConnector(0, &plug);
    if (SUCCEEDED(hr)) hr = plug->GetConnectedTo(&other);
    if (SUCCEEDED(hr)) hr = other.As(&part);
    for (int i = 0; SUCCEEDED(hr) && i < 32; ++i) {
        ComPtr<IPartsList> parts;
        UINT count = 0;
        if (FAILED(hr = part->EnumPartsIncoming(&parts))) break;
        if (FAILED(hr = parts->GetCount(&count))) break;
        if (count != 1) return E_NOTFOUND;
        ComPtr<IPart> next;
        if (FAILED(hr = parts->GetPart(0, &next))) break;
        part = next;
        GUID kind{};
        if (FAILED(hr = part->GetSubType(&kind))) break;
        if (kind != KSNODETYPE_VOLUME) continue;
        if (FAILED(part->Activate(CLSCTX_ALL, IID_PPV_ARGS(&level)))) continue;
        float least = 0, most = 0, step = 0;
        if (SUCCEEDED(level->GetLevelRange(0, &least, &most, &step)) && least >= 0 && most > least) return S_OK;
        level.Reset();
    }
    return FAILED(hr) ? hr : E_NOTFOUND;
}

std::string range(float least, float most, float step, float now) {
    char text[96];
    snprintf(text, sizeof(text), "%.4f\t%.4f\t%.4f\t%.4f\n", least, most, step, now);
    return text;
}

// The part of Windows behind Settings > Sound > Volume mixer that gives a program its own device. Microsoft
// does not document it; its places have been the same since Windows 10 21H2.
struct __declspec(uuid("ab3d4648-e242-459f-b02f-541c70306324")) Policy : public IInspectable {
    virtual HRESULT STDMETHODCALLTYPE Before0() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before1() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before2() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before3() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before4() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before5() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before6() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before7() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before8() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before9() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before10() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before11() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before12() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before13() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before14() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before15() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before16() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before17() = 0;
    virtual HRESULT STDMETHODCALLTYPE Before18() = 0;
    virtual HRESULT STDMETHODCALLTYPE SetDevice(UINT32 pid, EDataFlow way, ERole role, HSTRING device) = 0;
    virtual HRESULT STDMETHODCALLTYPE GetDevice(UINT32 pid, EDataFlow way, ERole role, HSTRING* device) = 0;
};

HRESULT policy_of(ComPtr<Policy>& policy) {
    HSTRING_HEADER header;
    HSTRING name = nullptr;
    const wchar_t text[] = L"Windows.Media.Internal.AudioPolicyConfig";
    HRESULT hr = WindowsCreateStringReference(text, static_cast<UINT32>(wcslen(text)), &header, &name);
    if (SUCCEEDED(hr)) hr = RoGetActivationFactory(name, __uuidof(Policy), &policy);
    return hr;
}

// How that part names a device that plays.
const std::wstring Before = L"\\\\?\\SWD#MMDEVAPI#", After = L"#{e6327cad-dcec-4949-ae8a-991e976a79d2}";
}  // namespace

// The devices that play, or the ones that record, the default one first: its number, and its name.
extern "C" uint64_t bloodtray_sound_devices(uint32_t recording, uint8_t* out, size_t room) {
    Apartment com;
    ComPtr<IMMDeviceEnumerator> all;
    ComPtr<IMMDeviceCollection> list;
    const EDataFlow way = recording ? eCapture : eRender;
    HRESULT hr = all_devices(all);
    if (SUCCEEDED(hr)) hr = all->EnumAudioEndpoints(way, DEVICE_STATE_ACTIVE, &list);
    UINT count = 0;
    if (SUCCEEDED(hr)) hr = list->GetCount(&count);
    if (FAILED(hr)) return give(error(hr), out, room);
    std::string first, rest, chosen;
    ComPtr<IMMDevice> usual;
    LPWSTR id = nullptr;
    if (SUCCEEDED(all->GetDefaultAudioEndpoint(way, eConsole, &usual)) && SUCCEEDED(usual->GetId(&id))) {
        chosen = narrow(id);
        CoTaskMemFree(id);
    }
    for (UINT i = 0; i < count; ++i) {
        ComPtr<IMMDevice> device;
        ComPtr<IPropertyStore> about;
        if (FAILED(list->Item(i, &device)) || FAILED(device->GetId(&id))) continue;
        const std::string number = narrow(id);
        CoTaskMemFree(id);
        PROPVARIANT name{};
        if (SUCCEEDED(device->OpenPropertyStore(STGM_READ, &about)) && SUCCEEDED(about->GetValue(FriendlyName, &name)) &&
            name.vt == VT_LPWSTR)
            (number == chosen ? first : rest) += number + "\t" + plain(narrow(name.pwszVal)) + "\n";
        PropVariantClear(&name);
    }
    return give(first + rest, out, room);
}

// The programs with sound on a device: process, 1 while it plays, 1 if it is mute, per cent.
extern "C" uint64_t bloodtray_sound_sessions(const uint8_t* id, size_t length, uint8_t* out, size_t room) {
    Apartment com;
    ComPtr<IAudioSessionEnumerator> list;
    int count = 0;
    HRESULT hr = sessions_of(wide(id, length), list);
    if (SUCCEEDED(hr)) hr = list->GetCount(&count);
    if (FAILED(hr)) return give(error(hr), out, room);
    std::string text;
    for (int i = 0; i < count; ++i) {
        Session s;
        float level = 0;
        BOOL mute = FALSE;
        if (!session_at(list.Get(), i, s) || FAILED(s.volume->GetMasterVolume(&level)) || FAILED(s.volume->GetMute(&mute))) continue;
        char line[64];
        snprintf(line, sizeof(line), "%lu\t%d\t%d\t%ld\n", s.pid, s.state == AudioSessionStateActive, mute != 0, std::lround(level * 100));
        text += line;
    }
    return give(text, out, room);
}

// Sets the volume (0, in per cent) or the mute (1) of one process on a device. The number of its sessions,
// or the error.
extern "C" int32_t bloodtray_sound_set_session(const uint8_t* id, size_t length, uint32_t pid, uint32_t what, uint32_t value) {
    Apartment com;
    ComPtr<IAudioSessionEnumerator> list;
    int count = 0, changed = 0;
    HRESULT hr = sessions_of(wide(id, length), list);
    if (SUCCEEDED(hr)) hr = list->GetCount(&count);
    for (int i = 0; SUCCEEDED(hr) && i < count; ++i) {
        Session s;
        if (!session_at(list.Get(), i, s) || s.pid != pid) continue;
        hr = what ? s.volume->SetMute(value != 0, nullptr) : s.volume->SetMasterVolume((value > 100 ? 100 : value) / 100.0f, nullptr);
        ++changed;
    }
    return FAILED(hr) ? hr : changed;
}

// Every process: its number, its parent's and its name.
extern "C" uint64_t bloodtray_sound_processes(uint8_t* out, size_t room) {
    const HANDLE all = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (all == INVALID_HANDLE_VALUE) return 0;
    std::string text;
    PROCESSENTRY32W one{};
    one.dwSize = sizeof(one);
    for (BOOL more = Process32FirstW(all, &one); more; more = Process32NextW(all, &one))
        text += std::to_string(one.th32ProcessID) + "\t" + std::to_string(one.th32ParentProcessID) + "\t" + plain(narrow(one.szExeFile)) + "\n";
    CloseHandle(all);
    return give(text, out, room);
}

extern "C" uint32_t bloodtray_sound_own_pid() { return GetCurrentProcessId(); }

// A microphone: its level in per cent and its mute, then the range and the value of its level in dB, then
// those of its amplifier if it has one.
extern "C" uint64_t bloodtray_sound_input(const uint8_t* id, size_t length, uint8_t* out, size_t room) {
    Apartment com;
    ComPtr<IMMDevice> device;
    ComPtr<IAudioEndpointVolume> volume;
    float level = 0, least = 0, most = 0, step = 0, now = 0;
    BOOL mute = FALSE;
    HRESULT hr = device_of(wide(id, length), eCapture, device);
    if (SUCCEEDED(hr)) hr = device->Activate(__uuidof(IAudioEndpointVolume), CLSCTX_ALL, nullptr, &volume);
    if (SUCCEEDED(hr)) hr = volume->GetMasterVolumeLevelScalar(&level);
    if (SUCCEEDED(hr)) hr = volume->GetMute(&mute);
    if (FAILED(hr)) return give(error(hr), out, room);
    std::string text = std::to_string(std::lround(level * 100)) + "\t" + (mute ? "1" : "0") + "\n";
    if (SUCCEEDED(volume->GetVolumeRange(&least, &most, &step)) && SUCCEEDED(volume->GetMasterVolumeLevel(&now)))
        text += range(least, most, step, now);
    else
        text += "\n";
    ComPtr<IAudioVolumeLevel> own;
    if (SUCCEEDED(amplifier(device.Get(), own)) && SUCCEEDED(own->GetLevelRange(0, &least, &most, &step)) && SUCCEEDED(own->GetLevel(0, &now)))
        text += range(least, most, step, now);
    return give(text, out, room);
}

// Sets of a microphone its level in per cent (0), its mute (1), its level in dB (2) or its amplifier (3).
extern "C" int32_t bloodtray_sound_set_input(const uint8_t* id, size_t length, uint32_t what, float value) {
    if (!std::isfinite(value)) return E_INVALIDARG;
    Apartment com;
    ComPtr<IMMDevice> device;
    HRESULT hr = device_of(wide(id, length), eCapture, device);
    if (FAILED(hr)) return hr;
    if (what == 3) {
        ComPtr<IAudioVolumeLevel> own;
        hr = amplifier(device.Get(), own);
        return FAILED(hr) ? hr : own->SetLevelUniform(value, nullptr);
    }
    ComPtr<IAudioEndpointVolume> volume;
    hr = device->Activate(__uuidof(IAudioEndpointVolume), CLSCTX_ALL, nullptr, &volume);
    if (FAILED(hr)) return hr;
    if (what == 0) return volume->SetMasterVolumeLevelScalar(value < 0 ? 0 : value > 100 ? 1 : value / 100, nullptr);
    if (what == 1) return volume->SetMute(value != 0, nullptr);
    return volume->SetMasterVolumeLevel(value, nullptr);
}

// The device that a process was given of its own, "" for the default one.
extern "C" uint64_t bloodtray_sound_routed(uint32_t pid, uint8_t* out, size_t room) {
    Apartment com;
    ComPtr<Policy> policy;
    HSTRING device = nullptr;
    HRESULT hr = policy_of(policy);
    if (SUCCEEDED(hr)) hr = policy->GetDevice(pid, eRender, eMultimedia, &device);
    if (FAILED(hr)) return give(error(hr), out, room);
    std::wstring name = WindowsGetStringRawBuffer(device, nullptr);
    WindowsDeleteString(device);
    if (name.size() > Before.size() + After.size() && !name.compare(0, Before.size(), Before))
        name = name.substr(Before.size(), name.size() - Before.size() - After.size());
    return give(narrow(name.c_str()), out, room);
}

// Gives a process a device of its own to play on, or with "" the default one again. Windows keeps it for
// the program, as its own settings do.
extern "C" int32_t bloodtray_sound_route(uint32_t pid, const uint8_t* id, size_t length) {
    Apartment com;
    ComPtr<Policy> policy;
    HRESULT hr = policy_of(policy);
    if (FAILED(hr)) return hr;
    HSTRING device = nullptr;
    if (length) {
        const std::wstring name = Before + wide(id, length) + After;
        if (FAILED(hr = WindowsCreateString(name.c_str(), static_cast<UINT32>(name.size()), &device))) return hr;
    }
    hr = policy->SetDevice(pid, eRender, eMultimedia, device);
    if (SUCCEEDED(hr)) hr = policy->SetDevice(pid, eRender, eConsole, device);
    WindowsDeleteString(device);
    return hr;
}
