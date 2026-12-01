#!/usr/bin/env bash

require_mac_arch() {
  [ "$1" = "arm64" ] || { echo "unsupported macOS arch: $1, only arm64 is shipped" >&2; return 1; }
}

mac_app_path() {
  local output="$1" arch="$2"
  require_mac_arch "$arch" || return 1
  echo "$output/mac-$arch/Relay.app"
}

mac_release_dir() {
  local kind="$1" arch="$2" desktop
  require_mac_arch "$arch" || return 1
  desktop="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../apps/desktop" && pwd)"
  echo "$desktop/release/$kind/$arch"
}
