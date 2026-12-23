// ===== Таблиця: вибір рядків, масові дії, розширені фільтри, вигляди, швидке редагування =====
const selected = new Set(), expanded = new Set();
let adv = { amtMin: '', amtMax: '', from: '', to: '', files: '', ad: '', tasks: '', issues: '' }, pendingState = null, qeIdx = null;
const advCount = () => Object.values(adv).filter(Boolean).length;
function matchesAdv(c) {
    if (adv.amtMin !== '' && c.amount < parseFloat(adv.amtMin)) return false;
    if (adv.amtMax !== '' && c.amount > parseFloat(adv.amtMax)) return false;
    if (adv.from && c.startDate < adv.from) return false;
    if (adv.to && c.startDate > adv.to) return false;
    const k = keyOf(c), yn = (flag, has) => !flag || (flag === 'yes') === has;
    return yn(adv.files, contractFiles.some(f => f.key === k)) && yn(adv.ad, !!c.adCount) && yn(adv.tasks, taskRows.some(t => t.key === k && !t.done)) && (adv.issues !== 'yes' || !!issueIcon(c));
}
const ADV_IDS = { amtMin: 'advAmtMin', amtMax: 'advAmtMax', from: 'advFrom', to: 'advTo', files: 'advFiles', ad: 'advAd', tasks: 'advTasks', issues: 'advIssues' };
function onAdvChange() { Object.entries(ADV_IDS).forEach(([k, id]) => { adv[k] = document.getElementById(id).value; }); currentPage = 1; renderContracts(); }
function resetAdv() { Object.keys(adv).forEach(k => { adv[k] = ''; document.getElementById(ADV_IDS[k]).value = ''; }); }
function toggleAdv() { document.getElementById('advPanel').classList.toggle('hidden'); }

// ---- мітки активних фільтрів ----
let chipFns = [];
function renderChips() {
    const box = document.getElementById('filterChips'); if (!box) return;
    const v = id => document.getElementById(id).value, chips = [];
    if (v('searchInput').trim()) chips.push(['Пошук: ' + v('searchInput').trim(), () => { document.getElementById('searchInput').value = ''; }]);
    [['filterYear', 'Рік'], ['filterStatus', 'Статус'], ['filterCounterparty', 'Контрагент'], ['filterKekv', 'КЕКВ'], ['filterTpkvkmb', 'ТПКВКМБ'], ['filterDept', 'Підрозділ'], ['filterOwner', 'Відповідальний']].forEach(([id, n]) => { if (v(id) !== 'Усі') chips.push([`${n}: ${v(id)}`, () => { document.getElementById(id).value = 'Усі'; }]); });
    if (activeQuickFilter !== 'all') chips.push(['Швидкий: ' + ({ expired: 'прострочені', expiring: 'закінчуються ≤ 30 днів', nofile: 'без скан-копії' }[activeQuickFilter] || activeQuickFilter), () => { setQuickFilter('all'); }]);
    const L = { amtMin: k => 'Сума від ' + k, amtMax: k => 'Сума до ' + k, from: k => 'Початок від ' + fmtD(k), to: k => 'Початок до ' + fmtD(k), files: k => k === 'yes' ? 'Є файли' : 'Без файлів', ad: k => k === 'yes' ? 'Є додаткові угоди' : 'Без додаткових угод', tasks: k => k === 'yes' ? 'Є відкриті завдання' : 'Без відкритих завдань', issues: () => 'Із помилками в даних' };
    Object.keys(adv).forEach(k => { if (adv[k]) chips.push([L[k](adv[k]), () => { adv[k] = ''; document.getElementById(ADV_IDS[k]).value = ''; }]); });
    chipFns = chips.map(c => c[1]);
    box.innerHTML = chips.map(([t], i) => `<button type="button" onclick="clearChip(${i})" class="inline-flex items-center gap-1.5 text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full pl-2.5 pr-2 py-1 hover:bg-emerald-100 transition">${escapeHtml(t)} <i class="fa-solid fa-xmark text-[10px]"></i></button>`).join('');
}
function clearChip(i) { chipFns[i](); currentPage = 1; renderContracts(); }

