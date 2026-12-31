// What Windows does for the area "record": recording and clipping.
#include <windows.h>
#include <cstdint>

extern "C" uint32_t bloodtray_record_ready() {
    return 1;
}
