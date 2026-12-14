#!/usr/bin/env bash
# Ubuntu HUD installer. Everything goes under your home directory; nothing needs sudo.
# Each group of changes is explained and needs your approval (or pass --yes).
# Safe to re-run: that is also how you UPDATE (re-run from the new version's folder).
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ROOT=$(dirname "$HERE")
# shellcheck source=lib.sh
source "$HERE/lib.sh"

DO_SYSTEMD=1; DO_EXT=1; DO_ENABLE=1
usage() { sed -n '2,5p' "$0" | sed 's/^# \?//'; cat <<'U'

Options:  -y, --yes        don't ask, accept every step
          -n, --dry-run    show what would happen, change nothing
          --no-systemd     don't install/start the background service
          --no-extension   don't install the GNOME Shell extension
          --no-enable      install the extension but don't enable it
U
}
for a in "$@"; do
    parse_common_flag "$a" && continue
    case "$a" in
        --no-systemd) DO_SYSTEMD=0 ;;
        --no-extension) DO_EXT=0 ;;
        --no-enable) DO_ENABLE=0 ;;
        -h|--help) usage; exit 0 ;;
        *) die "unknown option $a (see --help)" ;;
    esac
done

say "== Preflight =="
have python3 || die "python3 not found"
python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))' || die "Python 3.10+ required"
python3 -c 'import gi; gi.require_version("Gio", "2.0")' 2>/dev/null || die "PyGObject missing: sudo apt install python3-gi"
[ -f "$ROOT/hudd/main.py" ] || die "run this from inside the ubuntu-hud folder (hudd/ not found)"
say "  python3 $(python3 -V | cut -d' ' -f2), PyGObject OK, session: ${XDG_SESSION_TYPE:-unknown}"
if [ "$DO_EXT" = 1 ]; then
    have glib-compile-schemas || die "glib-compile-schemas missing: sudo apt install libglib2.0-bin"
    have gnome-shell && say "  $(gnome-shell --version 2>/dev/null)" || warn "gnome-shell not found; extension step will be skipped"
    have gnome-shell || DO_EXT=0
fi
[ "$DO_SYSTEMD" = 1 ] && ! systemd_user_ok && { warn "no systemd user session; skipping the service step"; DO_SYSTEMD=0; }

cat <<PLAN

== What this will do ==
 1. Copy the daemon to            $APP_DIR
    and create commands          $BIN_DIR/ubuntu-hud  and  $BIN_DIR/hudctl
    (your task data goes in $STATE_DIR/hud.db — never touched by updates)
PLAN
[ "$DO_SYSTEMD" = 1 ] && say " 2. Add a systemd USER service   $UNIT_FILE
    and enable it so the daemon starts at every login (restarts itself if it crashes)"
[ "$DO_EXT" = 1 ] && say " 3. Copy the GNOME Shell extension to $EXT_DIR"
[ "$DO_EXT" = 1 ] && [ "$DO_ENABLE" = 1 ] && say " 4. Add '$UUID' to GNOME's enabled-extensions list
    (your other extensions stay as they are; uninstall.sh reverses this)"
say ""
confirm "Proceed?" || { say "Cancelled. Nothing was changed."; exit 0; }

# ---- 1. daemon files ------------------------------------------------------
say "== Installing daemon =="
run mkdir -p "$APP_DIR/hudd" "$APP_DIR/packaging" "$BIN_DIR"
for f in "$ROOT"/hudd/*.py; do run install -m 644 "$f" "$APP_DIR/hudd/"; done
for f in lib.sh install.sh uninstall.sh reset.sh; do run install -m 755 "$HERE/$f" "$APP_DIR/packaging/"; done
run install -m 755 "$ROOT/hudctl" "$BIN_DIR/hudctl"
if [ "$DRY" = 1 ]; then
    say "   [dry-run] write launcher $BIN_DIR/ubuntu-hud"
else
    printf '#!/bin/sh\nexport PYTHONPATH="%s${PYTHONPATH:+:$PYTHONPATH}"\nexec python3 -m hudd.main "$@"\n' "$APP_DIR" > "$BIN_DIR/ubuntu-hud"
    chmod 755 "$BIN_DIR/ubuntu-hud"
fi

# ---- 2. systemd user service -----------------------------------------------
if [ "$DO_SYSTEMD" = 1 ]; then
    say "== Installing background service =="
    if [ "$DRY" = 1 ]; then
        say "   [dry-run] write $UNIT_FILE; systemctl --user daemon-reload; systemctl --user enable --now ubuntu-hud.service"
    else
        mkdir -p "$(dirname "$UNIT_FILE")"
        cat > "$UNIT_FILE" <<UNIT
[Unit]
Description=Ubuntu HUD daemon (task storage, rollover, D-Bus API)
After=graphical-session.target
PartOf=graphical-session.target

[Service]
Type=simple
Environment=PYTHONPATH=$APP_DIR
ExecStart=/usr/bin/python3 -m hudd.main
Restart=on-failure
RestartSec=3

[Install]
WantedBy=graphical-session.target
UNIT
        systemctl --user daemon-reload
        systemctl --user enable ubuntu-hud.service
        systemctl --user restart ubuntu-hud.service    # (re)start so updates take effect
        sleep 1
        systemctl --user is-active --quiet ubuntu-hud.service \
            && say "   service running" || warn "service did not start; see: journalctl --user -u ubuntu-hud -e"
    fi
fi

# ---- 3. extension ------------------------------------------------------------
if [ "$DO_EXT" = 1 ]; then
    say "== Installing GNOME Shell extension =="
    run rm -rf "$EXT_DIR"
    run mkdir -p "$EXT_DIR/schemas"
    for f in metadata.json stylesheet.css extension.js lib.js client.js widget.js overlay.js quickadd.js indicator.js; do
        run install -m 644 "$ROOT/extension/$f" "$EXT_DIR/"
    done
    run install -m 644 "$ROOT"/extension/schemas/*.gschema.xml "$EXT_DIR/schemas/"
    run glib-compile-schemas "$EXT_DIR/schemas"
    if [ "$DO_ENABLE" = 1 ]; then
        say "== Enabling extension =="
        ext_list_edit add && say "   added to enabled-extensions" || warn "could not edit enabled-extensions; run: gnome-extensions enable $UUID"
    fi
fi

cat <<DONE

== Done ==
 Command to start the daemon by hand:  $BIN_DIR/ubuntu-hud      (CLI client: $BIN_DIR/hudctl summary)
 Service control:  systemctl --user status|restart|stop ubuntu-hud
 Log file:         ~/.local/state/ubuntu-hud/hud.log
DONE
if [ "$DO_EXT" = 1 ]; then
    say " IMPORTANT (Wayland): GNOME cannot load a new or updated extension into a running
 session. LOG OUT and log back in once; the top-bar indicator then appears. After later
 updates of the extension, log out/in again. (The daemon updates without logging out.)"
fi
say " Update later: unpack the new version and run its packaging/install.sh again."
say " Remove:       $APP_DIR/packaging/uninstall.sh"
