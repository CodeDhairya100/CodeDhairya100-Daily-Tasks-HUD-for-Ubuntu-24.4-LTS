cat << 'EOF' > ~/ubuntu-hud/README.md
# Ubuntu HUD — Offline Daily Tasks & Productivity Widget

An offline-first, native productivity HUD for **Ubuntu 24.04 LTS (GNOME 46 / Wayland)**. Built with a decoupled **3-tier Linux desktop architecture**: a persistent Python 3 background daemon (`hudd`) backed by SQLite (WAL mode), an event-driven **Session D-Bus** IPC bridge, and a thin, native **GNOME Shell extension** written in GJS.

---

## Key Features

- **Floating, Draggable & Resizable HUD:** Toggle between a compact "Next Objective" bar and an expanded task list with live daily progress tracking, dark/light themes, and multi-monitor position persistence.
- **Drop Tasks for Tomorrow:** Plan the next day without cluttering today's view—create new tasks for tomorrow's logical date, pull pending items from your **Backlog Pool** (`→ Tomorrow`), move items back to the backlog (`← Backlog`), or permanently delete unwanted backlog tasks.
- **Clickable Priority, Tag & Time Chips:** Tag tasks in one click with Priority (`Critical`, `High`, `Medium`, `Low`), Categories (`DSA`, `Coding`, `MERN`, `Interview`, `Projects`, `College`, `Revision`, `Learning`, `Fitness`, `Personal`, `Misc`), and Duration Estimates (`15m`–`2h`), while still supporting inline `@HH:MM` scheduling.
- **Translucent Desktop Overlay:** Always-on-top watermark strip across workspaces with optional **click-through mode** and hover-to-focus opacity.
- **Automatic Daily Rollover & Carry-Forward:** Unfinished tasks are never silently deleted—at midnight (or your custom reset hour), past days are finalized and leftover tasks appear in a dismissible banner to carry forward to today or defer to the backlog.
- **Top-Bar Control Menu:** Rapid task ticking without closing the dropdown, quick visibility toggles, and direct access to Quick Add and Tomorrow Planner.
- **100% Offline & Crash-Resilient:** Zero cloud accounts or network calls. Local SQLite database runs in **Write-Ahead Logging (WAL)** mode with daily snapshots and automatic corruption quarantine/recovery.

---

## Screenshots

| Expanded Floating HUD | Quick Add with Clickable Chips |
| :---: | :---: |
| ![Expanded Floating HUD](assets/hud-expanded.png) | ![Quick Add Dialog](assets/quick-add.png) |

| Drop Tasks for Tomorrow & Backlog Pool | Top-Bar Menu & Watermark Overlay |
| :---: | :---: |
| ![Tomorrow Planner](assets/tomorrow-planner.png) | ![Top Bar & Overlay](assets/topbar-overlay.png) |

---

## System Compatibility & Technical Specifications

### Compatibility
| Requirement | Supported / Tested |
| :--- | :--- |
| **Operating System** | Ubuntu 24.04 LTS (Noble Numbat) — compatible with Linux distros running GNOME 46+ |
| **Desktop Environment** | GNOME Shell 46+ (ES Modules / GJS) |
| **Display Server** | Wayland (primary) and X11 |
| **Python Runtime** | Python 3.10+ with `python3-gi` (`PyGObject`) and standard library `sqlite3` |
| **Init System** | `systemd` (user session units via `systemctl --user`) |

### Architecture & Specifications
| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Storage** | SQLite 3 (`journal_mode=WAL`, `synchronous=FULL`, `foreign_keys=ON`) | Local persistence at `~/.local/share/ubuntu-hud/hud.db` with versioned migrations (`PRAGMA user_version`) and automatic snapshot recovery |
| **Backend Daemon** | Python 3 (`hudd`) managed by `systemd --user` | Task engine, logical-day rollover, analytics, daily backups, and JSON-RPC dispatcher |
| **IPC Bridge** | Session D-Bus (`org.ubuntuhud.Daemon`) | Single stable `Call(method, args_json)` RPC endpoint + reactive `TasksChanged()` signal (zero UI polling) |
| **Frontend UI** | GNOME Shell Extension (`ubuntu-hud@codedhairya100`, GJS + CSS) | Compositor chrome widget, `PanelMenu` top-bar indicator, `ModalDialog` popups (native Wayland keyboard focus), and click-through overlay |

