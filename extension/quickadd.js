// Quick-add & Edit popup (Super+Shift+T or row edit button).
// Uses clickable Priority/Tag/Time chips while still supporting optional @HH:MM inline syntax.
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {parseQuickAdd} from './lib.js';
import {TaskTagPicker} from './tagpicker.js';

function formatForEdit(task) {
    const parts = [task.title ?? ''];
    if (task.scheduled_time)
        parts.push(`@${task.scheduled_time}`);
    return parts.join(' ').trim();
}

export class QuickAdd {
    constructor(ext) {
        this._ext = ext;
        this._dialog = null;
        this._editingTask = null;
        this._picker = null;
        this._busy = false;
    }

    open(task = null) {
        if (this._dialog)
            return;
        if (!this._ext.online) {
            this._ext.notify('Ubuntu HUD', 'The HUD daemon is not running, so tasks cannot be modified.');
            return;
        }
        this._editingTask = task;
        const isEdit = !!task;

        const d = new ModalDialog.ModalDialog({styleClass: 'hud-quick-dialog', destroyOnClose: true});
        this._dialog = d;
        d.connect('closed', () => {
            this._dialog = null;
            this._editingTask = null;
            this._picker = null;
            this._entry = null;
            this._error = null;
        });

        const box = new St.BoxLayout({vertical: true, style: 'spacing: 10px;'});
        box.add_child(new St.Label({
            style_class: 'hud-quick-title',
            text: isEdit ? 'Edit task' : 'Quick add task',
        }));
        this._entry = new St.Entry({
            style_class: 'hud-quick-entry',
            hint_text: 'What needs doing today? (optional @14:00)',
            text: isEdit ? formatForEdit(task) : '',
            can_focus: true,
        });
        box.add_child(this._entry);

        this._picker = new TaskTagPicker(isEdit ? {
            priority: task.priority,
            category: task.category,
            est_minutes: task.est_minutes,
        } : {});
        box.add_child(this._picker.actor);

        this._error = new St.Label({style_class: 'hud-quick-error', visible: false});
        box.add_child(this._error);
        d.contentLayout.add_child(box);

        this._entry.clutter_text.connect('activate', () => this._submit());
        d.setButtons([
            {label: 'Cancel', action: () => d.close(), key: Clutter.KEY_Escape},
            {label: isEdit ? 'Save' : 'Add', action: () => this._submit(), default: true},
        ]);
        d.open();
        d.setInitialKeyFocus(this._entry.clutter_text);
        if (isEdit)
            this._entry.clutter_text.set_cursor_position(-1);
    }

    async _submit() {
        if (this._busy || !this._dialog)
            return;
        const parsed = parseQuickAdd(this._entry?.get_text());
        if (!parsed.title) {
            this._fail('Type a task title first.');
            return;
        }
        const picked = this._picker.getValues();
        const payload = {
            title: parsed.title,
            priority: parsed.priority ?? picked.priority,
            category: parsed.category ?? picked.category,
            scheduled_time: parsed.scheduled_time ?? null,
            est_minutes: parsed.est_minutes ?? picked.est_minutes,
        };
        this._busy = true;
        try {
            if (this._editingTask)
                await this._ext.client.call('update_task', {id: this._editingTask.id, patch: payload});
            else
                await this._ext.client.call('add_task', payload);
            this._dialog?.close();
            this._ext.refresh();
        } catch (e) {
            this._fail(`Could not save task: ${e.message}`);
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
