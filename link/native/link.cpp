// What Windows does for the area "link" beside helpers, sound and pictures: the networks of the PC, a
// certificate for the page of the phone, what the firewall lets in, input and the clipboard.
#include "common.h"
#include <ws2tcpip.h>
#include <bcrypt.h>
#include <iphlpapi.h>
#include <ncrypt.h>
#include <netfw.h>
#include <wincrypt.h>
#include <wrl/client.h>
#include <vector>

using Microsoft::WRL::ComPtr;

extern "C" uint32_t bloodtray_link_random(uint8_t* out, size_t length) {
    return BCRYPT_SUCCESS(BCryptGenRandom(nullptr, out, static_cast<ULONG>(length), BCRYPT_USE_SYSTEM_PREFERRED_RNG));
}

// Marks a file as one from the internet, as browsers do with what they fetch.
extern "C" uint32_t bloodtray_link_mark(const uint8_t* path, size_t length) {
    const Handle file(CreateFileW((wide(path, length) + L":Zone.Identifier").c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr));
    const char text[] = "[ZoneTransfer]\r\nZoneId=3\r\n";
    DWORD went = 0;
    return file && WriteFile(file.h, text, sizeof(text) - 1, &went, nullptr) && went == sizeof(text) - 1;
}

// The IPv4 addresses of the networks that are up: address, name, and 1 if the network leads further.
extern "C" uint64_t bloodtray_link_networks(uint8_t* out, size_t room) {
    ULONG size = 1 << 15;
    std::vector<uint8_t> list;
    ULONG error = ERROR_BUFFER_OVERFLOW;
    for (int i = 0; i < 4 && error == ERROR_BUFFER_OVERFLOW; ++i) {
        list.resize(size);
        error = GetAdaptersAddresses(AF_INET, GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST | GAA_FLAG_SKIP_DNS_SERVER | GAA_FLAG_INCLUDE_GATEWAYS,
                                     nullptr, reinterpret_cast<IP_ADAPTER_ADDRESSES*>(list.data()), &size);
    }
    std::string text;
    if (error != NO_ERROR) return 0;
    for (auto* a = reinterpret_cast<IP_ADAPTER_ADDRESSES*>(list.data()); a; a = a->Next) {
        if (a->OperStatus != IfOperStatusUp || a->IfType == IF_TYPE_SOFTWARE_LOOPBACK) continue;
        for (auto* u = a->FirstUnicastAddress; u; u = u->Next) {
            char address[INET_ADDRSTRLEN] = {};
            auto* in = reinterpret_cast<sockaddr_in*>(u->Address.lpSockaddr);
            if (in->sin_family == AF_INET && inet_ntop(AF_INET, &in->sin_addr, address, sizeof(address)))
                text += std::string(address) + "\t" + plain(narrow(a->FriendlyName)) + "\t" + (a->FirstGatewayAddress ? "1" : "0") + "\n";
        }
    }
    return give(text, out, room);
}

namespace {
struct Key {
    NCRYPT_HANDLE h = 0;
    ~Key() { if (h) NCryptFreeObject(h); }
};

std::string base64(const char* what, const std::vector<uint8_t>& bytes) {
    DWORD size = 0;
    CryptBinaryToStringA(bytes.data(), static_cast<DWORD>(bytes.size()), CRYPT_STRING_BASE64 | CRYPT_STRING_NOCR, nullptr, &size);
    std::string text(size, '\0');
    if (!CryptBinaryToStringA(bytes.data(), static_cast<DWORD>(bytes.size()), CRYPT_STRING_BASE64 | CRYPT_STRING_NOCR, text.data(), &size)) return {};
    text.resize(size);
    return std::string("-----BEGIN ") + what + "-----\n" + text + "-----END " + what + "-----\n";
}

bool encoded(const char* type, const void* what, std::vector<uint8_t>& out) {
    DWORD size = 0;
    if (!CryptEncodeObjectEx(X509_ASN_ENCODING, type, what, 0, nullptr, nullptr, &size)) return false;
    out.resize(size);
    if (!CryptEncodeObjectEx(X509_ASN_ENCODING, type, what, 0, nullptr, out.data(), &size)) return false;
    out.resize(size);
    return true;
}
}  // namespace

