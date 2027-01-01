#!/usr/bin/env bash
# Installs the newest CJCRSG Presenter on Linux, or updates it.
#   curl -fsSL https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.sh | bash
#   the same with "| bash -s -- --beta" for the newest test version, or "| bash -s -- --version 1.7.0" for that one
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

# The tag of the version that was asked for, or else the newest. Test versions count only with "beta", or when there is no normal
# version yet.
find_tag() { # yes for test versions, the version or nothing
    local list
    list=$(curl -fsSL "https://api.github.com/repos/$REPO/releases?per_page=100") || stop "Could not reach GitHub. Check the internet and try again."
    printf '%s\n' "$list" | tr ',' '\n' | awk -F'"' -v beta="$1" -v asked="$2" '
        /"tag_name":/ { tag = $4; if (tag == "v" asked) found = tag }
        /"prerelease":/ {
            if (any == "") any = tag
            if (normal == "" && $0 ~ /false/) normal = tag
        }
        END { if (asked != "") print found; else print (beta == "yes" || normal == "") ? any : normal }'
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
    # Other programs can leave a list of these icons in the folder (icon-theme.cache). A desktop trusts a list that is newer
    # than the folder, so it would not see the new icon. Touching the folder makes a list from before count as old.
    touch "$data/icons/hicolor"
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

# all in one function, so that nothing runs when only a part of this file arrives
main() {
    local beta="no" asked=""
    case "${1:-}" in
        "") ;;
        --beta) beta="yes" ;;
        --version)
            asked="${2:-}"
            asked="${asked#v}"
            if [ -z "$asked" ]; then stop "Say which version, for example: --version 1.7.0"; fi
            ;;
        *) stop "Use no option for the newest normal version, --beta for the newest test version, or --version 1.7.0 for that one." ;;
    esac
    command -v curl >/dev/null || stop "This needs curl. Install it, then run this again."
    trap clean_up EXIT

    TAG=$(find_tag "$beta" "$asked")
    if [ -z "$TAG" ] && [ -n "$asked" ]; then stop "There is no version $asked. See https://github.com/$REPO/releases"; fi
    if [ -z "$TAG" ]; then stop "There is no version to install yet."; fi
    VERSION="${TAG#v}"
    say "Installing $NAME $VERSION"

    case "$(uname -s)" in
        Linux) install_linux ;;
        Darwin) stop "There is no version for Mac yet." ;;
        *) stop "This is for Linux. How to install on Windows: https://github.com/$REPO#install" ;;
    esac
    say "Done. Open $NAME from your apps. If it is open now, close it and open it again."
}

main "$@"
