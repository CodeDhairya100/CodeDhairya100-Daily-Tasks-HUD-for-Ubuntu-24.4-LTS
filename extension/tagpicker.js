// Reusable clickable pill selector for Priority, Category, and Duration Estimate.
import Clutter from 'gi://Clutter';
import St from 'gi://St';

const PRIORITIES = [
    {id: 'critical', label: 'Critical'},
    {id: 'high', label: 'High'},
    {id: 'medium', label: 'Medium'},
    {id: 'low', label: 'Low'},
];

const CATEGORIES = [
    {id: 'dsa', label: 'DSA'},
    {id: 'coding', label: 'Coding'},
    {id: 'mern', label: 'MERN'},
    {id: 'interview', label: 'Interview'},
    {id: 'projects', label: 'Projects'},
    {id: 'college', label: 'College'},
    {id: 'revision', label: 'Revision'},
    {id: 'learning', label: 'Learning'},
    {id: 'fitness', label: 'Fitness'},
    {id: 'personal', label: 'Personal'},
    {id: 'misc', label: 'Misc'},
];

const ESTIMATES = [
    {mins: 15, label: '15m'},
    {mins: 30, label: '30m'},
    {mins: 45, label: '45m'},
    {mins: 60, label: '1h'},
    {mins: 120, label: '2h'},
];

export class TaskTagPicker {
    constructor(initial = {}) {
        this._priority = initial.priority ?? 'medium';
        this._category = initial.category ?? 'misc';
        this._estMinutes = initial.est_minutes ?? null;

        this._prioBtns = new Map();
        this._catBtns = new Map();
        this._estBtns = new Map();

        this.actor = new St.BoxLayout({vertical: true, style: 'spacing: 6px; margin-top: 2px;'});
        this._buildPriorityRow();
        this._buildCategoryRows();
        this._buildEstimateRow();
        this._sync();
    }

    _rowHeader(text) {
        return new St.Label({style_class: 'hud-chip-label', text});
    }

    _buildPriorityRow() {
        const wrap = new St.BoxLayout({style: 'spacing: 6px;'});
        wrap.add_child(this._rowHeader('PRIORITY'));
        for (const p of PRIORITIES) {
            const btn = new St.Button({
                style_class: `hud-chip hud-chip-prio-${p.id}`,
                label: p.label,
                can_focus: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            btn.connect('clicked', () => {
                this._priority = p.id;
                this._sync();
            });
            this._prioBtns.set(p.id, btn);
            wrap.add_child(btn);
        }
        this.actor.add_child(wrap);
    }

    _buildCategoryRows() {
        const col = new St.BoxLayout({vertical: true, style: 'spacing: 4px;'});
        const row1 = new St.BoxLayout({style: 'spacing: 5px;'});
        const row2 = new St.BoxLayout({style: 'spacing: 5px; margin-left: 62px;'});
        row1.add_child(this._rowHeader('TAG'));

        CATEGORIES.forEach((c, idx) => {
            const btn = new St.Button({
                style_class: 'hud-chip',
                label: c.label,
                can_focus: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            btn.connect('clicked', () => {
                this._category = c.id;
                this._sync();
            });
            this._catBtns.set(c.id, btn);
            (idx < 6 ? row1 : row2).add_child(btn);
        });
        col.add_child(row1);
        col.add_child(row2);
        this.actor.add_child(col);
    }

    _buildEstimateRow() {
        const wrap = new St.BoxLayout({style: 'spacing: 6px;'});
        wrap.add_child(this._rowHeader('TIME'));
        for (const e of ESTIMATES) {
            const btn = new St.Button({
                style_class: 'hud-chip',
                label: e.label,
                can_focus: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            btn.connect('clicked', () => {
                this._estMinutes = this._estMinutes === e.mins ? null : e.mins;
                this._sync();
            });
            this._estBtns.set(e.mins, btn);
            wrap.add_child(btn);
        }
        this.actor.add_child(wrap);
    }

    _sync() {
        for (const [id, btn] of this._prioBtns) {
            btn.style_class = `hud-chip hud-chip-prio-${id}` +
                (this._priority === id ? ' hud-chip-active' : '');
        }
        for (const [id, btn] of this._catBtns)
            btn.style_class = 'hud-chip' + (this._category === id ? ' hud-chip-active' : '');
        for (const [mins, btn] of this._estBtns)
            btn.style_class = 'hud-chip' + (this._estMinutes === mins ? ' hud-chip-active' : '');
    }

    getValues() {
        return {
            priority: this._priority,
            category: this._category,
            est_minutes: this._estMinutes,
        };
    }

    reset() {
        this._priority = 'medium';
        this._category = 'misc';
        this._estMinutes = null;
        this._sync();
    }
}