// A certificate for the address `ip` that signs itself, and its key, as PEM. Windows makes both in memory:
// nothing goes into a store of Windows, and no key is kept.
extern "C" uint64_t bloodtray_link_certificate(const uint8_t* ip, size_t length, uint8_t* out, size_t room) {
    IN_ADDR address{};
    if (inet_pton(AF_INET, std::string(reinterpret_cast<const char*>(ip), length).c_str(), &address) != 1) return 0;
    Key provider, key;
    if (NCryptOpenStorageProvider(&provider.h, MS_KEY_STORAGE_PROVIDER, 0) != ERROR_SUCCESS) return 0;
    if (NCryptCreatePersistedKey(provider.h, &key.h, BCRYPT_ECDSA_P256_ALGORITHM, nullptr, 0, 0) != ERROR_SUCCESS) return 0;
    DWORD policy = NCRYPT_ALLOW_EXPORT_FLAG | NCRYPT_ALLOW_PLAINTEXT_EXPORT_FLAG;
    if (NCryptSetProperty(key.h, NCRYPT_EXPORT_POLICY_PROPERTY, reinterpret_cast<BYTE*>(&policy), sizeof(policy), 0) != ERROR_SUCCESS) return 0;
    if (NCryptFinalizeKey(key.h, NCRYPT_SILENT_FLAG) != ERROR_SUCCESS) return 0;

    std::vector<uint8_t> name, names, uses, basic, usage;
    DWORD size = 0;
    CertStrToNameW(X509_ASN_ENCODING, L"CN=BloodTray", CERT_X500_NAME_STR, nullptr, nullptr, &size, nullptr);
    name.resize(size);
    if (!CertStrToNameW(X509_ASN_ENCODING, L"CN=BloodTray", CERT_X500_NAME_STR, nullptr, name.data(), &size, nullptr)) return 0;
    CERT_ALT_NAME_ENTRY entry{};
    entry.dwAltNameChoice = CERT_ALT_NAME_IP_ADDRESS;
    entry.IPAddress = {4, reinterpret_cast<BYTE*>(&address)};
    CERT_ALT_NAME_INFO alternative{1, &entry};
    char server[] = szOID_PKIX_KP_SERVER_AUTH;
    char* purposes[] = {server};
    CERT_ENHKEY_USAGE purpose{1, purposes};
    CERT_BASIC_CONSTRAINTS2_INFO none{};
    BYTE signs = CERT_DIGITAL_SIGNATURE_KEY_USAGE;
    CRYPT_BIT_BLOB bits{1, &signs, 0};
    if (!encoded(X509_ALTERNATE_NAME, &alternative, names) || !encoded(X509_ENHANCED_KEY_USAGE, &purpose, uses) ||
        !encoded(X509_BASIC_CONSTRAINTS2, &none, basic) || !encoded(X509_KEY_USAGE, &bits, usage)) return 0;
    char oids[4][16] = {szOID_SUBJECT_ALT_NAME2, szOID_ENHANCED_KEY_USAGE, szOID_BASIC_CONSTRAINTS2, szOID_KEY_USAGE};
    CERT_EXTENSION list[] = {
        {oids[0], FALSE, {static_cast<DWORD>(names.size()), names.data()}},
        {oids[1], FALSE, {static_cast<DWORD>(uses.size()), uses.data()}},
        {oids[2], TRUE, {static_cast<DWORD>(basic.size()), basic.data()}},
        {oids[3], TRUE, {static_cast<DWORD>(usage.size()), usage.data()}},
    };
    CERT_EXTENSIONS extensions{4, list};
    CERT_NAME_BLOB subject{size, name.data()};
    char how[] = szOID_ECDSA_SHA256;
    CRYPT_ALGORITHM_IDENTIFIER algorithm{how, {}};
    // From yesterday, as the clock of a phone can be behind, for a year: phones refuse a long one.
    FILETIME now{};
    GetSystemTimeAsFileTime(&now);
    const uint64_t ticks = (static_cast<uint64_t>(now.dwHighDateTime) << 32) | now.dwLowDateTime, day = 864000000000ull;
    SYSTEMTIME begin{}, finish{};
    const uint64_t first = ticks - day, end = ticks + 365 * day;
    const FILETIME a{static_cast<DWORD>(first), static_cast<DWORD>(first >> 32)}, b{static_cast<DWORD>(end), static_cast<DWORD>(end >> 32)};
    FileTimeToSystemTime(&a, &begin);
    FileTimeToSystemTime(&b, &finish);
    PCCERT_CONTEXT made = CertCreateSelfSignCertificate(key.h, &subject, CERT_CREATE_SELFSIGN_NO_KEY_INFO, nullptr, &algorithm, &begin, &finish, &extensions);
    if (!made) return 0;
    const std::vector<uint8_t> certificate(made->pbCertEncoded, made->pbCertEncoded + made->cbCertEncoded);
    CertFreeCertificateContext(made);
    if (NCryptExportKey(key.h, 0, NCRYPT_PKCS8_PRIVATE_KEY_BLOB, nullptr, nullptr, 0, &size, NCRYPT_SILENT_FLAG) != ERROR_SUCCESS) return 0;
    std::vector<uint8_t> secret(size);
    if (NCryptExportKey(key.h, 0, NCRYPT_PKCS8_PRIVATE_KEY_BLOB, nullptr, secret.data(), size, &size, NCRYPT_SILENT_FLAG) != ERROR_SUCCESS) return 0;
    secret.resize(size);
    const std::string text = base64("CERTIFICATE", certificate) + base64("PRIVATE KEY", secret);
    SecureZeroMemory(secret.data(), secret.size());
    return give(text, out, room);
}