// ---- вигляди та посилання ----
const VIEWS_KEY = 'cl_views';
const getViews = () => { try { return JSON.parse(localStorage.getItem(VIEWS_KEY) || '[]'); } catch (e) { return []; } };
const putViews = l => { try { localStorage.setItem(VIEWS_KEY, JSON.stringify(l)); } catch (e) {} };
function curState() {
    const v = id => document.getElementById(id).value;
    return { q: v('searchInput'), y: v('filterYear'), s: v('filterStatus'), cp: v('filterCounterparty'), k: v('filterKekv'), t: v('filterTpkvkmb'), d: v('filterDept'), o: v('filterOwner'), qf: activeQuickFilter, g: groupBy, adv: { ...adv } };
}
function applyState(st, render = true) {
    const setSel = (id, val) => { const el = document.getElementById(id); el.value = [...el.options].some(o => o.value === val) ? val : 'Усі'; };
    document.getElementById('searchInput').value = st.q || '';
    setSel('filterYear', st.y); setSel('filterStatus', st.s); setSel('filterCounterparty', st.cp); setSel('filterKekv', st.k); setSel('filterTpkvkmb', st.t); setSel('filterDept', st.d); setSel('filterOwner', st.o);
    Object.keys(adv).forEach(k => { adv[k] = (st.adv && st.adv[k]) || ''; document.getElementById(ADV_IDS[k]).value = adv[k]; });
    groupBy = st.g || ''; document.getElementById('groupBy').value = groupBy;
    activeQuickFilter = st.qf || 'all';
    if (render) { setQuickFilter(activeQuickFilter); }
}
function stateToHash(st) {
    const p = new URLSearchParams(), put = (k, v) => { if (v && v !== 'Усі' && v !== 'all') p.set(k, v); };
    put('q', st.q); put('y', st.y); put('s', st.s); put('cp', st.cp); put('k', st.k); put('t', st.t); put('d', st.d); put('o', st.o); put('qf', st.qf); put('g', st.g);
    Object.entries(st.adv || {}).forEach(([k, v]) => put('a_' + k, v));
    return '#contracts' + (p.toString() ? '?' + p.toString() : '');
}
function parseHashState() {
    const [h, qs] = location.hash.split('?'); if (h !== '#contracts' || !qs) return null;
    const p = new URLSearchParams(qs), st = { q: p.get('q') || '', y: p.get('y') || 'Усі', s: p.get('s') || 'Усі', cp: p.get('cp') || 'Усі', k: p.get('k') || 'Усі', t: p.get('t') || 'Усі', d: p.get('d') || 'Усі', o: p.get('o') || 'Усі', qf: p.get('qf') || 'all', g: p.get('g') || '', adv: {} };
    Object.keys(adv).forEach(k => { st.adv[k] = p.get('a_' + k) || ''; });
    return st;
}
function applyPendingState() { if (pendingState && contracts.length) { const st = pendingState; pendingState = null; applyState(st, true); } }
pendingState = parseHashState();
window.addEventListener('hashchange', () => { const st = parseHashState(); if (st) { applyState(st); } });
function toggleViewsMenu() { document.getElementById('viewsMenu').classList.toggle('hidden'); renderViewsMenu(); }
function renderViewsMenu() {
    const l = getViews();
    document.getElementById('viewsMenu').innerHTML = `<p class="text-xs font-bold text-slate-500 uppercase mb-2">Збережені вигляди</p>` +
        (l.length ? l.map((v, i) => `<div class="flex items-center gap-1"><button type="button" onclick="useView(${i})" class="flex-1 text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-100 font-semibold text-slate-700 truncate">${escapeHtml(v.name)}</button><button type="button" onclick="delView(${i})" aria-label="Видалити вигляд" class="p-1.5 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-xmark"></i></button></div>`).join('') : '<p class="text-xs text-slate-500 italic mb-1">Ще немає. Налаштуйте фільтри та збережіть.</p>') +
        `<div class="border-t border-slate-100 mt-2 pt-2 space-y-1"><button type="button" onclick="saveView()" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 font-semibold text-emerald-700"><i class="fa-solid fa-floppy-disk mr-1.5"></i>Зберегти поточний вигляд…</button><button type="button" onclick="copyViewLink()" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-sky-50 font-semibold text-sky-700"><i class="fa-solid fa-link mr-1.5"></i>Скопіювати посилання на вигляд</button></div>`;
}
function saveView() { const name = (prompt('Назва вигляду:') || '').trim(); if (!name) return; const l = getViews().filter(v => v.name !== name); l.push({ name, st: curState() }); putViews(l); renderViewsMenu(); showToast('Вигляд збережено'); }
function useView(i) { const v = getViews()[i]; if (v) { applyState(v.st); document.getElementById('viewsMenu').classList.add('hidden'); } }
function delView(i) { const l = getViews(); l.splice(i, 1); putViews(l); renderViewsMenu(); }
function copyViewLink() {
    const url = location.origin + location.pathname + stateToHash(curState());
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => showToast('Посилання на вигляд скопійовано'));
}

