set -eu
convert ../mac-build/logo256.png -define icon:auto-resize=256,128,64,48,32,24,16 Statly.ico
x86_64-w64-mingw32-windres --preprocessor=x86_64-w64-mingw32-gcc-posix --preprocessor-arg=-E --preprocessor-arg=-xc --preprocessor-arg=-DRC_INVOKED -i src/Statly.rc -o resources.o
x86_64-w64-mingw32-gcc-posix -Wall -Wextra -Werror -municode -mwindows -O2 -s -DUNICODE -D_UNICODE -fstack-protector-strong -static -Wl,--high-entropy-va,--nxcompat,--dynamicbase src/Statly.c resources.o -lshell32 -luser32 -o payload/Statly.exe
x86_64-w64-mingw32-objdump -p payload/Statly.exe | grep 'DLL Name'
