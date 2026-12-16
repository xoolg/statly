#!/bin/bash
set -eu
export ZIG_GLOBAL_CACHE_DIR=$PWD/cache ZIG_LOCAL_CACHE_DIR=$PWD/local
for arch in arm64 x86_64; do
  target=${arch/arm64/aarch64}
  tools/ziglang/zig cc -target "$target-macos.12.0" -fno-objc-arc -fno-stack-protector -O2 -Wall -Werror -c Statly.m -o $arch.o
done
