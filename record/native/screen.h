// Monitors, see screen.cpp.
#pragma once
#include "capture.h"

namespace bloodtray_record {

// The output of a monitor and the GPU that drives it. Throws while a monitor is not there.
void findOutput(unsigned index, ComPtr<IDXGIAdapter1>& adapter, ComPtr<IDXGIOutput>& out);
// Brightness of SDR white on an HDR monitor, 0 when the monitor is not in HDR.
float hdrWhite(HMONITOR monitor);

// Linear scRGB from an HDR desktop to the SDR picture the encoder expects.
// Colours up to 80 % of SDR white stay exact, brighter ones are compressed
// instead of clipped, so highlights keep their detail.
struct ToneMap {
    ComPtr<ID3D11VertexShader> vs;
    ComPtr<ID3D11PixelShader> ps;
    ComPtr<ID3D11Buffer> scale;
    // `crop` is the part of the picture that is wanted, if it is not empty.
    ToneMap(ID3D11Device* device, float white, RECT crop);
    void draw(ID3D11Device* device, ID3D11DeviceContext* context, ID3D11Texture2D* from, ID3D11Texture2D* to, unsigned w, unsigned h);
};

}  // namespace bloodtray_record
