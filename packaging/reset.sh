#!/usr/bin/env bash
# Deletes ALL task data and settings (fresh start). A JSON backup is saved to your home folder first.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
source "$HERE/lib.sh"
for a in "$@"; do
    parse_common_flag "$a" && continue
    case "$a" in -h|--help) sed -n '2p' "$0" | sed 's/^# \?//'; echo "Options: -y/--yes  -n/--dry-run"; exit 0 ;; *) die "unknown option $a" ;; esac
done

main() {
    say "This permanently deletes every task, project, history record and setting in $STATE_DIR."
    if [ "$ASSUME_YES" = 1 ]; then
        say "(--yes given)"
    else
        local t; read -r -p "Type RESET to continue: " t
        [ "$t" = "RESET" ] || { say "Cancelled."; exit 0; }
    fi
    local was_active=0
    if systemd_user_ok && systemctl --user is-active --quiet ubuntu-hud.service; then was_active=1; fi

    local out="$HOME/ubuntu-hud-backup-$(date +%Y%m%d-%H%M%S).json"
    if [ -x "$BIN_DIR/hudctl" ] && "$BIN_DIR/hudctl" meta >/dev/null 2>&1; then
        if [ "$DRY" = 1 ]; then say "   [dry-run] export backup to $out"; else
            "$BIN_DIR/hudctl" export_backup | python3 -c 'import sys,json; print(json.dumps(json.load(sys.stdin)["result"]))' > "$out"
            say "Backup saved: $out   (restore later with the import_backup call)"
        fi
    else
        warn "daemon not reachable, so no JSON backup was made (a database snapshot may exist in $STATE_DIR/backups)"
    fi
    [ "$was_active" = 1 ] && run systemctl --user stop ubuntu-hud.service
    run rm -f "$STATE_DIR/hud.db" "$STATE_DIR/hud.db-wal" "$STATE_DIR/hud.db-shm"
    run rm -rf "$STATE_DIR/backups"
    [ "$was_active" = 1 ] && run systemctl --user start ubuntu-hud.service
    say "Reset complete."
}
main "$@"
exit 0
