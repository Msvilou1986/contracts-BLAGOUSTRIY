// ===== Бюджетна класифікація: КЕКВ та ТПКВКМБ =====
const kekvChips = c => (c.kekv || c.tpkvkmb) ? `<div class="mt-1 space-y-0.5 text-xs text-slate-500 leading-tight break-words">${c.kekv ? `<div title="${escapeHtml('КЕКВ ' + c.kekv + (dirName('kekv', c.kekv) ? ' — ' + dirName('kekv', c.kekv) : ''))}">КЕКВ <b class="text-slate-700 tnum">${hl(c.kekv)}</b></div>` : ''}${c.tpkvkmb ? `<div title="${escapeHtml('ТПКВКМБ ' + c.tpkvkmb + (dirName('tpk', c.tpkvkmb) ? ' — ' + dirName('tpk', c.tpkvkmb) : ''))}">ТПКВКМБ <b class="text-slate-700 tnum">${hl(c.tpkvkmb)}</b></div>` : ''}</div>` : '';

// ===== Таблиця: позначки, підсвічування, імпорт, експорт =====
let usageMap = {}, dupMap = {}, undoTimer;
function prepMarks() {
    usageMap = {}; dupMap = {};
    contracts.forEach(c => {
        const k = String(c.startDate || '').slice(0, 4) + '|' + (c.dkCode || '').trim(), a = parseFloat(c.amount) || 0, p = parseFloat(c.planAmount) || 0;
        usageMap[k] = (usageMap[k] || 0) + (p > 0 ? p + dPart(c) * (1 + VAT_RATE) : a * (1 + VAT_RATE));
        const ks = [c.number ? `n|${c.number}|${c.counterparty}` : '', c.counterparty ? `a|${c.amount}|${c.startDate}|${c.counterparty}` : ''];
        ks.filter(Boolean).forEach(x => { dupMap[x] = (dupMap[x] || 0) + 1; });
    });
}
function dkDot(c) {
    const u = usageMap[String(c.startDate || '').slice(0, 4) + '|' + (c.dkCode || '').trim()];
    if (!c.dkCode || !u) return '';
    const p = u / LIMIT_THRESHOLD; if (p < WARN_RATIO) return '';
    return `<span class="inline-block h-2 w-2 rounded-full mr-1 ${p >= 1 ? 'bg-rose-500' : 'bg-amber-500'}" title="Використано ${Math.round(u).toLocaleString('uk-UA')} з ${LIMIT_THRESHOLD.toLocaleString('uk-UA')} грн (${Math.round(p * 100)}%)"></span>`;
}
function issueIcon(c) {
    const t = [];
    if (!c.number) t.push('немає номера');
    if (!c.counterparty) t.push('немає контрагента');
    if (c.startDate && c.endDate && c.endDate < c.startDate) t.push('кінець раніше за початок');
    if (c.number && dupMap[`n|${c.number}|${c.counterparty}`] > 1) t.push('можливий дублікат (номер і контрагент)');
    else if (c.counterparty && dupMap[`a|${c.amount}|${c.startDate}|${c.counterparty}`] > 1) t.push('можливий дублікат (сума, дата, контрагент)');
    return t.length ? `<i class="fa-solid fa-circle-exclamation text-amber-500 text-xs shrink-0" title="${escapeHtml(t.join('; '))}"></i>` : '';
}
function hl(t) {
    const q = document.getElementById('searchInput').value.trim(), v = String(t ?? '');
    const i = q ? v.toLowerCase().indexOf(q.toLowerCase()) : -1;
    return i < 0 ? escapeHtml(v) : escapeHtml(v.slice(0, i)) + '<mark class="bg-yellow-200 rounded px-0.5">' + escapeHtml(v.slice(i, i + q.length)) + '</mark>' + escapeHtml(v.slice(i + q.length));
}
function copyText(e, el) {
    e.stopPropagation();
    const v = el.dataset.copy;
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => showToast('Скопійовано: ' + v));
}
function setSearch(e, v) { e.stopPropagation(); document.getElementById('searchInput').value = v; onFilterChange(); }
function sortUrgency() {
    sortKey = 'urgency'; sortAsc = true;
    ['number', 'counterparty', 'amount', 'endDate'].forEach(k => { const i = document.getElementById('sortIcon-' + k); if (i) i.className = 'fa-solid ml-1 fa-sort'; });
    renderContracts();
}
function showUndo(msg, fn) {
    let el = document.getElementById('undoBar');
    if (!el) { el = document.createElement('div'); el.id = 'undoBar'; el.className = 'fixed bottom-5 left-5 z-50 bg-slate-900 text-white text-sm rounded-xl shadow-2xl px-4 py-3 flex items-center gap-4'; document.body.appendChild(el); }
    el.innerHTML = `<span>${escapeHtml(msg)}</span><button type="button" class="font-bold text-emerald-300 hover:text-emerald-200">Скасувати</button>`;
    el.classList.remove('hidden');
    el.querySelector('button').onclick = async () => { el.classList.add('hidden'); await fn(); };
    clearTimeout(undoTimer); undoTimer = setTimeout(() => el.classList.add('hidden'), 8000);
}
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
    if (document.getElementById('viewContracts').classList.contains('hidden')) return;
    if (e.key === '/') { e.preventDefault(); document.getElementById('searchInput').focus(); }
    else if (e.key === 'n' || e.key === 'N') { resetForm(); openFormModal(); }
});
function exportToXLSX() {
    if (!lastFiltered.length) { showToast('Немає даних для експорту', 'info'); return; }
    const aoa = [['Номер', 'Код ДК', 'Контрагент', 'Сума', 'Сума за планом', 'Початок', 'Кінець', 'Статус', 'Посилання', 'Примітка', 'Код КЕКВ', 'ТПКВКМБ', 'Підрозділ', 'Відповідальний'],
        ...lastFiltered.map(c => [c.number, c.dkCode, c.counterparty, c.amount, c.planAmount || '', c.startDate, c.endDate, c.status, c.link, c.notes, c.kekv, c.tpkvkmb, c.dept, c.owner])];
    aoa.push(['', '', 'Разом', lastFiltered.reduce((a, c) => a + c.amount, 0), lastFiltered.reduce((a, c) => a + (c.planAmount || 0), 0)]);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [10, 14, 38, 14, 14, 12, 12, 14, 30, 50, 12, 14, 24, 24].map(w => ({ wch: w }));
    ws['!autofilter'] = { ref: `A1:N${lastFiltered.length + 1}` };
    for (let r = 2; r <= lastFiltered.length + 2; r++) ['D', 'E'].forEach(col => { if (ws[col + r] && typeof ws[col + r].v === 'number') ws[col + r].z = '#,##0.00'; });
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Договори');
    XLSX.writeFile(wb, `Dogovory_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast(`Експортовано договорів: ${lastFiltered.length} (з урахуванням фільтрів)`);
}
async function importExcel(inp) {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    try {
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        if (!rows.length || !('counterparty' in rows[0] && 'amount' in rows[0])) throw new Error('Не знайдено заголовки: number, dkCode, counterparty, amount, planAmount, startDate, endDate, status, link, notes');
        const fix = v => v instanceof Date ? new Date(v.getTime() + 12 * 3600e3) : v;
        const items = rows.map(r => normalize({ ...r, startDate: fix(r.startDate), endDate: fix(r.endDate) }));
        const k = c => c.number + '|' + c.counterparty;
        const exist = new Set(contracts.map(k));
        const bad = items.filter(c => !c.counterparty || !c.startDate || !c.endDate || !c.amount);
        const good = items.filter(c => !bad.includes(c));
        const seen = new Set(), add = [];
        good.forEach(c => { if (!exist.has(k(c)) && !seen.has(k(c))) { seen.add(k(c)); add.push(c); } });
        const msg = `У файлі рядків: ${items.length}\nНових: ${add.length}\nДублікатів (вже є): ${good.length - add.length}\nЗ помилками (немає контрагента, дат чи суми): ${bad.length}\n\nДодати ${add.length} нових договорів?`;
        if (!add.length) { showToast('Нових договорів для імпорту немає', 'info'); return; }
        if (!confirm(msg)) return;
        await mutate(list => { const ex = new Set(list.map(k)); add.forEach(c => { if (!ex.has(k(c))) list.push(c); }); return list; });
    } catch (err) { showToast(err.message || 'Не вдалося прочитати файл', 'error'); }
}

// ===== Таблиця: статус, вигляд, дії =====
const STATUSES = ['Діє', 'На підписанні', 'Завершено', 'Розірвано'];
function closeStatusMenu() { document.getElementById('statusMenu').classList.add('hidden'); }
function openStatusMenu(e, idx) {
    e.stopPropagation();
    const m = document.getElementById('statusMenu'), r = e.currentTarget.getBoundingClientRect(), cur = contracts[idx].status;
    m.innerHTML = STATUSES.map(st => `<button type="button" onclick="quickStatus(${idx}, '${st}')" class="block w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 font-semibold ${st === cur ? 'text-emerald-700' : 'text-slate-700'}">${st === cur ? '<i class="fa-solid fa-check mr-1.5"></i>' : '<span class="inline-block w-5"></span>'}${st}</button>`).join('');
    m.style.top = Math.min(r.bottom + 4, innerHeight - 200) + 'px';
    m.style.left = Math.min(r.left, innerWidth - 200) + 'px';
    m.classList.remove('hidden');
}
async function setStatusByKey(key, st) {
    return mutate(list => {
        const i = list.findIndex(x => keyOf(x) === key);
        if (i < 0) throw new Error('Договір змінено або видалено іншим користувачем. Оновіть дані');
        list[i] = { ...list[i], status: st };
        return list;
    });
}
async function quickStatus(idx, st) {
    closeStatusMenu();
    const c = contracts[idx]; if (!c || c.status === st) return;
    const key = keyOf(c), prev = c.status;
    if (await setStatusByKey(key, st)) showUndo(`Статус змінено на «${st}»`, () => setStatusByKey(key, prev));
}
document.addEventListener('click', (e) => {
    if (!e.target.closest('#statusMenu')) closeStatusMenu();
    if (!e.target.closest('#viewMenu, #viewBtn')) document.getElementById('viewMenu').classList.add('hidden');
});
let viewPrefs = { dk: true, link: true, notes: true, density: 'normal' };
try { Object.assign(viewPrefs, JSON.parse(localStorage.getItem('cl_view') || '{}')); } catch (e) {}
if (viewPrefs.dense) { viewPrefs.density = 'compact'; delete viewPrefs.dense; }
function setView(k, v) { viewPrefs[k] = v; try { localStorage.setItem('cl_view', JSON.stringify(viewPrefs)); } catch (e) {} applyView(); }
const DENS_CLS = 'px-2 py-1.5 text-xs font-bold rounded-lg transition';
function setDensity(d) { viewPrefs.density = d; try { localStorage.setItem('cl_view', JSON.stringify(viewPrefs)); } catch (e) {} applyView(); }
const STATUS_DOT = { 'Діє': 'bg-emerald-500', 'На підписанні': 'bg-amber-500', 'Завершено': 'bg-slate-400', 'Розірвано': 'bg-rose-500' };
const statusDot = s => `<span class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900"><span class="w-2 h-2 rounded-full ${STATUS_DOT[s] || 'bg-slate-400'}"></span>${escapeHtml(s)}<i class="fa-solid fa-chevron-down text-[9px] text-slate-400"></i></span>`;
function termBar(c) {
    const open = c.status === 'Діє' || c.status === 'На підписанні', d = getDaysUntilEnd(c.endDate), total = new Date(c.endDate) - new Date(c.startDate);
    if (!open || d === null || !(total > 0)) return '<div class="h-1.5 mt-1.5 rounded-full bg-slate-100"></div>';
    const pct = Math.min(100, Math.max(0, (Date.now() - new Date(c.startDate)) / total * 100));
    const bar = d < 0 ? 'bg-rose-500' : d <= 30 ? 'bg-amber-500' : 'bg-emerald-500', tx = d < 0 ? 'text-rose-600' : d <= 30 ? 'text-amber-600' : 'text-slate-500';
    return `<div class="h-1.5 mt-1.5 rounded-full bg-slate-100 overflow-hidden"><div class="h-full rounded-full ${bar}" style="width:${pct}%"></div></div><div class="text-xs font-semibold mt-1 ${tx}">${d < 0 ? 'Прострочено на ' + (-d) + ' дн.' : 'Залишилось ' + d + ' дн.'}</div>`;
}
function applyView() {
    const t = document.getElementById('contractTable').closest('table');
    t.classList.toggle('hc-dk', !viewPrefs.dk); t.classList.toggle('hc-link', !viewPrefs.link);
    t.classList.toggle('hc-notes', !viewPrefs.notes); t.classList.toggle('dens-cozy', viewPrefs.density === 'cozy'); t.classList.toggle('dens-compact', viewPrefs.density === 'compact');
    ['cozy', 'normal', 'compact'].forEach(d => { const b = document.getElementById('dens-' + d); if (b) b.className = DENS_CLS + (viewPrefs.density === d ? ' bg-slate-900 text-white' : ' bg-slate-100 text-slate-600 hover:bg-slate-200'); });
    const tf = t.querySelectorAll('tfoot td'); tf[0].colSpan = viewPrefs.dk ? 3 : 2; tf[2].colSpan = viewPrefs.link ? 4 : 3;
    ['dk', 'link', 'notes'].forEach(k => { const el = document.getElementById('vp-' + k); if (el) el.checked = viewPrefs[k]; });
}
function goCounterparty(e, idx) {
    e.preventDefault(); e.stopPropagation();
    showView('contacts');
    document.getElementById('contactSearch').value = contracts[idx].counterparty || '';
    renderContacts();
}
        const statLine = co => {
    const l = contracts.filter(c => c.counterparty === co); if (!l.length) return '';
    const sum = l.reduce((a, c) => a + (parseFloat(c.amount) || 0), 0);
    return `<p class="text-xs text-slate-500 mt-1">Договорів: ${l.length} · ${sum.toLocaleString('uk-UA', { minimumFractionDigits: 2 })} грн</p>`;
};
