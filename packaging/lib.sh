# Shared helpers for install.sh / uninstall.sh / reset.sh. Sourced, not executed.
UUID="ubuntu-hud@codedhairya100"
DATA_HOME="${XDG_DATA_HOME:-$HOME/.local/share}"
CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.config}"
STATE_DIR="$DATA_HOME/ubuntu-hud"            # database, backups and the installed app live here
APP_DIR="$STATE_DIR/app"
EXT_DIR="$DATA_HOME/gnome-shell/extensions/$UUID"
BIN_DIR="$HOME/.local/bin"
UNIT_FILE="$CONFIG_HOME/systemd/user/ubuntu-hud.service"
ASSUME_YES=0
DRY=0

say()  { printf '%s\n' "$*"; }
warn() { printf 'WARNING: %s\n' "$*" >&2; }
die()  { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

run() {      # run a command, or just show it in --dry-run mode
    if [ "$DRY" = 1 ]; then say "   [dry-run] $*"; else "$@"; fi
}

confirm() {  # confirm "question"  -> 0 if yes
    if [ "$ASSUME_YES" = 1 ]; then say "$1 [y/N] y (--yes)"; return 0; fi
    local a; read -r -p "$1 [y/N] " a || return 1
    [[ "$a" =~ ^[Yy]$ ]]
}

systemd_user_ok() { have systemctl && systemctl --user show-environment >/dev/null 2>&1; }

# Add/remove our UUID in GNOME's enabled-extensions list, preserving every other entry.
ext_list_edit() {   # ext_list_edit add|remove
    have gsettings || return 1
    local cur new
    cur=$(gsettings get org.gnome.shell enabled-extensions 2>/dev/null) || return 1
    new=$(python3 - "$1" "$UUID" "$cur" <<'PY'
import ast, sys
op, uuid, cur = sys.argv[1:4]
items = ast.literal_eval(cur.replace("@as ", "", 1))
if op == "add" and uuid not in items:
    items.append(uuid)
if op == "remove":
    items = [i for i in items if i != uuid]
print(repr(items))
PY
) || return 1
    if [ "$DRY" = 1 ]; then say "   [dry-run] gsettings set org.gnome.shell enabled-extensions \"$new\""; return 0; fi
    gsettings set org.gnome.shell enabled-extensions "$new"
}

parse_common_flag() {  # returns 0 if $1 was a shared flag
    case "$1" in
        -y|--yes) ASSUME_YES=1 ;;
        -n|--dry-run) DRY=1 ;;
        *) return 1 ;;
    esac
}
