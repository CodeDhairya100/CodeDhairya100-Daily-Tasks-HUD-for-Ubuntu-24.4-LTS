#!/usr/bin/env bash
# Removes the app, service and extension. Your TASK DATA is kept unless you pass --purge-data.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$HERE/lib.sh"
PURGE=0
for a in "$@"; do
    parse_common_flag "$a" && continue
    case "$a" in
        --purge-data) PURGE=1 ;;
        -h|--help) sed -n '2p' "$0" | sed 's/^# \?//'; echo "Options: -y/--yes  -n/--dry-run  --purge-data"; exit 0 ;;
        *) die "unknown option $a" ;;
    esac
done

main() {
    say "This will remove: the background service, the GNOME extension, $APP_DIR,"
    say "and the commands in $BIN_DIR (ubuntu-hud, hudctl)."
    [ "$PURGE" = 1 ] && say "AND ALL YOUR DATA in $STATE_DIR (tasks, history, backups)." \
                     || say "Your data in $STATE_DIR/hud.db and backups/ is KEPT."
    confirm "Proceed?" || { say "Cancelled."; exit 0; }
    if [ "$PURGE" = 1 ]; then
        confirm "Really delete ALL task data? This cannot be undone." || { say "Cancelled."; exit 0; }
    fi

    if systemd_user_ok && [ -f "$UNIT_FILE" ]; then
        run systemctl --user disable --now ubuntu-hud.service || true
        run rm -f "$UNIT_FILE"
        run systemctl --user daemon-reload || true
    fi
    ext_list_edit remove || warn "could not edit enabled-extensions (run: gnome-extensions disable $UUID)"
    run rm -rf "$EXT_DIR"
    run rm -f "$BIN_DIR/ubuntu-hud" "$BIN_DIR/hudctl"
    if [ "$PURGE" = 1 ]; then
        run rm -rf "$STATE_DIR"
    else
        run rm -rf "$APP_DIR"
    fi
    say "Removed. Log out/in to unload the extension from the running session."
}
main "$@"
exit 0
