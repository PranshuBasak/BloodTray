// Media Foundation, asked for when it is needed. The "N" editions of Windows come without it, and a program
// that is linked with it does not even start there. In this namespace these names stand for Windows' own.
#pragma once
#include "capture.h"

#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <mftransform.h>

namespace bloodtray_record {

template <class F> F mf_function(const wchar_t* dll, const char* name) {
    HMODULE m = LoadLibraryExW(dll, nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
    auto f = m ? reinterpret_cast<F>(GetProcAddress(m, name)) : nullptr;
    if (!f) throw static_cast<int>(NO_ENCODER);
    return f;
}

#define BLOODTRAY_MF(dll, name) \
    template <class... A> HRESULT name(A... a) { \
        static const auto f = mf_function<decltype(&::name)>(dll, #name); \
        return f(a...); \
    }
BLOODTRAY_MF(L"mfplat.dll", MFShutdown)
BLOODTRAY_MF(L"mfplat.dll", MFCreateAttributes)
BLOODTRAY_MF(L"mfplat.dll", MFCreateSample)
BLOODTRAY_MF(L"mfplat.dll", MFCreateMemoryBuffer)
BLOODTRAY_MF(L"mfplat.dll", MFCreateMediaType)
BLOODTRAY_MF(L"mfplat.dll", MFCreateDXGIDeviceManager)
BLOODTRAY_MF(L"mfplat.dll", MFCreateDXGISurfaceBuffer)
BLOODTRAY_MF(L"mfplat.dll", MFTEnumEx)
BLOODTRAY_MF(L"mfplat.dll", MFTEnum2)
BLOODTRAY_MF(L"mfreadwrite.dll", MFCreateSinkWriterFromURL)
#undef BLOODTRAY_MF

inline HRESULT MFStartup(ULONG version, DWORD flags) {
    static const auto f = mf_function<decltype(&::MFStartup)>(L"mfplat.dll", "MFStartup");
    return f(version, flags);
}

}  // namespace bloodtray_record