// ---- вибір рядків і масові дії ----
const selList = () => contracts.filter(c => selected.has(keyOf(c)));
function toggleSel(k, on) { if (on) selected.add(k); else selected.delete(k); renderSelBar(); }
function toggleSelAll(on) { lastFiltered.forEach(c => { if (on) selected.add(keyOf(c)); else selected.delete(keyOf(c)); }); renderContracts(); }
function clearSel() { selected.clear(); renderContracts(); }
function renderSelBar() {
    const bar = document.getElementById('selBar'); if (!bar) return;
    const n = selList().length; bar.classList.toggle('hidden', !n); bar.classList.toggle('flex', !!n);
    document.getElementById('selCount').textContent = `Вибрано: ${n}`;
    const all = document.getElementById('selAll');
    if (all) { const k = lastFiltered.filter(c => selected.has(keyOf(c))).length; all.checked = lastFiltered.length > 0 && k === lastFiltered.length; all.indeterminate = k > 0 && k < lastFiltered.length; }
}
async function bulkStatus(st) {
    if (!st) return;
    const prev = {}; selList().forEach(c => { prev[keyOf(c)] = c.status; });
    const keys = new Set(Object.keys(prev)); if (!keys.size) return;
    const ok = await mutate(list => { list.forEach((c, i) => { if (keys.has(keyOf(c))) list[i] = { ...c, status: st }; }); return list; });
    if (ok) { selected.clear(); renderContracts(); showUndo(`Статус змінено у ${keys.size} договорів`, () => mutate(list => { list.forEach((c, i) => { if (prev[keyOf(c)] !== undefined) list[i] = { ...c, status: prev[keyOf(c)] }; }); return list; })); }
}
function openBulkClass() { if (!selected.size) return; document.getElementById('bulkForm').reset(); document.getElementById('bulkN').textContent = selList().length; showM('bulkModal'); }
document.getElementById('bulkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const kekv = document.getElementById('bulkKekv').value.trim(), tpk = document.getElementById('bulkTpk').value.trim();
    if (!kekv && !tpk) { showToast('Вкажіть КЕКВ та/або ТПКВКМБ', 'error'); return; }
    const prev = {}; selList().forEach(c => { prev[keyOf(c)] = { kekv: c.kekv, tpkvkmb: c.tpkvkmb }; });
    const keys = new Set(Object.keys(prev));
    const ok = await mutate(list => { list.forEach((c, i) => { if (keys.has(keyOf(c))) list[i] = { ...c, kekv: kekv || c.kekv, tpkvkmb: tpk || c.tpkvkmb }; }); return list; });
    if (ok) { hideM('bulkModal'); selected.clear(); renderContracts(); showUndo(`Класифікацію змінено у ${keys.size} договорів`, () => mutate(list => { list.forEach((c, i) => { if (prev[keyOf(c)]) list[i] = { ...c, ...prev[keyOf(c)] }; }); return list; })); }
});
function bulkExport() { const keep = lastFiltered; lastFiltered = selList(); exportToXLSX(); lastFiltered = keep; }
function bulkCopy() {
    const rows = selList().map(c => [c.number, c.dkCode, c.counterparty, c.amount, fmtD(c.startDate), fmtD(c.endDate), c.status, c.kekv, c.tpkvkmb].map(v => String(v ?? '').replace(/[\t\n]+/g, ' ')).join('\t'));
    if (navigator.clipboard) navigator.clipboard.writeText(['№\tКод ДК\tКонтрагент\tСума\tПочаток\tКінець\tСтатус\tКЕКВ\tТПКВКМБ', ...rows].join('\n')).then(() => showToast(`Скопійовано рядків: ${rows.length}. Вставте в Excel чи лист`));
}

