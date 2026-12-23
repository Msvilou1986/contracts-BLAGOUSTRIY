// ===== Завдання за договорами =====
let taskRows = [], taskShowDone = false;
const normTask = x => ({ id: String(x.id || 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), key: String(x.key || ''), title: String(x.title || '').trim(), due: String(x.due || '').slice(0, 10), done: (x.done === true || String(x.done) === '1') ? '1' : '', note: String(x.note || '').trim() });
const sigTask = x => [x.id, x.key, x.title, x.due, x.done, x.note].join('|');
const localIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const taskSort = (a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.due || '9999').localeCompare(b.due || '9999');
const tasksOf = c => taskRows.filter(t => t.key === keyOf(c)).sort(taskSort);
const taskOverdue = t => !t.done && t.due && t.due < localIso(new Date());
function taskAttention() {
    const lim = localIso(new Date(Date.now() + 7 * 864e5)), open = taskRows.filter(t => !t.done && t.due && t.due <= lim);
    return { n: open.length, od: open.filter(taskOverdue).length };
}
function taskBadge(c) {
    const open = tasksOf(c).filter(t => !t.done); if (!open.length) return '';
    const od = open.some(taskOverdue);
    return `<span class="shrink-0 text-xs font-semibold rounded px-1 border ${od ? 'bg-rose-50 text-rose-700 border-rose-100' : 'bg-amber-50 text-amber-700 border-amber-100'}" title="Невиконаних завдань: ${open.length}${od ? ' (є прострочені)' : ''}">✓${open.length}</span>`;
}
function renderTasksBadge() {
    const n = taskRows.filter(t => !t.done).length, el = document.getElementById('tasksCount');
    if (el) el.textContent = n ? `(${n})` : '';
}
async function saveTasks(fn, msg) {
    const r = await mutateExtra('tasks', normTask, sigTask, fn, msg);
    if (r) { taskRows = r; saveCache(); refreshAll(); }
    return !!r;
}
function toggleTask(id) { return saveTasks(l => l.map(t => t.id === id ? { ...t, done: t.done ? '' : '1' } : t), 'Завдання оновлено'); }
function deleteTask(id) { const t = taskRows.find(x => x.id === id); if (t && confirm(`Видалити завдання «${t.title}»?`)) return saveTasks(l => l.filter(x => x.id !== id), 'Завдання видалено'); }
function taskRow(t, label) {
    const od = taskOverdue(t);
    return `<div class="flex items-start gap-3 py-2 border-t border-slate-200 first:border-0 text-sm">
        <button type="button" data-id="${escapeHtml(t.id)}" onclick="toggleTask(this.dataset.id)" aria-label="Позначити виконаним" class="mt-0.5 w-5 h-5 shrink-0 rounded-md border-2 flex items-center justify-center text-xs ${t.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 hover:border-emerald-500'}">${t.done ? '<i class="fa-solid fa-check"></i>' : ''}</button>
        <div class="min-w-0 flex-1"><p class="font-semibold ${t.done ? 'line-through text-slate-500' : 'text-slate-800'}">${escapeHtml(t.title)}</p>
        <p class="text-xs tnum ${od ? 'text-rose-600 font-bold' : 'text-slate-500'}">${t.due ? 'до ' + escapeHtml(fmtD(t.due)) + (od ? ' (прострочено)' : '') : 'без терміну'}${t.note ? ' · ' + escapeHtml(t.note) : ''}</p>${label || ''}</div>
        <button type="button" data-id="${escapeHtml(t.id)}" onclick="deleteTask(this.dataset.id)" aria-label="Видалити завдання" class="text-slate-500 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"><i class="fa-solid fa-trash"></i></button></div>`;
}
function taskBlock(c) {
    return (EXTRA_SUPPORT.tasks === false ? '<p class="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5 mb-2">Щоб вести завдання, замініть код у Google Script на <b>apps-script-full.gs</b> і опублікуйте нову версію.</p>' : '') +
        tasksOf(c).map(t => taskRow(t)).join('') +
        '<button type="button" onclick="openTaskModal()" class="mt-3 text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl hover:bg-emerald-100 transition"><i class="fa-solid fa-plus mr-1.5"></i>Додати завдання</button>';
}
function openTaskModal() { document.getElementById('taskForm').reset(); showM('taskModal'); document.getElementById('taskTitle').focus(); }
document.getElementById('taskForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = contracts[cardIdx()]; if (!c) return;
    const item = normTask({ key: keyOf(c), title: document.getElementById('taskTitle').value, due: document.getElementById('taskDue').value, note: document.getElementById('taskNote').value });
    if (await saveTasks(l => [...l, item], 'Завдання збережено')) hideM('taskModal');
});
function openTasks() { renderTasksModal(); showM('tasksModal'); }
function renderTasksModal() {
    const box = document.getElementById('tasksList'); if (!box) return;
    const l = taskRows.filter(t => taskShowDone || !t.done).sort(taskSort);
    document.getElementById('tasksDone').checked = taskShowDone;
    box.innerHTML = l.length ? l.map(t => {
        const idx = contracts.findIndex(c => keyOf(c) === t.key), c = contracts[idx];
        const lbl = c ? `<button type="button" onclick="hideM('tasksModal'); openCard(${idx})" class="text-xs text-sky-700 hover:underline text-left">№ ${escapeHtml(c.number || 'б/н')} · ${escapeHtml(c.counterparty || '—')}</button>` : '<p class="text-xs text-slate-500">Договір не знайдено</p>';
        return taskRow(t, lbl);
    }).join('') : '<p class="text-sm text-slate-500 italic py-6 text-center">Завдань немає</p>';
}
