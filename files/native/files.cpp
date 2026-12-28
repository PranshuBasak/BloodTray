// What Windows does for the area "files": the disk map, the uninstaller, duplicates, restoring and the sorter.
#include <windows.h>
#include <cstdint>

extern "C" uint32_t traylit_files_ready() {
    return 1;
}
