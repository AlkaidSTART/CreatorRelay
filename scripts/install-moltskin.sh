#!/bin/sh
set -eu
if [ "$(uname -sm)" != "Darwin arm64" ]; then
  echo "请下载对应平台的独立内核并设置 CREATORRELAY_MOLTSKIN_PATH" >&2
  exit 1
fi
dir="$HOME/Library/Application Support/CreatorRelay/moltskin"
mkdir -p "$dir"
if [ -x "$dir/Moltskin Browser.app/Contents/MacOS/Chromium" ]; then
  echo "已安装 Moltskin，保留当前版本"
  exit 0
fi
tmp=$(mktemp -d "$dir/install.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
curl -fsSL --retry 2 https://github.com/yushui2022/Moltskin-Browser/releases/download/chromium-kernels/moltskin-kernel-159.0.8154.113-macos-arm64-v120.tar.gz -o kernel.tar.gz
echo 'c32a324c186e2a45b2d44003f85758a59a424e1dad3a0f2258c2a342a2fde420  kernel.tar.gz' | shasum -a 256 -c -
tar xzf kernel.tar.gz
test -x "Moltskin Browser.app/Contents/MacOS/Chromium"
test ! -e "$dir/Moltskin Browser.app"
mv "Moltskin Browser.app" "$dir/"