// The rules of Windows' firewall that name `program` anywhere, one a line. They are only read.
extern "C" uint64_t bloodtray_link_firewall_rules(const uint8_t* program, size_t length, uint8_t* out, size_t room) {
    const std::wstring wanted = wide(program, length);
    HKEY key = nullptr;
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\FirewallRules", 0, KEY_READ, &key) != ERROR_SUCCESS)
        return 0;
    std::string text;
    std::vector<wchar_t> value(32768);
    for (DWORD i = 0;; ++i) {
        wchar_t name[512];
        DWORD chars = 512, bytes = static_cast<DWORD>(value.size() * sizeof(wchar_t));
        const LSTATUS status = RegEnumValueW(key, i, name, &chars, nullptr, nullptr, reinterpret_cast<BYTE*>(value.data()), &bytes);
        if (status != ERROR_SUCCESS) break;
        size_t count = bytes / sizeof(wchar_t);
        while (count && !value[count - 1]) --count;
        if (FindStringOrdinal(FIND_FROMSTART, value.data(), static_cast<int>(count), wanted.c_str(), static_cast<int>(wanted.size()), TRUE) >= 0)
            text += plain(narrow(value.data(), count)) + "\n";
    }
    RegCloseKey(key);
    return give(text, out, room);
}

// Which kinds of networks the PC is in now with the firewall on: 1 domain, 2 private, 4 public. 256 if
// Windows does not say.
extern "C" uint32_t bloodtray_link_firewall_profiles() {
    Apartment com;
    ComPtr<INetFwPolicy2> policy;
    long active = 0;
    if (!com.ok() || FAILED(CoCreateInstance(__uuidof(NetFwPolicy2), nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&policy))) ||
        FAILED(policy->get_CurrentProfileTypes(&active))) return 256;
    uint32_t found = 0;
    for (const auto kind : {NET_FW_PROFILE2_DOMAIN, NET_FW_PROFILE2_PRIVATE, NET_FW_PROFILE2_PUBLIC}) {
        VARIANT_BOOL on = VARIANT_FALSE;
        if ((active & kind) && SUCCEEDED(policy->get_FirewallEnabled(kind, &on)) && on) found |= static_cast<uint32_t>(kind);
    }
    return found;
}

