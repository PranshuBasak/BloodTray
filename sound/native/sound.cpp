// What Windows does for the area "sound": the mixer, the microphone and the voice.
#include <windows.h>
#include <cstdint>

extern "C" uint32_t traylit_sound_ready() {
    return 1;
}