```text
┌──────────────────────────────────────────────────────────┐
│  GNOME Shell Extension (GJS / ES Modules)                │
│  indicator.js · widget.js · overlay.js · quickadd.js ·   │
│  tomorrow.js · tagpicker.js                              │
└───────────────────────────┬──────────────────────────────┘
                            │  Session D-Bus (org.ubuntuhud.Daemon)
                            │  Call(method, args_json) / TasksChanged()
┌───────────────────────────▼──────────────────────────────┐
│  Python 3 Daemon (hudd) — systemd --user service         │
│  app.py · tasks.py · rollover.py · backup.py · db.py     │
└───────────────────────────┬──────────────────────────────┘
                            │  Atomic Transactions (RLock + WAL)
┌───────────────────────────▼──────────────────────────────┐
│  SQLite Database (~/.local/share/ubuntu-hud/hud.db)      │
│  + Automated Daily Snapshots (backups/)                  │
└──────────────────────────────────────────────────────────┘
```

## Deployment & Installation Guide

### 1. Prerequisites
Install the required GNOME and Python bindings (most are preinstalled on Ubuntu 24.04 LTS):

```bash
sudo apt update
sudo apt install -y python3 python3-gi gir1.2-glib-2.0 libglib2.0-bin git
```

### 2. Clone the Repository
```bash
git clone [https://github.com/CodeDhairya100/CodeDhairya100-Daily-Tasks-HUD-for-Ubuntu-24.4-LTS.git](https://github.com/CodeDhairya100/CodeDhairya100-Daily-Tasks-HUD-for-Ubuntu-24.4-LTS.git)
cd CodeDhairya100-Daily-Tasks-HUD-for-Ubuntu-24.4-LTS
```

### 3. Deploy Daemon, Extension & Service
Copy the Python daemon, install the GNOME Shell extension, compile its GSettings schema, and enable the `systemd --user` service:

```bash
# 1. Install the Python daemon
mkdir -p ~/.local/share/ubuntu-hud/app
cp -r hudd packaging ~/.local/share/ubuntu-hud/app/

# 2. Install the GNOME Shell extension and compile its GSettings schema
EXT_DIR="$HOME/.local/share/gnome-shell/extensions/ubuntu-hud@codedhairya100"
mkdir -p "$EXT_DIR"
cp -r extension/* "$EXT_DIR/"
glib-compile-schemas "$EXT_DIR/schemas"

# 3. Install and start the systemd user daemon
mkdir -p ~/.config/systemd/user
cp systemd/ubuntu-hud.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now ubuntu-hud.service
```

### 4. Activate the GNOME Shell Extension
On **Ubuntu 24.04 (Wayland)**, GNOME Shell discovers newly installed extensions after starting a fresh desktop session:

1. **Log out** of Ubuntu and **log back in**.
2. Enable the extension:
   ```bash
   gnome-extensions enable ubuntu-hud@codedhairya100
   ```

### 5. Verify Deployment
```bash
# Check daemon status (should show: active (running))
systemctl --user status ubuntu-hud.service --no-pager

# Check extension status (should show: State: ACTIVE or ENABLED)
gnome-extensions info ubuntu-hud@codedhairya100
```

---

## Keyboard Shortcuts & Quick Usage

- **Quick Add Task:** Trigger via the `quick-add` shortcut or click **`＋ Add task`** in the HUD / top-bar menu.
- **Toggle Floating Widget:** Trigger via `toggle-widget` or the top-bar menu switch.
- **Toggle Watermark Overlay:** Trigger via `toggle-overlay` or the top-bar menu switch.
- **Drop Tasks for Tomorrow:** Click **`Drop Tasks for Tomorrow`** in the expanded HUD footer or the top-bar menu to add next-day tasks, pull items from your backlog, or remove unwanted backlog items.

---

## Troubleshooting

- **Daemon not running in top bar:**
  ```bash
  journalctl --user -u ubuntu-hud.service -n 30 --no-pager
  ```
- **Extension fails to load:**
  ```bash
  journalctl -b /usr/bin/gnome-shell --no-pager | grep -i ubuntu-hud
  ```
- **Test changes safely without logging out (nested Wayland session):**
  ```bash
  dbus-run-session -- gnome-shell --nested --wayland
  ```

---

## Uninstall

```bash
gnome-extensions disable ubuntu-hud@codedhairya100 || true
systemctl --user disable --now ubuntu-hud.service || true
rm -rf ~/.local/share/gnome-shell/extensions/ubuntu-hud@codedhairya100
rm -f ~/.config/systemd/user/ubuntu-hud.service
systemctl --user daemon-reload
rm -rf ~/.local/share/ubuntu-hud/app
```
*(Your local task database at `~/.local/share/ubuntu-hud/hud.db` is preserved. Delete `~/.local/share/ubuntu-hud` if you also want to erase all task history.)*

---

## Author & License

Made by **[CodeDhairya100](https://github.com/CodeDhairya100)** · Licensed under the [MIT License](LICENSE).
