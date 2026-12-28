// What Windows does for the area "desk": the display, the clicker, the cover, the screenshot and what reads the screen.
#include <windows.h>
#include <cstdint>

extern "C" uint32_t traylit_desk_ready() {
    return 1;
}
