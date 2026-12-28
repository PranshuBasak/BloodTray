// What Windows does for the area "link": what joins the PC and a phone.
#include <windows.h>
#include <cstdint>

extern "C" uint32_t traylit_link_ready() {
    return 1;
}
