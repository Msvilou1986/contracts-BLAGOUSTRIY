// ===== Довідники: контрагенти, КЕКВ, ТПКВКМБ, ДК, підрозділи, відповідальні, кошторис, параметри =====
let dirModalType = 'cp', dirRows = [], budRows = [], dirTab = 'set', dirSearch = '', dirEditId = null, dirDupOpen = false, dirCheckOpen = false, dirShowArch = false, dupCache = [], budYear = String(new Date().getFullYear());
const DIR_CFG = {
    cp: { title: 'Контрагенти', byName: true }, kekv: { title: 'Коди КЕКВ', field: 'kekv' }, tpk: { title: 'Класифікатор ТПКВКМБ', field: 'tpkvkmb' },
    dk: { title: 'Коди ДК', field: 'dkCode' }, dept: { title: 'Підрозділи', byName: true, field: 'dept' }, resp: { title: 'Відповідальні', byName: true, field: 'owner' }
};
const normDir = x => ({ id: String(x.id || 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), type: DIR_CFG[String(x.type)] ? String(x.type) : 'cp', code: String(x.code ?? '').trim(), name: String(x.name ?? '').trim(), extra: String(x.extra ?? '') });
const sigDir = x => [x.id, x.type, x.code, x.name, x.extra].join('|');
const exOf = r => { try { return JSON.parse(r.extra || '{}') || {}; } catch (e) { return {}; } };
const isArch = r => !!exOf(r).arch;
const dirOf = t => dirRows.filter(x => x.type === t);
const TP = { kekv: 'kekv', tpkvkmb: 'tpk', dk: 'dk' };
const dirName = (t, code) => { const r = dirRows.find(x => x.type === t && x.code === String(code || '').trim()); return r ? r.name : (t === 'dk' || t === 'kekv' || t === 'tpk' ? clsName(t, code) : ''); };
const dirLabel = (t, code) => code + (dirName(t, code) ? ' — ' + dirName(t, code) : '');
const anLabel = (kind, l) => TP[kind] && dirName(TP[kind], l) ? `${l} · ${dirName(TP[kind], l)}` : l;
const nameLine = (t, code) => dirName(t, code) ? `<p class="text-xs text-slate-500 mt-0.5">${escapeHtml(dirName(t, code))}</p>` : '';
const CP_STOP = new Set(['тов', 'тзов', 'фоп', 'пп', 'прат', 'пат', 'ат', 'кп', 'дп', 'тд', 'товариство', 'з', 'обмеженою', 'відповідальністю', 'приватне', 'підприємство', 'фізична', 'особа', 'підприємець', 'комунальне', 'державне']);
const cpKey = name => {
    const t = String(name || '').toLowerCase().replace(/[«»"'`’“”.,()\-–—_/\\]/g, ' ').split(/\s+/).filter(w => w && !CP_STOP.has(w));
    return t.length ? t.sort().join(' ') : String(name || '').trim().toLowerCase();
};
const dirMatch = name => { const k = cpKey(name); return k ? dirOf('cp').find(x => cpKey(x.name) === k) : null; };
const cpMeta = name => {
    const r = dirMatch(name); if (!r || !r.code) return '';
    return ` <span class="text-xs text-slate-300 tnum">· ЄДРПОУ ${escapeHtml(r.code)}</span> <a href="https://opendatabot.ua/c/${encodeURIComponent(r.code)}" target="_blank" rel="noopener noreferrer" class="text-xs text-emerald-300 hover:underline">перевірити</a>`;
};
const DIR_TABS = [['set', 'Параметри'], ['dept', 'Підрозділи'], ['resp', 'Відповідальні'], ['kekv', 'КЕКВ'], ['tpk', 'ТПКВКМБ'], ['dk', 'Коди ДК'], ['maint', 'Обслуговування']];

// ---- кошторис ----
const normBud = x => ({ id: String(x.id || 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), year: String(x.year ?? '').trim().slice(0, 4), kind: String(x.kind) === 'tpk' ? 'tpk' : 'kekv', code: String(x.code ?? '').trim(), amount: String(parseFloat(x.amount) || 0) });
const sigBud = x => [x.id, x.year, x.kind, x.code, x.amount].join('|');
const effOf = c => { const p = parseFloat(c.planAmount) || 0; return p > 0 ? p + dPart(c) * (1 + VAT_RATE) : c.amount * (1 + VAT_RATE); };
const budField = kind => kind === 'kekv' ? 'kekv' : 'tpkvkmb';
const usedBy = (kind, code, year, exceptKey) => contracts.filter(c => c.status !== 'Розірвано' && String(c.startDate).slice(0, 4) === String(year) && c[budField(kind)] === code && keyOf(c) !== exceptKey).reduce((s, c) => s + effOf(c), 0);
const budgetOver = year => budRows.filter(b => b.year === String(year) && parseFloat(b.amount) > 0 && usedBy(b.kind, b.code, b.year) > parseFloat(b.amount) + 0.005);
function budgetCheck(d, origKey, formDelta) {
    const year = String(d.startDate).slice(0, 4), p = parseFloat(d.planAmount) || 0, own = (p > 0 ? p : d.amount * (1 + VAT_RATE)) + formDelta * (1 + VAT_RATE), msgs = [];
    [['kekv', d.kekv], ['tpk', d.tpkvkmb]].forEach(([kind, code]) => {
        const b = code && budRows.find(x => x.year === year && x.kind === kind && x.code === code);
        if (!b || !(parseFloat(b.amount) > 0)) return;
        const rest = parseFloat(b.amount) - usedBy(kind, code, year, origKey);
        if (own > rest + 0.005) msgs.push(`${kind === 'kekv' ? 'КЕКВ' : 'ТПКВКМБ'} ${code} (${year}): залишок асигнувань ${money(rest)} грн, договір ${money(own)} грн`);
    });
    return msgs;
}
function openBudget() { showView('budget'); }
function renderBudgetPage() {
    const box = document.getElementById('budgetBody'); if (!box) return;
    renderBudget(box);
    if (EXTRA_SUPPORT.budget === false) box.insertAdjacentHTML('afterbegin', '<div class="bg-amber-50 border border-amber-200 text-amber-900 text-sm rounded-xl p-4 mb-4"><p class="font-bold"><i class="fa-solid fa-plug-circle-exclamation"></i> Кошторис ще не підключено</p><p>Замініть код у Google Script на файл <b>apps-script-full.gs</b> і опублікуйте нову версію.</p></div>');
}
function renderBudget(box) {
    const years = [...new Set([...contracts.map(c => String(c.startDate).slice(0, 4)), ...budRows.map(b => b.year), String(new Date().getFullYear())].filter(Boolean))].sort().reverse();
    if (!years.includes(budYear)) budYear = years[0];
    const ib = 'text-slate-500 hover:text-emerald-600 p-1.5 rounded-lg hover:bg-emerald-50 transition';
    const sect = (kind, title) => {
        const used = {}; contracts.filter(c => c.status !== 'Розірвано' && String(c.startDate).slice(0, 4) === budYear && c[budField(kind)]).forEach(c => { used[c[budField(kind)]] = (used[c[budField(kind)]] || 0) + effOf(c); });
        const bud = {}; budRows.filter(b => b.year === budYear && b.kind === kind).forEach(b => { bud[b.code] = b; });
        const codes = [...new Set([...Object.keys(used), ...Object.keys(bud)])].sort((a, b) => a.localeCompare(b, 'uk', { numeric: true }));
        const tA = codes.reduce((s, c) => s + (bud[c] ? parseFloat(bud[c].amount) : 0), 0), tU = codes.reduce((s, c) => s + (used[c] || 0), 0);
        return `<section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-x-auto"><h3 class="text-sm font-extrabold text-slate-800 p-4 pb-2">${title}, ${budYear}</h3>` + (codes.length ? `<table class="w-full text-sm"><thead><tr class="text-left text-xs uppercase text-slate-500 bg-slate-50"><th class="p-3">Код</th><th class="p-3 text-right">Асигнування</th><th class="p-3 text-right">Використано</th><th class="p-3 text-right">Залишок</th><th class="p-3 w-40">Виконання</th><th class="p-3"></th></tr></thead><tbody>${codes.map(code => {
            const b = bud[code], a = b ? parseFloat(b.amount) : 0, u = used[code] || 0, pct = a > 0 ? u / a : 0, nm = dirName(kind, code);
            return `<tr class="border-t border-slate-100"><td class="p-3 font-semibold text-slate-800 tnum">${escapeHtml(code)}${nm ? `<span class="block text-xs font-normal text-slate-500">${escapeHtml(nm)}</span>` : ''}</td><td class="p-3 text-right tnum">${b ? money(a) : '<span class="text-slate-400">не задано</span>'}</td><td class="p-3 text-right tnum">${money(u)}</td><td class="p-3 text-right tnum ${b && a - u < 0 ? 'text-rose-600 font-bold' : ''}">${b ? money(a - u) : '—'}</td>
                <td class="p-3">${b && a > 0 ? `<div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full rounded-full ${pct > 1 ? 'bg-rose-500' : pct >= WARN_RATIO ? 'bg-amber-500' : 'bg-emerald-500'}" style="width:${Math.min(100, pct * 100)}%"></div></div><span class="text-xs tnum ${pct > 1 ? 'text-rose-600 font-bold' : 'text-slate-500'}">${Math.round(pct * 100)}%</span>` : ''}</td>
                <td class="p-3 text-right whitespace-nowrap">${b ? `<button type="button" data-b="edit" data-id="${escapeHtml(b.id)}" aria-label="Змінити" class="${ib}"><i class="fa-solid fa-pen-to-square"></i></button><button type="button" data-b="del" data-id="${escapeHtml(b.id)}" aria-label="Видалити" class="${ib.replace(/emerald/g, 'rose')}"><i class="fa-solid fa-trash"></i></button>` : `<button type="button" data-b="new" data-kind="${kind}" data-code="${escapeHtml(code)}" class="text-xs font-bold text-emerald-700 hover:underline">Задати</button>`}</td></tr>`;
        }).join('')}<tr class="border-t-2 border-slate-200 bg-slate-50 font-bold text-xs"><td class="p-3">Разом</td><td class="p-3 text-right tnum">${money(tA)}</td><td class="p-3 text-right tnum">${money(tU)}</td><td class="p-3 text-right tnum">${money(tA - tU)}</td><td></td><td></td></tr></tbody></table>` : '<p class="p-4 pt-0 text-sm text-slate-500 italic">Немає договорів і асигнувань за цей рік</p>') + '</section>';
    };
    box.innerHTML = `<div class="flex flex-wrap items-center gap-3 mb-4"><label class="text-xs font-bold uppercase text-slate-500" for="budYearSel">Рік</label><select id="budYearSel" onchange="budYear = this.value; renderBudgetPage()" class="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white outline-none focus:border-emerald-500">${years.map(y => `<option ${y === budYear ? 'selected' : ''}>${y}</option>`).join('')}</select>
        <button type="button" onclick="openBudModal()" class="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 rounded-xl transition"><i class="fa-solid fa-plus mr-1.5"></i>Задати асигнування</button>
        <p class="text-xs text-slate-500">«Використано» = договори року за датою початку (без розірваних): сума за планом з ПДВ, а якщо плану немає, то сума з ПДВ, з урахуванням додаткових угод.</p></div><div class="space-y-4">${sect('kekv', 'Асигнування за КЕКВ')}${sect('tpk', 'Асигнування за ТПКВКМБ')}</div>`;
}
function openBudModal(kind, code, b) {
    document.getElementById('budForm').reset(); document.getElementById('budId').value = b ? b.id : '';
    document.getElementById('budYearIn').value = b ? b.year : budYear; document.getElementById('budKind').value = b ? b.kind : (kind || 'kekv');
    document.getElementById('budCode').value = b ? b.code : (code || ''); document.getElementById('budAmount').value = b ? b.amount : '';
    document.getElementById('budCodes').innerHTML = [...new Set([...dirOf('kekv'), ...dirOf('tpk')].map(r => r.code))].map(v => `<option value="${escapeHtml(v)}">`).join('');
    showM('budModal'); document.getElementById(b || code ? 'budAmount' : 'budCode').focus();
}
document.getElementById('budForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const it = normBud({ id: document.getElementById('budId').value, year: document.getElementById('budYearIn').value, kind: document.getElementById('budKind').value, code: document.getElementById('budCode').value, amount: document.getElementById('budAmount').value });
    if (!/^\d{4}$/.test(it.year) || !it.code || !(parseFloat(it.amount) >= 0)) { showToast('Перевірте рік, код та суму', 'error'); return; }
    const r = await mutateExtra('budget', normBud, sigBud, l => { const i = l.findIndex(x => x.id === it.id || (x.year === it.year && x.kind === it.kind && x.code === it.code)); if (i >= 0) l[i] = { ...it, id: l[i].id }; else l.push(it); return l; }, 'Асигнування збережено');
    if (r) { budRows = r; budYear = it.year; saveCache(); refreshAll(); hideM('budModal'); }
});

// ---- довідники ----
function setDirTab(t) { dirTab = t; dirSearch = ''; document.getElementById('dirSearch').value = ''; dirDupOpen = false; dirCheckOpen = false; renderDirectories(); }
function cpGroups() {
    const m = new Map();
    const add = (name, isContract) => {
        if (!name) return; const k = cpKey(name), g = m.get(k) || { variants: new Map() }, v = g.variants.get(name) || { n: 0 };
        if (isContract) v.n++; g.variants.set(name, v); m.set(k, g);
    };
    contracts.forEach(c => add(c.counterparty, true)); contacts.forEach(p => add(p.company, false)); dirOf('cp').forEach(r => add(r.name, false));
    return [...m.values()].filter(g => g.variants.size > 1).map(g => ({ variants: [...g.variants.entries()].map(([name, v]) => ({ name, n: v.n })) }));
}
function dirStats(t) {
    const s = {}, cfg = DIR_CFG[t];
    contracts.forEach(c => { const v = t === 'cp' ? cpKey(c.counterparty) : c[cfg.field]; if (!v) return; const o = s[v] || (s[v] = { n: 0, sum: 0 }); o.n++; o.sum += c.amount; });
    return s;
}
function missingFor(t) {
    const cfg = DIR_CFG[t], have = new Set(dirOf(t).map(r => t === 'cp' ? cpKey(r.name) : cfg.byName ? r.name : r.code)), m = new Map();
    if (t === 'dk' || t === 'kekv' || t === 'tpk') clsList(t).forEach(([c]) => have.add(c));
    const src = t === 'cp' ? [...contracts.map(c => c.counterparty), ...contacts.map(p => p.company)] : contracts.map(c => c[cfg.field]);
    src.forEach(v => { if (!v) return; const k = t === 'cp' ? cpKey(v) : v; if (!have.has(k)) { const o = m.get(k) || { value: v, n: 0 }; o.n++; m.set(k, o); } });
    return [...m.values()].sort((a, b) => b.n - a.n);
}
async function addMissing(t) {
    const list = missingFor(t); if (!list.length) return;
    if (confirm(`Додати до довідника «${DIR_CFG[t].title}» значень: ${list.length}?`)) await saveDir(l => { list.forEach(x => l.push(normDir(DIR_CFG[t].byName ? { type: t, name: x.value } : { type: t, code: x.value }))); return l; }, 'Довідник доповнено');
}
const addMissingCp = () => addMissing('cp');
function renderDirectories() {
    const box = document.getElementById('dirBody'); if (!box) return;
    document.getElementById('dirTabs').innerHTML = DIR_TABS.map(([k, n]) => `<button type="button" onclick="setDirTab('${k}')" class="px-3.5 py-2 text-sm font-bold rounded-xl transition ${k === dirTab ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}">${n}</button>`).join('');
    document.getElementById('dirWarn').classList.toggle('hidden', !(EXTRA_SUPPORT.directory === false || EXTRA_SUPPORT.settings === false || EXTRA_SUPPORT.budget === false));
    const lt = document.getElementById('limitText'); if (lt) lt.textContent = LIMIT_THRESHOLD.toLocaleString('uk-UA', { minimumFractionDigits: 2 });
    const cfg = DIR_CFG[dirTab], isList = !!cfg;
    document.getElementById('dirToolbar').classList.toggle('hidden', !isList);
    document.getElementById('dirBtnDup').classList.toggle('hidden', dirTab !== 'cp');
    document.getElementById('dirBtnBulk').classList.toggle('hidden', !isList || cfg.byName);
    document.getElementById('dirBtnMissing').classList.add('hidden');
    if (dirTab === 'set') { renderSettingsForm(box); return; }
    if (dirTab === 'maint') { renderMaintenance(box); return; }
    const q = dirSearch.toLowerCase().trim(); let html = '';
    if (dirCheckOpen) html += checkPanelHtml();
    const stats = dirStats(dirTab), ib = 'text-slate-500 hover:text-emerald-600 p-1.5 rounded-lg hover:bg-emerald-50 transition', byName = !!cfg.byName;
    const rows = dirOf(dirTab).filter(r => (dirShowArch || !isArch(r)) && (!q || (r.code + ' ' + r.name).toLowerCase().includes(q))).sort((a, b) => byName ? a.name.localeCompare(b.name, 'uk') : a.code.localeCompare(b.code, 'uk', { numeric: true }));
    const head = (dirTab === 'cp' ? ['Назва', 'ЄДРПОУ / РНОКПП'] : byName ? ['Назва'] : ['Код', 'Назва']).map(h => `<th class="p-3">${h}</th>`).join('');
    html += rows.length ? `<div class="bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-x-auto"><table class="w-full text-sm"><thead><tr class="text-left text-xs uppercase text-slate-500 bg-slate-50">${head}<th class="p-3 text-right">Договорів</th><th class="p-3 text-right">Сума, грн</th><th class="p-3"></th></tr></thead><tbody>${rows.map(r => {
        const s = stats[dirTab === 'cp' ? cpKey(r.name) : byName ? r.name : r.code] || { n: 0, sum: 0 }, tags = (s.n ? '' : ' <span class="text-xs font-semibold text-slate-400">не використовується</span>') + (isArch(r) ? ' <span class="text-xs font-semibold text-amber-600">архів</span>' : '');
        const first = dirTab === 'cp' ? `<button type="button" data-d="card" data-id="${escapeHtml(r.id)}" class="font-semibold text-slate-800 hover:text-emerald-700 hover:underline text-left">${escapeHtml(r.name)}</button>${tags}` : `<span class="font-semibold text-slate-800">${escapeHtml(byName ? r.name : r.code)}</span>${tags}`;
        const second = dirTab === 'cp' ? (r.code ? `${escapeHtml(r.code)} <a href="https://opendatabot.ua/c/${encodeURIComponent(r.code)}" target="_blank" rel="noopener noreferrer" class="text-xs text-sky-700 hover:underline ml-1">перевірити</a>` : '<span class="text-slate-400">—</span>') : byName ? null : escapeHtml(r.name);
        return `<tr class="border-t border-slate-100 ${isArch(r) ? 'opacity-60' : ''}"><td class="p-3">${first}</td>${second === null ? '' : `<td class="p-3 text-slate-600 tnum">${second}</td>`}<td class="p-3 text-right tnum">${s.n}</td><td class="p-3 text-right tnum">${money(s.sum)}</td><td class="p-3 text-right whitespace-nowrap"><button type="button" data-d="edit" data-id="${escapeHtml(r.id)}" aria-label="Редагувати" class="${ib}"><i class="fa-solid fa-pen-to-square"></i></button><button type="button" data-d="del" data-id="${escapeHtml(r.id)}" aria-label="Видалити" class="${ib.replace(/emerald/g, 'rose')}"><i class="fa-solid fa-trash"></i></button></td></tr>`;
    }).join('')}</tbody></table></div>` : `<div class="p-12 text-center text-slate-500"><i class="fa-regular fa-folder-open text-5xl mb-3 text-slate-300"></i><p class="font-medium">${cfg.title}: записів ще немає</p></div>`;
    box.innerHTML = html;
}
document.getElementById('dirBody').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-d]'); if (!b) return;
    const r = dirRows.find(x => x.id === b.dataset.id); if (!r) return;
    if (b.dataset.d === 'card') openCpCard(r.id);
    else if (b.dataset.d === 'edit') openDirModal(r);
    else {
        const cfg = DIR_CFG[r.type], n = (dirStats(r.type)[r.type === 'cp' ? cpKey(r.name) : cfg.byName ? r.name : r.code] || { n: 0 }).n;
        if (confirm(n ? `«${r.name || r.code}» використовується в договорах: ${n}. Договори не зміняться, але запис зникне зі списків і підказок. Краще позначити його «в архіві» через редагування. Видалити остаточно?` : `Видалити «${r.name || r.code}» з довідника?`)) saveDir(l => l.filter(x => x.id !== r.id), 'Запис видалено');
    }
});
async function saveDir(fn, msg) {
    const r = await mutateExtra('directory', normDir, sigDir, fn, msg);
    if (r) { dirRows = r; saveCache(); refreshAll(); }
    return !!r;
}
const CP_FIELDS = [['addr', 'dirAddr'], ['iban', 'dirIban'], ['bank', 'dirBank'], ['ipn', 'dirIpn'], ['director', 'dirDirector'], ['phone', 'dirPhone'], ['email', 'dirEmail'], ['site', 'dirSite'], ['note', 'dirNote']];
function openDirModal(r, type) {
    dirModalType = r ? r.type : (type || dirTab);
    dirEditId = r ? r.id : null; document.getElementById('dirForm').reset();
    const cfg = DIR_CFG[dirModalType], cp = dirModalType === 'cp', byName = !!cfg.byName, ex = r ? exOf(r) : {};
    document.getElementById('dirTitle').textContent = (r ? 'Редагувати: ' : 'Додати: ') + cfg.title;
    document.getElementById('dirCodeWrap').classList.toggle('hidden', byName && !cp);
    document.getElementById('dirCodeLabel').textContent = cp ? 'ЄДРПОУ / РНОКПП (необов’язково)' : 'Код *';
    document.getElementById('dirNameLabel').textContent = (byName ? 'Назва *' : 'Назва (необов’язково)');
    document.getElementById('dirCode').required = !byName; document.getElementById('dirName').required = byName;
    document.getElementById('dirCode').value = r ? r.code : ''; document.getElementById('dirName').value = r ? r.name : '';
    document.getElementById('dirCpExtra').classList.toggle('hidden', !cp);
    CP_FIELDS.forEach(([k, id]) => { document.getElementById(id).value = ex[k] || ''; }); document.getElementById('dirVat').checked = !!ex.vat; document.getElementById('dirArch').checked = !!ex.arch;
    showM('dirModal'); document.getElementById(byName ? 'dirName' : 'dirCode').focus();
}
document.getElementById('dirForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = document.getElementById('dirCode').value.trim(), name = document.getElementById('dirName').value.trim(), cfg = DIR_CFG[dirModalType], cp = dirModalType === 'cp', byName = !!cfg.byName;
    if (cp && code && !/^(\d{8}|\d{10})$/.test(code)) { showToast('ЄДРПОУ має містити 8 цифр (РНОКПП 10 цифр)', 'error'); return; }
    if (!byName && !/^[\d-]{3,12}$/.test(code)) { showToast('Код має складатися з цифр', 'error'); return; }
    const ex = {}; if (cp) { CP_FIELDS.forEach(([k, id]) => { const v = document.getElementById(id).value.trim(); if (v) ex[k] = k === 'iban' ? v.replace(/\s+/g, '').toUpperCase() : v; }); if (document.getElementById('dirVat').checked) ex.vat = 1; if (ex.iban && !/^UA\d{27}$/.test(ex.iban)) { showToast('IBAN має вигляд UA + 27 цифр', 'error'); return; } }
    if (document.getElementById('dirArch').checked) ex.arch = 1;
    if (dirOf(dirModalType).some(x => x.id !== dirEditId && (cp ? cpKey(x.name) === cpKey(name) : byName ? x.name === name : x.code === code))) { showToast('Такий запис уже є в довіднику', 'error'); return; }
    if (await saveDir(l => { const it = normDir({ id: dirEditId || '', type: dirModalType, code, name, extra: Object.keys(ex).length ? JSON.stringify(ex) : '' }), i = l.findIndex(x => x.id === dirEditId); if (i >= 0) l[i] = it; else l.push(it); return l; }, 'Довідник збережено')) hideM('dirModal');
});
function openCpCard(id) { const r = dirRows.find(x => x.id === id); if (r) showCpCard(r); }
function openCpCardFor(name) { showCpCard(dirMatch(name) || { id: '', type: 'cp', name, code: '', extra: '' }); }
function editCpRequisites(name) { const r = dirMatch(name); openDirModal(r || null, 'cp'); if (!r) document.getElementById('dirName').value = name; }
function showCpCard(r) {
    const ex = exOf(r), k = cpKey(r.name), cs = contracts.filter(c => cpKey(c.counterparty) === k).sort((a, b) => String(b.startDate).localeCompare(String(a.startDate))), ps = contacts.filter(p => cpKey(p.company) === k);
    const row = (t, v) => v ? `<div class="flex gap-3 text-sm"><span class="w-32 shrink-0 text-xs font-bold uppercase text-slate-500 pt-0.5">${t}</span><span class="min-w-0 break-words text-slate-800">${v}</span></div>` : '';
    const total = cs.reduce((a, c) => a + c.amount, 0), byYear = {}; cs.forEach(c => { const y = String(c.startDate).slice(0, 4); byYear[y] = (byYear[y] || 0) + c.amount; });
    document.getElementById('cpCardBody').innerHTML = `<div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-100"><div class="min-w-0"><h2 class="text-lg font-extrabold text-slate-800 break-words">${escapeHtml(r.name)}</h2>${isArch(r) ? '<p class="text-xs font-semibold text-amber-600">в архіві</p>' : ''}</div><button type="button" onclick="hideM('cpCardModal')" aria-label="Закрити" class="text-slate-500 hover:text-slate-800 p-2 text-xl"><i class="fa-solid fa-xmark"></i></button></div>
        <div class="space-y-1.5 py-3">${row('ЄДРПОУ / РНОКПП', r.code ? `${escapeHtml(r.code)} <a href="https://opendatabot.ua/c/${encodeURIComponent(r.code)}" target="_blank" rel="noopener noreferrer" class="text-xs text-sky-700 hover:underline ml-1">перевірити</a>` : '')}${row('Адреса', escapeHtml(ex.addr || ''))}${row('IBAN', ex.iban ? `<span class="tnum">${escapeHtml(ex.iban)}</span>` : '')}${row('Банк', escapeHtml(ex.bank || ''))}${row('ІПН', escapeHtml(ex.ipn || ''))}${row('Платник ПДВ', ex.vat ? 'так' : '')}${row('Керівник', escapeHtml(ex.director || ''))}${row('Телефон', ex.phone ? `<a href="tel:${escapeHtml(ex.phone.replace(/[^\d+]/g, ''))}" class="text-sky-700 hover:underline">${escapeHtml(ex.phone)}</a>` : '')}${row('E-mail', /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(ex.email || '') ? `<a href="mailto:${escapeHtml(ex.email)}" class="text-sky-700 hover:underline">${escapeHtml(ex.email)}</a>` : escapeHtml(ex.email || ''))}${row('Сайт', safeUrl(ex.site) ? `<a href="${escapeHtml(safeUrl(ex.site))}" target="_blank" rel="noopener noreferrer" class="text-sky-700 hover:underline">${escapeHtml(ex.site)}</a>` : escapeHtml(ex.site || ''))}${row('Примітка', escapeHtml(ex.note || ''))}
        ${!r.code && !Object.keys(ex).length ? '<p class="text-sm text-slate-500 italic">Реквізити ще не заповнено. Натисніть «Редагувати».</p>' : ''}</div>
        <div class="py-3 border-t border-slate-100"><p class="text-xs font-extrabold uppercase text-slate-500 mb-2">Контактні особи (${ps.length})</p>${ps.length ? ps.map(p => `<p class="text-sm text-slate-700"><b>${escapeHtml(p.person)}</b>${p.position ? ' · ' + escapeHtml(p.position) : ''}${p.phone ? ' · ' + escapeHtml(p.phone) : ''}${p.email ? ' · ' + escapeHtml(p.email) : ''}</p>`).join('') : '<p class="text-sm text-slate-500 italic">Немає</p>'}</div>
        <div class="py-3 border-t border-slate-100"><p class="text-xs font-extrabold uppercase text-slate-500 mb-2">Договори: ${cs.length}, на суму ${money(total)} грн${Object.keys(byYear).length ? ' (' + Object.entries(byYear).sort().map(([y, v]) => `${y}: ${money(v)}`).join('; ') + ')' : ''}</p>
        ${cs.slice(0, 12).map(c => `<button type="button" onclick="hideM('cpCardModal'); showView('contracts'); openCard(${contracts.indexOf(c)})" class="w-full flex justify-between gap-3 text-left text-sm py-1.5 border-t border-slate-100 first:border-0 hover:bg-slate-50"><span class="truncate">№ ${escapeHtml(c.number || 'б/н')} · ${escapeHtml(fmtD(c.startDate))} → ${escapeHtml(fmtD(c.endDate))} · ${escapeHtml(c.status)}</span><span class="tnum shrink-0">${money(c.amount)}</span></button>`).join('')}${cs.length > 12 ? `<p class="text-xs text-slate-500 mt-1">… і ще ${cs.length - 12}</p>` : ''}</div>
        <div class="flex flex-wrap gap-2 pt-3 border-t border-slate-100"><button type="button" data-n="${escapeHtml(r.name)}" onclick="hideM('cpCardModal'); editCpRequisites(this.dataset.n)" class="text-sm font-bold px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition"><i class="fa-solid fa-pen-to-square mr-1.5"></i>Редагувати</button><button type="button" data-v="${escapeHtml(r.name)}" onclick="hideM('cpCardModal'); anFilter('cp', this.dataset.v)" class="text-sm font-bold px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 transition">Відкрити договори в таблиці</button></div>`;
    showM('cpCardModal');
}
function openDirBulk() { document.getElementById('dirBulkText').value = ''; showM('dirBulkModal'); }
document.getElementById('dirBulkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const items = document.getElementById('dirBulkText').value.split('\n').map(l => l.match(/^\s*([\d-]{3,12})\s*[-–—:.;\t ]\s*(.+?)\s*$/)).filter(Boolean).map(m => ({ code: m[1], name: m[2] }));
    if (!items.length) { showToast('Не знайдено жодного рядка у форматі «код назва»', 'error'); return; }
    if (await saveDir(l => { items.forEach(it => { const i = l.findIndex(x => x.type === dirTab && x.code === it.code); if (i >= 0) l[i] = { ...l[i], name: it.name }; else l.push(normDir({ type: dirTab, code: it.code, name: it.name })); }); return l; }, `Імпортовано рядків: ${items.length}`)) hideM('dirBulkModal');
});
async function mergeGroup(i) {
    const g = dupCache[i], sel = document.querySelector(`input[name="dupg-${i}"]:checked`); if (!g || !sel) return;
    const canonical = sel.value, variants = new Set(g.variants.map(v => v.name));
    if (!confirm(`Об’єднати назви в «${canonical}»? Договори, контакти, файли, додаткові угоди та завдання буде переведено на цю назву.`)) return;
    const map = {};
    const ok = await mutate(list => {
        list.forEach(c => { if (variants.has(c.counterparty) && c.counterparty !== canonical) { const o = keyOf(c); c.counterparty = canonical; map[o] = keyOf(c); } });
        const count = {}; list.forEach(c => { const k = keyOf(c); count[k] = (count[k] || 0) + 1; });
        if (Object.values(map).some(k => count[k] > 1)) throw new Error('Після об’єднання два договори матимуть однаковий ключ (номер, контрагент, дата початку, код ДК). Спершу виправте дублікати');
        return list;
    });
    if (!ok) return;
    if (Object.keys(map).length) await rekeyAll(map);
    if (contactsSupported && contacts.some(p => variants.has(p.company) && p.company !== canonical)) await mutateContacts(l => l.map(p => variants.has(p.company) ? { ...p, company: canonical } : p));
    if (EXTRA_SUPPORT.directory) await saveDir(l => {
        const old = l.find(r => r.type === 'cp' && variants.has(r.name) && (r.code || r.extra)), keep = l.filter(r => r.type !== 'cp' || !variants.has(r.name));
        const cur = l.find(r => r.type === 'cp' && r.name === canonical);
        keep.push(normDir({ type: 'cp', name: canonical, code: (cur && cur.code) || (old && old.code) || '', extra: (cur && cur.extra) || (old && old.extra) || '' }));
        return keep;
    }, 'Назви об’єднано');
    refreshAll();
}
function renderSettingsForm(box) {
    box.innerHTML = `<div class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 max-w-xl space-y-4">
        <h3 class="text-sm font-extrabold text-slate-800">Параметри розрахунку лімітів</h3>
        <div><label for="setLimit" class="block text-xs font-bold text-slate-600 mb-1.5 uppercase">Поріг ліміту за кодом ДК, грн</label><input id="setLimit" type="number" min="1" step="0.01" value="${settings.limit}" class="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-emerald-500"></div>
        <div class="grid grid-cols-2 gap-3"><div><label for="setVat" class="block text-xs font-bold text-slate-600 mb-1.5 uppercase">Ставка ПДВ, %</label><input id="setVat" type="number" min="0" max="100" step="0.01" value="${settings.vat}" class="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-emerald-500"></div>
        <div><label for="setWarn" class="block text-xs font-bold text-slate-600 mb-1.5 uppercase">Попереджати від, % ліміту</label><input id="setWarn" type="number" min="1" max="100" step="1" value="${settings.warn}" class="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-emerald-500"></div></div>
        <p class="text-xs text-slate-500">Параметри зберігаються в таблиці й діють для всіх користувачів: ліміти, кольорові позначки, аналітика, кошторис та перевірка при введенні договору. Актуальні значення звіряйте з чинними нормами.</p>
        <button type="button" onclick="saveSettings()" class="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition"><i class="fa-solid fa-save mr-1.5"></i>Зберегти</button></div>`;
}
async function saveSettings() {
    const v = id => parseFloat(document.getElementById(id).value);
    const limit = v('setLimit'), vat = v('setVat'), warn = v('setWarn');
    if (!(limit > 0) || !(vat >= 0 && vat <= 100) || !(warn > 0 && warn <= 100)) { showToast('Перевірте значення параметрів', 'error'); return; }
    const r = await mutateExtra('settings', normSet, sigSet, () => [['limit', limit], ['vat', vat], ['warn', warn]].map(([id, value]) => ({ id, value: String(value) })), 'Параметри збережено та підтверджено');
    if (r) { settings = { limit, vat, warn }; applySettings(); saveCache(); refreshAll(); }
}
function populateExtraFilters() {
    [['filterKekv', 'kekv', 'Усі КЕКВ', 'kekvList', 'kekv'], ['filterTpkvkmb', 'tpkvkmb', 'Усі ТПКВКМБ', 'tpkvList', 'tpk'], ['filterDept', 'dept', 'Усі підрозділи', 'deptList', 'dept'], ['filterOwner', 'owner', 'Усі відповідальні', 'ownerList', 'resp']].forEach(([id, k, label, dl, t]) => {
        const el = document.getElementById(id), cur = el.value, byName = !!DIR_CFG[t].byName;
        const vals = [...new Set(contracts.map(c => c[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'uk', { numeric: true }));
        el.innerHTML = `<option value="Усі">${label}</option>` + vals.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(byName ? v : dirLabel(t, v))}</option>`).join('');
        el.value = vals.includes(cur) ? cur : 'Усі';
        const all = [...new Set([...vals, ...dirOf(t).filter(r => !isArch(r)).map(r => byName ? r.name : r.code)])].sort((a, b) => a.localeCompare(b, 'uk', { numeric: true }));
        document.getElementById(dl).innerHTML = all.map(v => `<option value="${escapeHtml(v)}">${byName ? '' : escapeHtml(dirName(t, v))}</option>`).join('');
    });
}
document.getElementById('budgetBody').addEventListener('click', (e) => {
    const bb = e.target.closest('button[data-b]');
    if (bb) {
        if (bb.dataset.b === 'new') openBudModal(bb.dataset.kind, bb.dataset.code);
        else { const b = budRows.find(x => x.id === bb.dataset.id); if (!b) return; if (bb.dataset.b === 'edit') openBudModal(null, null, b); else if (confirm(`Видалити асигнування ${b.code} (${b.year})?`)) mutateExtra('budget', normBud, sigBud, l => l.filter(x => x.id !== b.id), 'Асигнування видалено').then(r => { if (r) { budRows = r; saveCache(); refreshAll(); } }); }
        return;
    }
});

function cpDupHtml() {
    let html = '';
        dupCache = cpGroups();
        html += `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4"><p class="text-sm font-bold text-amber-900 mb-2">Схожі назви контрагентів: ${dupCache.length}</p>` +
            (dupCache.length ? dupCache.map((g, i) => {
                const def = (dirOf('cp').find(r => g.variants.some(v => v.name === r.name)) || {}).name || g.variants.slice().sort((a, b) => b.n - a.n)[0].name;
                return `<div class="bg-white rounded-xl border border-amber-200 p-3 mb-2 text-sm"><p class="text-xs text-slate-500 mb-1">Оберіть правильну назву:</p>${g.variants.map(v => `<label class="flex items-center gap-2 py-0.5 cursor-pointer"><input type="radio" name="dupg-${i}" value="${escapeHtml(v.name)}" ${v.name === def ? 'checked' : ''}> <span class="font-semibold text-slate-700">${escapeHtml(v.name)}</span> <span class="text-xs text-slate-500">договорів: ${v.n}</span></label>`).join('')}<button type="button" onclick="mergeGroup(${i})" class="mt-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition"><i class="fa-solid fa-code-merge mr-1"></i>Об’єднати</button></div>`;
            }).join('') : '<p class="text-sm text-amber-900">Дублікатів не знайдено.</p>') + '</div>';
    return html;
}
function checkPanelHtml() {
    let html = '';
        const sects = Object.keys(DIR_CFG).map(t => [t, missingFor(t)]).filter(([, l]) => l.length);
        html += `<div class="bg-sky-50 border border-sky-200 rounded-2xl p-4 mb-4"><p class="text-sm font-bold text-sky-900 mb-2">Відповідність договорів і довідників</p>` + (sects.length ? sects.map(([t, l]) => `<div class="bg-white rounded-xl border border-sky-200 p-3 mb-2 text-sm"><div class="flex flex-wrap items-center justify-between gap-2"><p class="font-bold text-slate-800">${DIR_CFG[t].title}: немає в довіднику (${l.length})</p><button type="button" onclick="addMissing('${t}')" class="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition">Додати всі</button></div><p class="text-xs text-slate-600 mt-1.5">${l.slice(0, 12).map(x => `${escapeHtml(x.value)} <span class="text-slate-400">(${x.n})</span>`).join(' · ')}${l.length > 12 ? ' …' : ''}</p></div>`).join('') : '<p class="text-sm text-sky-900">Усі значення з договорів є в довідниках.</p>') + '</div>';
    return html;
}
function renderMaintenance(box) {
    box.innerHTML = checkPanelHtml() + `<div class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 max-w-2xl space-y-3">
        <h3 class="text-sm font-extrabold text-slate-800">Обслуговування</h3>
        <p class="text-sm text-slate-600">Перевірка відповідності вище показує значення з договорів, яких немає у довідниках (контрагенти, підрозділи, відповідальні та власні назви кодів). Класифікатори КЕКВ, ТПКВКМБ і ДК вбудовані в сайт, тому для них перевірка їх не вважає відсутніми.</p>
        <button type="button" onclick="cleanupOrphans()" class="text-sm font-semibold px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 transition"><i class="fa-solid fa-broom mr-1.5"></i>Очистити зайве</button>
        <p class="text-xs text-slate-500">Видаляє файли, додаткові угоди та завдання договорів, яких уже немає. Перед видаленням покаже список і попросить підтвердження.</p></div>`;
}
