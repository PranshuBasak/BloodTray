// Windows' own reading of text in pictures. It works on this PC and sends nothing anywhere.
#include "desk.h"

#include <roapi.h>
#include <winrt/base.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Globalization.h>
#include <winrt/Windows.Graphics.Imaging.h>
#include <winrt/Windows.Media.Ocr.h>
#include <winrt/Windows.Storage.Streams.h>

#include <vector>

using namespace bloodtray_desk;
using winrt::Windows::Globalization::Language;
using winrt::Windows::Graphics::Imaging::BitmapPixelFormat;
using winrt::Windows::Graphics::Imaging::SoftwareBitmap;
using winrt::Windows::Media::Ocr::OcrEngine;
using winrt::Windows::Storage::Streams::DataWriter;

namespace {

// Windows' own things are only there while a thread has them open.
struct Runtime {
    bool ours = false;
    Runtime() {
        // It fails if the thread is used in the other way already, which does as well.
        ours = SUCCEEDED(RoInitialize(RO_INIT_MULTITHREADED));
    }
    ~Runtime() {
        if (ours) RoUninitialize();
    }
};

// The engine for `language`, or else for the languages of the user.
OcrEngine engine_for(const std::wstring& language) {
    OcrEngine engine{nullptr};
    if (!language.empty() && Language::IsWellFormed(language)) engine = OcrEngine::TryCreateFromLanguage(Language(language));
    if (!engine) engine = OcrEngine::TryCreateFromUserProfileLanguages();
    return engine;
}

std::string read_text(const uint8_t* rgba, uint32_t w, uint32_t h, const std::wstring& language) {
    OcrEngine engine = engine_for(language);
    if (!engine) return "1";
    if (w > OcrEngine::MaxImageDimension() || h > OcrEngine::MaxImageDimension()) return "2";
    size_t size = static_cast<size_t>(w) * h * 4;
    std::vector<uint8_t> dots(size);
    for (size_t i = 0; i < size; i += 4) dots[i] = rgba[i + 2], dots[i + 1] = rgba[i + 1], dots[i + 2] = rgba[i], dots[i + 3] = 255;
    DataWriter writer;
    writer.WriteBytes(dots);
    auto bitmap = SoftwareBitmap::CreateCopyFromBuffer(writer.DetachBuffer(), BitmapPixelFormat::Bgra8, static_cast<int32_t>(w), static_cast<int32_t>(h));
    auto result = engine.RecognizeAsync(bitmap).get();
    std::string text = "0";
    bool first = true;
    for (const auto& line : result.Lines()) {
        if (!first) text += '\n';
        first = false;
        text += winrt::to_string(line.Text());
    }
    return text;
}

}  // namespace

// Reads the text of a picture, in `language` if Windows has it. The answer begins with 0 and has the text, line
// by line, or is 1 if Windows has no language to read, 2 if the picture is too large, or 3 if it failed.
// Returns how long it is.
extern "C" size_t bloodtray_desk_read(const uint8_t* rgba, size_t len, uint32_t w, uint32_t h, const uint8_t* language, size_t language_len, uint8_t* out, size_t room) {
    std::string answer = "3";
    try {
        if (w > 0 && h > 0 && w <= 32767 && h <= 32767 && len >= static_cast<size_t>(w) * h * 4) {
            Runtime runtime;
            answer = read_text(rgba, w, h, wide(language, language_len));
        }
    } catch (...) {
    }
    return give(answer, out, room);
}

// The longest side of a picture that can be read.
extern "C" uint32_t bloodtray_desk_read_most() {
    try {
        Runtime runtime;
        return OcrEngine::MaxImageDimension();
    } catch (...) {
        return 2600;
    }
}
