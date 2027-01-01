#!/usr/bin/env bash
# Installs the newest CJCRSG Presenter on Linux or Mac, or updates it.
#   curl -fsSL https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.sh | bash
#   the same with "| bash -s -- --beta" for the newest test version
set -euo pipefail

REPO="eydamson-dev/cjcrsg-presenter"
NAME="CJCRSG Presenter"
TMP=""

say() { printf '%s\n' "$*"; }
stop() {
    printf '%s\n' "$*" >&2
    exit 1
}
clean_up() { if [ -n "$TMP" ]; then rm -rf "$TMP"; fi; }

# The newest tag. Test versions count only with "beta", or when there is no normal version yet.
newest_tag() {
    local list
    list=$(curl -fsSL "https://api.github.com/repos/$REPO/releases?per_page=100") || stop "Could not reach GitHub. Check the internet and try again."
    printf '%s\n' "$list" | tr ',' '\n' | awk -F'"' -v beta="$1" '
        /"tag_name":/ { tag = $4 }
        /"prerelease":/ {
            if (any == "") any = tag
            if (normal == "" && $0 ~ /false/) normal = tag
        }
        END { print (beta == "yes" || normal == "") ? any : normal }'
}

download() { # file of the release, where to save it
    say "Downloading $1..."
    curl -fL --progress-bar -o "$2" "https://github.com/$REPO/releases/download/$TAG/$1" || stop "Could not download $1."
}

# An AppImage starts only with version 2 of FUSE, and newer systems come without it.
has_fuse() { PATH="$PATH:/sbin:/usr/sbin" ldconfig -p 2>/dev/null | grep -F "libfuse.so.2" >/dev/null; }
install_fuse() {
    if has_fuse; then return; fi
    say "The app needs the FUSE 2 library. Installing it, this can ask for your password."
    local root=""
    if [ "$(id -u)" != 0 ]; then root="sudo"; fi
    if command -v apt-get >/dev/null; then
        $root apt-get update -q || true
        # the name is different since Ubuntu 24.04
        $root apt-get install -y libfuse2t64 || $root apt-get install -y libfuse2 || true
    elif command -v dnf >/dev/null; then
        $root dnf install -y fuse-libs || true
    elif command -v pacman >/dev/null; then
        $root pacman -S --needed --noconfirm fuse2 || true
    elif command -v zypper >/dev/null; then
        $root zypper --non-interactive install libfuse2 || true
    fi
    if ! has_fuse; then stop "Could not install FUSE 2. Install it with your system's software app, then run this again."; fi
}

install_linux() {
    local arch data="${XDG_DATA_HOME:-$HOME/.local/share}" folder="$HOME/Applications"
    case "$(uname -m)" in
        x86_64 | amd64) arch="x86_64" ;;
        aarch64 | arm64) arch="arm64" ;;
        *) stop "There is no version for this computer ($(uname -m))." ;;
    esac
    install_fuse

    local app="$folder/CJCRSG-Presenter.AppImage" icons="$data/icons/hicolor/512x512/apps"
    mkdir -p "$folder" "$icons" "$data/applications"
    # next to the old one, so that the old one stays when the download stops
    TMP=$(mktemp -d "$folder/.cjcrsg-presenter.XXXXXX")
    download "CJCRSG-Presenter-$VERSION-$arch.AppImage" "$TMP/app"
    chmod +x "$TMP/app"
    (cd "$TMP" && ./app --appimage-extract "usr/share/icons/*" >/dev/null) || stop "The downloaded file does not work. Try again."
    cp "$TMP/squashfs-root/usr/share/icons/hicolor/512x512/apps/cjcrsg-presenter.png" "$icons/"
    mv -f "$TMP/app" "$app"

    cat >"$data/applications/cjcrsg-presenter.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=$NAME
Comment=Church presentation app
Exec="$app" --no-sandbox --ozone-platform=x11 %U
Icon=cjcrsg-presenter
Terminal=false
Categories=AudioVideo;
StartupWMClass=$NAME
DESKTOP
    if command -v update-desktop-database >/dev/null; then update-desktop-database -q "$data/applications" || true; fi
}

install_mac() {
    local arch="x64" folder="/Applications"
    # "uname -m" says Intel when the terminal itself runs as an Intel app
    if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then arch="arm64"; fi
    if [ ! -w "$folder" ]; then
        folder="$HOME/Applications"
        mkdir -p "$folder"
    fi
    if pgrep -x "$NAME" >/dev/null; then stop "$NAME is open. Close it, then run this again."; fi

    local app="$folder/$NAME.app"
    TMP=$(mktemp -d "$folder/.cjcrsg-presenter.XXXXXX")
    download "CJCRSG-Presenter-$VERSION-$arch.zip" "$TMP/app.zip"
    ditto -xk "$TMP/app.zip" "$TMP/new"
    codesign --verify --deep --strict "$TMP/new/$NAME.app" || stop "The downloaded app is not complete. Try again."
    if [ -e "$app" ]; then mv "$app" "$TMP/old.app"; fi
    if ! mv "$TMP/new/$NAME.app" "$app"; then
        if [ -e "$TMP/old.app" ]; then mv "$TMP/old.app" "$app"; fi
        stop "Could not put the app in $folder."
    fi
}

# all in one function, so that nothing runs when only a part of this file arrives
main() {
    local beta="no"
    case "${1:-}" in
        "") ;;
        --beta) beta="yes" ;;
        *) stop "Use no option for the normal version, or --beta for the newest test version." ;;
    esac
    command -v curl >/dev/null || stop "This needs curl. Install it, then run this again."
    trap clean_up EXIT

    TAG=$(newest_tag "$beta")
    if [ -z "$TAG" ]; then stop "There is no version to install yet."; fi
    VERSION="${TAG#v}"
    say "Installing $NAME $VERSION"

    case "$(uname -s)" in
        Linux) install_linux ;;
        Darwin) install_mac ;;
        *) stop "This is for Linux and Mac. On Windows, download the .exe file from https://github.com/$REPO/releases" ;;
    esac
    say "Done. Open $NAME from your apps. If it is open now, close it and open it again."
}

main "$@"
