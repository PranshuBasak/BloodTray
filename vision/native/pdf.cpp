// PDF pages as pictures and as text, with what Windows has for it.
//
// Every call works on a thread of its own in a multithreaded apartment: the thread of the caller may
// be in another, where waiting for Windows' answers is not allowed.

#include "text.h"

// Without it the program holds the paths of the computer that built it.
#define WINRT_NO_SOURCE_LOCATION
#include <winrt/Windows.Data.Pdf.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Graphics.Imaging.h>
#include <winrt/Windows.Media.Ocr.h>
#include <winrt/Windows.Storage.h>
#include <winrt/Windows.Storage.Streams.h>

#include <algorithm>
#include <stdint.h>
#include <string>
#include <string.h>
#include <thread>
#include <vector>

using winrt::Windows::Data::Pdf::PdfDocument;
using winrt::Windows::Data::Pdf::PdfPageRenderOptions;
using winrt::Windows::Graphics::Imaging::BitmapDecoder;
using winrt::Windows::Media::Ocr::OcrEngine;
using winrt::Windows::Storage::StorageFile;
using winrt::Windows::Storage::Streams::DataReader;
using winrt::Windows::Storage::Streams::InMemoryRandomAccessStream;

namespace {

// The longest edge of a page's picture.
constexpr double kEdge = 2400.0;

struct Document {
    PdfDocument pdf{nullptr};
    // The text of the page read last.
    std::string text;
};

// What the calls return.
enum : uint32_t { kDone = 0, kFailed = 1, kNoLanguage = 2 };

template <typename Work>
uint32_t apart(Work work) {
    uint32_t result = kFailed;
    try {
        std::thread([&] {
            try {
                winrt::init_apartment(winrt::apartment_type::multi_threaded);
                result = work();
            } catch (...) {
                result = kFailed;
            }
        }).join();
    } catch (...) {
    }
    return result;
}

InMemoryRandomAccessStream draw(const PdfDocument& pdf, uint32_t index) {
    auto page = pdf.GetPage(index);
    auto size = page.Size();
    // Windows takes the size for logical points and multiplies it with the scale of the screen.
    double edge = kEdge * 96.0 / std::max(96u, GetDpiForSystem());
    double scale = edge / std::max(1.0, static_cast<double>(std::max(size.Width, size.Height)));
    PdfPageRenderOptions options;
    options.DestinationWidth(static_cast<uint32_t>(std::max(1.0, size.Width * scale + 0.5)));
    options.DestinationHeight(static_cast<uint32_t>(std::max(1.0, size.Height * scale + 0.5)));
    InMemoryRandomAccessStream stream;
    page.RenderToStreamAsync(stream, options).get();
    return stream;
}

bool save(const InMemoryRandomAccessStream& stream, const std::wstring& path) {
    std::vector<uint8_t> bytes(static_cast<size_t>(stream.Size()));
    DataReader reader(stream.GetInputStreamAt(0));
    reader.LoadAsync(static_cast<uint32_t>(bytes.size())).get();
    reader.ReadBytes(bytes);
    HANDLE file = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) return false;
    DWORD written = 0;
    bool whole = WriteFile(file, bytes.data(), static_cast<DWORD>(bytes.size()), &written, nullptr) && written == bytes.size();
    CloseHandle(file);
    return whole;
}

}  // namespace

// Opens the PDF at `path`. 0 if it cannot be opened: it is damaged, or it has a password.
extern "C" uint64_t bloodtray_vision_pdf_open(const uint8_t* path, size_t len) {
    Document* document = nullptr;
    apart([&] {
        auto file = StorageFile::GetFileFromPathAsync(bloodtray_vision::wide(path, len)).get();
        auto pdf = PdfDocument::LoadFromFileAsync(file).get();
        document = new Document{pdf, {}};
        return kDone;
    });
    return reinterpret_cast<uint64_t>(document);
}

extern "C" uint32_t bloodtray_vision_pdf_pages(uint64_t handle) {
    uint32_t count = 0;
    apart([&] {
        count = reinterpret_cast<Document*>(handle)->pdf.PageCount();
        return kDone;
    });
    return count;
}

// Writes the page `index`, from 0, as a PNG to the new file `path`.
extern "C" uint32_t bloodtray_vision_pdf_draw(uint64_t handle, uint32_t index, const uint8_t* path, size_t len) {
    return apart([&] {
        return save(draw(reinterpret_cast<Document*>(handle)->pdf, index), bloodtray_vision::wide(path, len)) ? kDone : kFailed;
    });
}

// Reads the text of the page `index`, which bloodtray_vision_pdf_text then gives.
extern "C" uint32_t bloodtray_vision_pdf_read(uint64_t handle, uint32_t index) {
    return apart([&]() -> uint32_t {
        auto* document = reinterpret_cast<Document*>(handle);
        auto engine = OcrEngine::TryCreateFromUserProfileLanguages();
        if (!engine) return kNoLanguage;
        auto bitmap = BitmapDecoder::CreateAsync(draw(document->pdf, index)).get().GetSoftwareBitmapAsync().get();
        std::string text;
        for (const auto& line : engine.RecognizeAsync(bitmap).get().Lines()) {
            if (!text.empty()) text += '\n';
            text += winrt::to_string(line.Text());
        }
        document->text = std::move(text);
        return kDone;
    });
}

// Copies the text read last to `out` and returns its length. With too little room it copies nothing.
extern "C" uint64_t bloodtray_vision_pdf_text(uint64_t handle, uint8_t* out, size_t room) {
    const std::string& text = reinterpret_cast<Document*>(handle)->text;
    if (text.size() <= room && !text.empty()) memcpy(out, text.data(), text.size());
    return text.size();
}

extern "C" void bloodtray_vision_pdf_close(uint64_t handle) {
    apart([&] {
        delete reinterpret_cast<Document*>(handle);
        return kDone;
    });
}
