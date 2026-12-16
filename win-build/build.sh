#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [ -e payload ]; then
  echo 'Use a fresh build directory or move payload out of the way.' >&2
  exit 1
fi
mkdir -p cache payload
if [ ! -f cache/node.exe ]; then
  curl -fsSL https://nodejs.org/dist/v24.24.0/win-x64/node.exe -o cache/node.exe
fi
if [ ! -f cache/LICENSE-Node.txt ]; then
  curl -fsSL https://raw.githubusercontent.com/nodejs/node/v24.24.0/LICENSE -o cache/LICENSE-Node.txt
fi
echo '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e  cache/node.exe' | sha256sum -c -
echo '0d3371e921ea91519c5fb046f169eb2fb3ac3a9cee53d06a7e87604425dc491b  cache/LICENSE-Node.txt' | sha256sum -c -
bash compile.sh
python3 stage.py
python3 make_msi.py
wixl -a x64 -o Statly-Windows-11.msi Statly.wxs
msiinfo suminfo Statly-Windows-11.msi
