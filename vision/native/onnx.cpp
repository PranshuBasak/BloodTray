// Runs ONNX models with ONNX Runtime, which comes with Windows as System32\onnxruntime.dll. A newer
// one beside BloodTray's other programs goes before it.

#include "text.h"

#include "onnxruntime_c_api.h"

#include <mutex>
#include <stdint.h>
#include <string.h>
#include <vector>

namespace {

// The oldest version of the interface that has what is used here, so that older Windows do too.
constexpr uint32_t kApi = 14;
constexpr int kThreads = 4;

struct Runtime {
    const OrtApi* api = nullptr;
    OrtEnv* env = nullptr;
};

std::mutex g_lock;
Runtime g_runtime;

// Whether a call went well. Its status, if it has one, is let go.
bool ok(const OrtApi* api, OrtStatus* status) {
    if (!status) return true;
    api->ReleaseStatus(status);
    return false;
}

HMODULE load(const std::wstring& folder) {
    if (!folder.empty()) {
        std::wstring path = folder + L"\\onnxruntime.dll";
        if (HMODULE own = LoadLibraryExW(path.c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH)) return own;
    }
    return LoadLibraryExW(L"onnxruntime.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
}

struct Model {
    OrtSession* session = nullptr;
    OrtMemoryInfo* memory = nullptr;
    char* input = nullptr;
    char* output = nullptr;
    OrtAllocator* allocator = nullptr;

    ~Model() {
        const OrtApi* api = g_runtime.api;
        if (input) ok(api, api->AllocatorFree(allocator, input));
        if (output) ok(api, api->AllocatorFree(allocator, output));
        if (memory) api->ReleaseMemoryInfo(memory);
        if (session) api->ReleaseSession(session);
    }
};

}  // namespace

// Loads ONNX Runtime from `folder` or from Windows, once. 0 if there is none that will do.
extern "C" uint32_t bloodtray_vision_runtime(const uint8_t* folder, size_t len) {
    std::lock_guard<std::mutex> hold(g_lock);
    if (g_runtime.env) return 1;
    HMODULE dll = load(bloodtray_vision::wide(folder, len));
    if (!dll) return 0;
    auto base = reinterpret_cast<const OrtApiBase*(ORT_API_CALL*)()>(reinterpret_cast<void*>(GetProcAddress(dll, "OrtGetApiBase")));
    const OrtApi* api = base ? base()->GetApi(kApi) : nullptr;
    OrtEnv* env = nullptr;
    if (!api || !ok(api, api->CreateEnv(ORT_LOGGING_LEVEL_FATAL, "bloodtray", &env))) {
        FreeLibrary(dll);
        return 0;
    }
    g_runtime.api = api;
    g_runtime.env = env;
    return 1;
}

// Opens the model at `path`, after bloodtray_vision_runtime. 0 if it cannot be opened.
extern "C" uint64_t bloodtray_vision_model_open(const uint8_t* path, size_t len) {
    const OrtApi* api = g_runtime.api;
    if (!api) return 0;
    Model* model = new Model;
    OrtSessionOptions* options = nullptr;
    bool open = ok(api, api->CreateSessionOptions(&options)) &&
                ok(api, api->SetIntraOpNumThreads(options, kThreads)) &&
                ok(api, api->CreateSession(g_runtime.env, bloodtray_vision::wide(path, len).c_str(), options, &model->session)) &&
                ok(api, api->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &model->memory)) &&
                ok(api, api->GetAllocatorWithDefaultOptions(&model->allocator)) &&
                ok(api, api->SessionGetInputName(model->session, 0, model->allocator, &model->input)) &&
                ok(api, api->SessionGetOutputName(model->session, 0, model->allocator, &model->output));
    if (options) api->ReleaseSessionOptions(options);
    if (open) return reinterpret_cast<uint64_t>(model);
    delete model;
    return 0;
}

// Runs the model on `input`, a tensor of `shape`, and copies its first result to `out`. 0 if that
// fails or the result has not exactly `room` numbers.
extern "C" uint32_t bloodtray_vision_model_run(uint64_t handle, const uint64_t* shape, size_t dims, const float* input, size_t count, float* out, size_t room) {
    const OrtApi* api = g_runtime.api;
    Model* model = reinterpret_cast<Model*>(handle);
    std::vector<int64_t> sides(shape, shape + dims);
    OrtValue* given = nullptr;
    OrtValue* made = nullptr;
    OrtTensorTypeAndShapeInfo* info = nullptr;
    size_t size = 0;
    ONNXTensorElementDataType type = ONNX_TENSOR_ELEMENT_DATA_TYPE_UNDEFINED;
    float* values = nullptr;
    bool done = ok(api, api->CreateTensorWithDataAsOrtValue(model->memory, const_cast<float*>(input), count * sizeof(float), sides.data(), dims, ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &given)) &&
                ok(api, api->Run(model->session, nullptr, &model->input, &given, 1, &model->output, 1, &made)) &&
                ok(api, api->GetTensorTypeAndShape(made, &info)) &&
                ok(api, api->GetTensorShapeElementCount(info, &size)) &&
                ok(api, api->GetTensorElementType(info, &type)) &&
                ok(api, api->GetTensorMutableData(made, reinterpret_cast<void**>(&values))) &&
                type == ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT && size == room;
    if (done && room > 0) memcpy(out, values, room * sizeof(float));
    if (info) api->ReleaseTensorTypeAndShapeInfo(info);
    if (made) api->ReleaseValue(made);
    if (given) api->ReleaseValue(given);
    return done ? 1 : 0;
}

extern "C" void bloodtray_vision_model_close(uint64_t handle) {
    delete reinterpret_cast<Model*>(handle);
}
