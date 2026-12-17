# Desktop builds

Use a fresh checkout, Node.js 24, npm and Python 3.10 or later. Run `npm ci --ignore-scripts` and `npm test` at the repository root. The desktop applications both serve the same frontend on the loopback interface. The packaging tools below run on Linux. Generated binaries and compiler caches stay outside Git.

## Windows 11 x64

The build uses Debian 13 packages `gcc-mingw-w64-x86-64-posix`, `binutils-mingw-w64-x86-64`, `mingw-w64-x86-64-dev`, `imagemagick`, `wixl`, `msitools` and `curl`.

```sh
bash win-build/build.sh
```

The build verifies a pinned Windows Node.js runtime and its license, compiles the tray launcher and generates a per-user MSI. The file is `win-build/Statly-Windows-11.msi`. Use a clean workspace for a new build. The staging directory must be absent before running the script.

## macOS universal launcher

Install ImageMagick 6 with the `convert` command and a compatible LLVM 19 runtime. Provide the following tools relative to `mac-build/` as files or symlinks.

| Tool | Location |
| --- | --- |
| Zig 0.14.1 with the adjacent lib directory | `tools/ziglang/zig` |
| LLVM 19 Mach-O linker | `tools/usr/lib/llvm-19/bin/ld64.lld` |
| apple-codesign 0.29.0 | `tools/rcodesign` |

```sh
cd mac-build
python3 build.py
python3 verify.py Statly.app
python3 launch-test.py
python3 package.py
```

The build generates Objective-C framework stubs, compiles both CPU architectures, signs the bundle ad hoc and builds `Statly-macOS.zip`. The archive contains the launcher and its project folder with the npm packages. Node.js is installed separately on the Mac. The verification script checks the universal binary, signed resources and code hashes. The launcher test exercises startup, reopening and shutdown with a simulated browser.

## Publishing

Check the archive and extracted MSI contents before publishing. Use release assets for the installer and Mac ZIP, and publish SHA-256 checksums. The standalone app has no shared service credentials. Never include a populated data directory in an archive.

## Chrome extension

The public app and the extension use localhost port 3210. From the repository root, run `git archive --format=zip --output=Statly-Podcasts.zip HEAD Statly-Podcasts` to package the committed extension folder. Distribute this ZIP separately alongside the two desktop downloads. The user selects their own Spotify show in Business Review.