// ---- швидке редагування КЕКВ / ТПКВКМБ (подвійний клік по коду ДК) ----
function openQuickEdit(e, idx) {
    e.stopPropagation(); qeIdx = idx; const c = contracts[idx]; if (!c) return;
    document.getElementById('qeKekv').value = c.kekv || ''; document.getElementById('qeTpk').value = c.tpkvkmb || '';
    const m = document.getElementById('qeMenu'); m.style.top = Math.min(e.clientY + 8, innerHeight - 190) + 'px'; m.style.left = Math.min(e.clientX, innerWidth - 270) + 'px';
    m.classList.remove('hidden'); document.getElementById('qeKekv').focus();
}
async function saveQuickEdit() {
    const c = contracts[qeIdx]; if (!c) return;
    const key = keyOf(c), prev = { kekv: c.kekv, tpkvkmb: c.tpkvkmb }, next = { kekv: document.getElementById('qeKekv').value.trim(), tpkvkmb: document.getElementById('qeTpk').value.trim() };
    document.getElementById('qeMenu').classList.add('hidden');
    const set = vals => mutate(list => { const i = list.findIndex(x => keyOf(x) === key); if (i < 0) throw new Error('Договір змінено або видалено іншим користувачем. Оновіть дані'); list[i] = { ...list[i], ...vals }; return list; });
    if (await set(next)) showUndo('Класифікацію змінено', () => set(prev));
}
document.addEventListener('click', (e) => {
    if (!e.target.closest('#qeMenu')) document.getElementById('qeMenu').classList.add('hidden');
    if (!e.target.closest('#viewsMenu, #viewsBtn')) document.getElementById('viewsMenu').classList.add('hidden');
});

// ---- розкриття рядка ----
function toggleExpand(e, k) { e.stopPropagation(); if (expanded.has(k)) expanded.delete(k); else expanded.add(k); renderContracts(); }
function expRow(c) {
    const k = keyOf(c), idx = contracts.indexOf(c), ads = adOf(c), tks = tasksOf(c), fl = contractFiles.filter(f => f.key === k);
    const sec = (t, inner) => `<div><p class="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-1.5">${t}</p>${inner}</div>`;
    const tr = document.createElement('tr'); tr.className = 'exp-row';
    tr.innerHTML = `<td colspan="8" class="px-6 py-3 text-sm" style="background:#f8fafc"><div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        ${sec('Додаткові угоди', ads.length ? ads.map(a => `<p class="tnum text-slate-700">ДУ ${a.number ? '№ ' + escapeHtml(a.number) : ''} від ${escapeHtml(fmtD(a.date))}: ${parseFloat(a.delta) ? (parseFloat(a.delta) > 0 ? '+' : '') + money(a.delta) + ' грн' : ''}${a.newEndDate ? ' · до ' + escapeHtml(fmtD(a.newEndDate)) : ''}</p>`).join('') : '<p class="text-slate-500 italic">Немає</p>')}
        ${sec('Завдання', tks.length ? tks.map(t => `<p class="${t.done ? 'line-through text-slate-500' : taskOverdue(t) ? 'text-rose-600 font-semibold' : 'text-slate-700'}">${escapeHtml(t.title)}${t.due ? ' <span class="tnum text-xs">(до ' + escapeHtml(fmtD(t.due)) + ')</span>' : ''}</p>`).join('') : '<p class="text-slate-500 italic">Немає</p>')}
        ${sec('Файли та примітка', (fl.length ? fl.map(f => `<a href="${escapeHtml(safeUrl(f.url))}" target="_blank" rel="noopener noreferrer" class="block text-sky-700 hover:underline truncate"><i class="fa-solid fa-file mr-1.5"></i>${escapeHtml(f.name)}</a>`).join('') : '<p class="text-slate-500 italic">Файлів немає</p>') + (c.notes ? `<p class="text-slate-600 mt-2">${escapeHtml(c.notes)}</p>` : ''))}
        </div><button type="button" onclick="openCard(${idx})" class="mt-3 text-xs font-bold text-emerald-700 hover:underline"><i class="fa-solid fa-up-right-from-square mr-1"></i>Відкрити повну картку</button></td>`;
    return tr;
}