// Presses keys and moves the mouse. Each step is five numbers of 32 bits: 1 for a key and 0 for the mouse,
// the flags of Windows, then the key and its scan code, or how far to the right and down, and the wheel.
extern "C" uint32_t bloodtray_link_input(const uint8_t* steps, size_t length) {
    std::vector<INPUT> list;
    for (size_t at = 0; at + 20 <= length; at += 20) {
        int32_t n[5];
        memcpy(n, steps + at, sizeof(n));
        INPUT one{};
        if (n[0] == 1) {
            one.type = INPUT_KEYBOARD;
            one.ki.dwFlags = static_cast<DWORD>(n[1]);
            one.ki.wVk = static_cast<WORD>(n[2]);
            one.ki.wScan = static_cast<WORD>(n[3]);
        } else {
            one.type = INPUT_MOUSE;
            one.mi.dwFlags = static_cast<DWORD>(n[1]);
            one.mi.dx = n[2];
            one.mi.dy = n[3];
            one.mi.mouseData = static_cast<DWORD>(n[4]);
        }
        list.push_back(one);
    }
    return list.empty() ? 0 : SendInput(static_cast<UINT>(list.size()), list.data(), sizeof(INPUT));
}

namespace {
// The clipboard for the length of a call. It needs a window to belong to, one that nobody sees.
struct Clipboard {
    HWND window = CreateWindowExW(0, L"STATIC", nullptr, 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
    bool open = false;
    Clipboard() {
        for (int i = 0; window && !open && i < 10; ++i) {
            open = OpenClipboard(window);
            if (!open) Sleep(10);
        }
    }
    ~Clipboard() {
        if (open) CloseClipboard();
        if (window) DestroyWindow(window);
    }
    Clipboard(const Clipboard&) = delete;
    Clipboard& operator=(const Clipboard&) = delete;
};

// Whether a program, such as a keeper of passwords, has said that nobody is to pass this on.
bool is_private() {
    if (IsClipboardFormatAvailable(RegisterClipboardFormatW(L"ExcludeClipboardContentFromMonitorProcessing"))) return true;
    for (const wchar_t* name : {L"CanIncludeInClipboardHistory", L"CanUploadToCloudClipboard"}) {
        const HANDLE data = GetClipboardData(RegisterClipboardFormatW(name));
        const auto* value = data ? static_cast<const DWORD*>(GlobalLock(data)) : nullptr;
        const bool no = value && GlobalSize(data) >= sizeof(DWORD) && !*value;
        if (value) GlobalUnlock(data);
        if (no) return true;
    }
    return false;
}
}  // namespace

// A number that changes with each copy.
extern "C" uint32_t bloodtray_link_clip_stamp() { return GetClipboardSequenceNumber(); }

// The text there. -1 if there is none, -2 if it is not to be passed on, -3 if another program has it open.
extern "C" int64_t bloodtray_link_clip_read(uint8_t* out, size_t room) {
    const Clipboard clip;
    if (!clip.open) return -3;
    if (is_private()) return -2;
    const HANDLE data = GetClipboardData(CF_UNICODETEXT);
    const auto* text = data ? static_cast<const wchar_t*>(GlobalLock(data)) : nullptr;
    if (!text) return -1;
    const std::string all = narrow(text, wcsnlen(text, GlobalSize(data) / sizeof(wchar_t)));
    GlobalUnlock(data);
    return static_cast<int64_t>(give(all, out, room));
}

extern "C" uint32_t bloodtray_link_clip_write(const uint8_t* text, size_t length) {
    const std::wstring all = wide(text, length);
    const Clipboard clip;
    const HGLOBAL data = GlobalAlloc(GMEM_MOVEABLE, (all.size() + 1) * sizeof(wchar_t));
    if (!clip.open || !data) {
        if (data) GlobalFree(data);
        return 0;
    }
    memcpy(GlobalLock(data), all.c_str(), (all.size() + 1) * sizeof(wchar_t));
    GlobalUnlock(data);
    if (EmptyClipboard() && SetClipboardData(CF_UNICODETEXT, data)) return 1;
    GlobalFree(data);
    return 0;
}
