// Monitors: which graphics card drives one, and HDR pictures for an SDR video. From QUANT, see capture.h.
#include "screen.h"

#include <d3dcompiler.h>

#include <algorithm>
#include <cwchar>
#include <vector>

namespace bloodtray_record {

// The output of a monitor and the GPU that drives it, which may not be the default GPU.
void findOutput(unsigned index, ComPtr<IDXGIAdapter1>& adapter, ComPtr<IDXGIOutput>& out) {
    std::vector<HMONITOR> monitors;
    EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR m, HDC, RECT*, LPARAM list) -> BOOL {
        reinterpret_cast<std::vector<HMONITOR>*>(list)->push_back(m);
        return TRUE;
    }, reinterpret_cast<LPARAM>(&monitors));
    // A new factory also knows about changes since the last capture.
    ComPtr<IDXGIFactory1> factory; check(CreateDXGIFactory1(IID_PPV_ARGS(&factory)));
    if (index < monitors.size())
        for (UINT a = 0; SUCCEEDED(factory->EnumAdapters1(a, adapter.ReleaseAndGetAddressOf())); a++)
            for (UINT o = 0; SUCCEEDED(adapter->EnumOutputs(o, out.ReleaseAndGetAddressOf())); o++) {
                DXGI_OUTPUT_DESC d{};
                if (SUCCEEDED(out->GetDesc(&d)) && d.Monitor == monitors[index]) return;
            }
    // Not there during a display change. The capture tries again.
    throw static_cast<int>(DXGI_ERROR_NOT_FOUND);
}
// Brightness of SDR white on an HDR monitor in scRGB units (1 = 80 nits). 0 when the monitor is not in HDR.
float hdrWhite(HMONITOR monitor) {
    // An older factory keeps reporting the state from before HDR was switched.
    ComPtr<IDXGIFactory1> factory;
    if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) return 0;
    bool hdr = false;
    ComPtr<IDXGIAdapter1> adapter;
    for (UINT a = 0; !hdr && SUCCEEDED(factory->EnumAdapters1(a, adapter.ReleaseAndGetAddressOf())); a++) {
        ComPtr<IDXGIOutput> out;
        for (UINT o = 0; SUCCEEDED(adapter->EnumOutputs(o, out.ReleaseAndGetAddressOf())); o++) {
            ComPtr<IDXGIOutput6> out6; DXGI_OUTPUT_DESC1 d{};
            if (SUCCEEDED(out.As(&out6)) && SUCCEEDED(out6->GetDesc1(&d)) && d.Monitor == monitor)
                hdr = d.ColorSpace == DXGI_COLOR_SPACE_RGB_FULL_G2084_NONE_P2020;
        }
    }
    if (!hdr) return 0;
    MONITORINFOEXW info{}; info.cbSize = sizeof(info);
    UINT32 np = 0, nm = 0;
    if (GetMonitorInfoW(monitor, &info) && !GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &np, &nm)) {
        std::vector<DISPLAYCONFIG_PATH_INFO> paths(np); std::vector<DISPLAYCONFIG_MODE_INFO> modes(nm);
        if (!QueryDisplayConfig(QDC_ONLY_ACTIVE_PATHS, &np, paths.data(), &nm, modes.data(), nullptr)) for (UINT32 i = 0; i < np; i++) {
            DISPLAYCONFIG_SOURCE_DEVICE_NAME name{};
            name.header = {DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME, sizeof(name), paths[i].sourceInfo.adapterId, paths[i].sourceInfo.id};
            if (DisplayConfigGetDeviceInfo(&name.header) || wcscmp(name.viewGdiDeviceName, info.szDevice)) continue;
            DISPLAYCONFIG_SDR_WHITE_LEVEL level{};
            level.header = {DISPLAYCONFIG_DEVICE_INFO_GET_SDR_WHITE_LEVEL, sizeof(level), paths[i].targetInfo.adapterId, paths[i].targetInfo.id};
            if (!DisplayConfigGetDeviceInfo(&level.header) && level.SDRWhiteLevel) return level.SDRWhiteLevel / 1000.f;
        }
    }
    return 2.5f; // 200 nits, close to the Windows default
}

ToneMap::ToneMap(ID3D11Device* device, float white, RECT crop) {
    static const char code[] = R"(
Texture2D<float4> screen : register(t0);
cbuffer Settings : register(b0) { float scale; float2 at; };
float4 vs(uint i : SV_VertexID) : SV_Position { return float4(i == 1 ? 3 : -1, i == 2 ? -3 : 1, 0, 1); }
float4 ps(float4 p : SV_Position) : SV_Target {
    float3 c = max(screen.Load(int3(p.xy + at, 0)).rgb * scale, 0);
    float m = max(c.r, max(c.g, c.b));
    if (m > 0.8) { float x = (m - 0.8) / 0.2; c *= (0.8 + 0.2 * x / (1 + x)) / m; }
    return float4(c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1 / 2.4) - 0.055, 1);
})";
    HMODULE dll = LoadLibraryExW(L"d3dcompiler_47.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
    auto compile = dll ? reinterpret_cast<pD3DCompile>(GetProcAddress(dll, "D3DCompile")) : nullptr;
    if (!compile) throw static_cast<int>(NO_TONE);
    ComPtr<ID3DBlob> v, p;
    check(compile(code, sizeof(code) - 1, nullptr, nullptr, nullptr, "vs", "vs_4_0", 0, 0, &v, nullptr));
    check(compile(code, sizeof(code) - 1, nullptr, nullptr, nullptr, "ps", "ps_4_0", 0, 0, &p, nullptr));
    check(device->CreateVertexShader(v->GetBufferPointer(), v->GetBufferSize(), nullptr, &vs));
    check(device->CreatePixelShader(p->GetBufferPointer(), p->GetBufferSize(), nullptr, &ps));
    const float data[4] = {1 / white, float(std::max<LONG>(crop.left, 0)), float(std::max<LONG>(crop.top, 0))};
    D3D11_BUFFER_DESC b{sizeof(data), D3D11_USAGE_IMMUTABLE, D3D11_BIND_CONSTANT_BUFFER};
    D3D11_SUBRESOURCE_DATA init{data};
    check(device->CreateBuffer(&b, &init, &scale));
}

void ToneMap::draw(ID3D11Device* device, ID3D11DeviceContext* context, ID3D11Texture2D* from, ID3D11Texture2D* to, unsigned w, unsigned h) {
    ComPtr<ID3D11ShaderResourceView> in; check(device->CreateShaderResourceView(from, nullptr, &in));
    ComPtr<ID3D11RenderTargetView> out; check(device->CreateRenderTargetView(to, nullptr, &out));
    const D3D11_VIEWPORT view{0, 0, float(w), float(h), 0, 1};
    context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    context->VSSetShader(vs.Get(), nullptr, 0); context->PSSetShader(ps.Get(), nullptr, 0);
    context->PSSetConstantBuffers(0, 1, scale.GetAddressOf());
    context->RSSetViewports(1, &view);
    context->PSSetShaderResources(0, 1, in.GetAddressOf());
    context->OMSetRenderTargets(1, out.GetAddressOf(), nullptr);
    context->Draw(3, 0);
    ID3D11ShaderResourceView* none = nullptr;
    context->PSSetShaderResources(0, 1, &none);
    context->OMSetRenderTargets(0, nullptr, nullptr);
}

}  // namespace bloodtray_record
