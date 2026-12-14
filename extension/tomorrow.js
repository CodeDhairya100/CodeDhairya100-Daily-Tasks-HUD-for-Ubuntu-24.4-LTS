// "Drop Tasks for Tomorrow" ModalDialog:
// - Add new tasks directly to tomorrow's logical date (clickable Priority/Tag/Time chips + optional @HH:MM)
// - View tomorrow's planned tasks (move back to backlog or delete)
// - Browse pending backlog tasks (move to tomorrow or permanently remove)
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {parseQuickAdd} from './lib.js';
import {TaskTagPicker} from './tagpicker.js';

function nextIsoDate(isoDate) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    return dt.toISOString().slice(0, 10);
}

export class TomorrowPlanner {
    constructor(ext) {
        this._ext = ext;
        this._dialog = null;
        this._picker = null;
        this._busy = false;
        this._tomorrowDate = null;
    }

    open() {
        if (this._dialog)
            return;
        if (!this._ext.online) {
            this._ext.notify('Ubuntu HUD', 'The HUD daemon is not running, so tasks cannot be modified.');
            return;
        }

        const today = this._ext.state?.today || GLib.DateTime.new_now_local().format('%Y-%m-%d');
        this._tomorrowDate = nextIsoDate(today);

        const d = new ModalDialog.ModalDialog({
            styleClass: 'hud-tomorrow-dialog',
            destroyOnClose: true,
        });
        this._dialog = d;
        d.connect('closed', () => {
            this._dialog = null;
            this._entry = null;
            this._error = null;
            this._picker = null;
            this._tomorrowList = null;
            this._backlogList = null;
            this._tomorrowHead = null;
            this._backlogHead = null;
            this._busy = false;
        });

        const root = new St.BoxLayout({vertical: true, style: 'spacing: 10px;'});

        // Header
        const headBox = new St.BoxLayout({vertical: true, style: 'spacing: 2px;'});
        headBox.add_child(new St.Label({
            style_class: 'hud-quick-title',
            text: 'Drop Tasks for Tomorrow',
        }));
        headBox.add_child(new St.Label({
            style_class: 'hud-quick-hint',
            text: `Planning for ${this._tomorrowDate} · auto-loads on next day rollover`,
        }));
        root.add_child(headBox);

        // Quick-add input for tomorrow
        const addRow = new St.BoxLayout({style: 'spacing: 8px;'});
        this._entry = new St.Entry({
            style_class: 'hud-quick-entry hud-tomorrow-entry',
            hint_text: 'Add a new task for tomorrow… (optional @14:00)',
            can_focus: true,
            x_expand: true,
        });
        const addBtn = new St.Button({
            style_class: 'hud-add-btn',
            label: '＋ Add',
            can_focus: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        addBtn.connect('clicked', () => this._addNew());
        this._entry.clutter_text.connect('activate', () => this._addNew());
        addRow.add_child(this._entry);
        addRow.add_child(addBtn);
        root.add_child(addRow);

        // Clickable Priority / Tag / Time chips
        this._picker = new TaskTagPicker();
        root.add_child(this._picker.actor);

        this._error = new St.Label({style_class: 'hud-quick-error', visible: false});
        root.add_child(this._error);

        // Section 1: Planned for Tomorrow
        this._tomorrowHead = new St.Label({
            style_class: 'hud-tomorrow-sec',
            text: 'PLANNED FOR TOMORROW',
        });
        root.add_child(this._tomorrowHead);

        const tomorrowScroll = new St.ScrollView({
            style_class: 'hud-tomorrow-scroll',
            overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        this._tomorrowList = new St.BoxLayout({vertical: true, style: 'spacing: 4px;'});
        tomorrowScroll.add_child(this._tomorrowList);
        root.add_child(tomorrowScroll);

        // Section 2: Backlog Pool
        this._backlogHead = new St.Label({
            style_class: 'hud-tomorrow-sec',
            text: 'BACKLOG POOL',
        });
        root.add_child(this._backlogHead);

        const backlogScroll = new St.ScrollView({
            style_class: 'hud-tomorrow-scroll',
            overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
        });
        this._backlogList = new St.BoxLayout({vertical: true, style: 'spacing: 4px;'});
        backlogScroll.add_child(this._backlogList);
        root.add_child(backlogScroll);

        d.contentLayout.add_child(root);
        d.setButtons([
            {label: 'Done', action: () => d.close(), key: Clutter.KEY_Escape, default: true},
        ]);

        d.open();
        d.setInitialKeyFocus(this._entry.clutter_text);
        this._load();
    }

    async _load() {
        if (!this._dialog)
            return;
        try {
            const [tomorrowTasks, backlogTasks] = await Promise.all([
                this._ext.client.call('list_tasks', {planned_date: this._tomorrowDate}),
                this._ext.client.call('list_tasks', {backlog: true, status: 'pending'}),
            ]);
            if (!this._dialog)
                return;
            this._renderTomorrow(tomorrowTasks);
            this._renderBacklog(backlogTasks);
        } catch (e) {
            this._fail(`Could not load tasks: ${e.message}`);
        }
    }

    _renderTomorrow(tasks) {
        this._tomorrowList.destroy_all_children();
        this._tomorrowHead.text = `PLANNED FOR TOMORROW · ${tasks.length}`;
        if (!tasks.length) {
            this._tomorrowList.add_child(new St.Label({
                style_class: 'hud-meta',
                text: 'Nothing planned for tomorrow yet. Add one above or pick from backlog below.',
                style: 'padding: 6px 4px;',
            }));
            return;
        }
        for (const t of tasks)
            this._tomorrowList.add_child(this._makeRow(t, 'tomorrow'));
    }

    _renderBacklog(tasks) {
        this._backlogList.destroy_all_children();
        this._backlogHead.text = `BACKLOG POOL · ${tasks.length}`;
        if (!tasks.length) {
            this._backlogList.add_child(new St.Label({
                style_class: 'hud-meta',
                text: 'Backlog is empty.',
                style: 'padding: 6px 4px;',
            }));
            return;
        }
        for (const t of tasks)
            this._backlogList.add_child(this._makeRow(t, 'backlog'));
    }

    _makeRow(task, mode) {
        const row = new St.BoxLayout({
            style_class: 'hud-tomorrow-row',
            x_expand: true,
            style: 'spacing: 8px;',
        });

        row.add_child(new St.Widget({
            style_class: 'hud-dot prio-' + (task.priority || 'medium'),
            y_align: Clutter.ActorAlign.CENTER,
        }));

        const col = new St.BoxLayout({vertical: true, x_expand: true, style: 'spacing: 1px;'});
        const title = new St.Label({style_class: 'hud-title', text: task.title});
        title.clutter_text.set_ellipsize(Pango.EllipsizeMode.END);
        col.add_child(title);

        const meta = [];
        if (task.category && task.category !== 'misc')
            meta.push(this._ext.meta?.categories?.[task.category] ?? task.category);
        if (task.scheduled_time)
            meta.push(task.scheduled_time);
        if (task.est_minutes)
            meta.push(`${task.est_minutes}m`);
        if (meta.length)
            col.add_child(new St.Label({style_class: 'hud-meta', text: meta.join(' · ')}));

        row.add_child(col);

        const actions = new St.BoxLayout({style: 'spacing: 6px;', y_align: Clutter.ActorAlign.CENTER});
        if (mode === 'backlog') {
            const pickBtn = new St.Button({
                style_class: 'hud-stale-btn',
                label: '→ Tomorrow',
                can_focus: true,
            });
            pickBtn.connect('clicked', () =>
                this._run(() => this._ext.client.call('move_task', {
                    id: task.id,
                    date: this._tomorrowDate,
                })));
            actions.add_child(pickBtn);
        } else {
            const backBtn = new St.Button({
                style_class: 'hud-stale-btn-muted',
                label: '← Backlog',
                can_focus: true,
            });
            backBtn.connect('clicked', () =>
                this._run(() => this._ext.client.call('move_task', {
                    id: task.id,
                    date: null,
                })));
            actions.add_child(backBtn);
        }

        const delBtn = new St.Button({
            style_class: 'hud-row-btn hud-row-del',
            can_focus: true,
            child: new St.Icon({icon_name: 'user-trash-symbolic', icon_size: 13}),
        });
        delBtn.connect('clicked', () =>
            this._run(() => this._ext.client.call('delete_task', {id: task.id})));
        actions.add_child(delBtn);

        row.add_child(actions);
        return row;
    }

    async _addNew() {
        if (this._busy || !this._dialog)
            return;
        const parsed = parseQuickAdd(this._entry?.get_text());
        if (!parsed.title) {
            this._fail('Type a task title first.');
            return;
        }
        const picked = this._picker.getValues();
        await this._run(async () => {
            await this._ext.client.call('add_task', {
                title: parsed.title,
                priority: parsed.priority ?? picked.priority,
                category: parsed.category ?? picked.category,
                scheduled_time: parsed.scheduled_time ?? null,
                est_minutes: parsed.est_minutes ?? picked.est_minutes,
                planned_date: this._tomorrowDate,
            });
            if (this._entry)
                this._entry.set_text('');
            this._picker?.reset();
        });
    }

    async _run(fn) {
        if (this._busy || !this._dialog)
            return;
        this._busy = true;
        if (this._error)
            this._error.hide();
        try {
            await fn();
            await this._load();
            this._ext.refresh();
        } catch (e) {
            this._fail(`Action failed: ${e.message}`);
        } finally {
            this._busy = false;
        }
    }

    _fail(msg) {
        if (!this._error)
            return;
        this._error.text = msg;
        this._error.show();
    }

    destroy() {
        this._dialog?.close();
        this._dialog = null;
    }
}
