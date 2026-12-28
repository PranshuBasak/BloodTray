// What Windows does for the area "online": the downloads, the speed test and the limiter.
#include <windows.h>
#include <cstdint>

extern "C" uint32_t traylit_online_ready() {
    return 1;
}
