// ===== Додаткові угоди, групування, аналітика =====
let addenda = [], addendaSupported = null, adMap = {}, groupBy = '', anNoTerminated = true;
const normAd = a => ({ id: String(a.id || 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), key: String(a.key || ''), number: String(a.number || '').trim(), date: String(a.date || '').slice(0, 10), delta: String(parseFloat(a.delta) || 0), newEndDate: String(a.newEndDate || '').slice(0, 10), note: String(a.note || '').trim() });
const adSig = a => [a.id, a.key, a.number, a.date, a.delta, a.newEndDate, a.note].join('|');
const dPart = c => c.baseAmount === undefined ? 0 : c.amount - c.baseAmount;
const adOf = c => (adMap[keyOf(c)] || []).slice().sort((a, b) => a.date.localeCompare(b.date));
const adBadge = c => c.adCount ? `<span class="shrink-0 text-xs font-bold bg-sky-100 text-sky-700 rounded px-1.5" title="Додаткових угод: ${c.adCount}. Початкова сума: ${money(c.baseAmount)} грн">ДУ</span>` : '';
function prepAddenda() {
    adMap = {}; addenda.forEach(a => { (adMap[a.key] = adMap[a.key] || []).push(a); });
    contracts.forEach(c => {
        if (c.baseAmount === undefined) { c.baseAmount = c.amount; c.baseEnd = c.endDate; }
        const l = adOf(c);
        c.amount = c.baseAmount + l.reduce((s, a) => s + (parseFloat(a.delta) || 0), 0);
        const e = l.filter(a => a.newEndDate).pop();
        c.endDate = e ? e.newEndDate : c.baseEnd; c.adCount = l.length;
    });
}
async function fetchAddenda() {
    const d = await (await fetch(GOOGLE_SCRIPT_URL + '?sheet=addenda', { cache: 'no-store' })).json();
    return d && Array.isArray(d.addenda) ? d.addenda.map(normAd) : null;
}
async function loadAddenda() {
    try { const l = await fetchAddenda(); addendaSupported = l !== null; if (l) { addenda = l; saveCache(); } } catch (e) {}
    refreshAll();
}
async function mutateAddenda(fn) {
    if (!addendaSupported) { showToast('Спочатку оновіть Google Script (файл apps-script-full.gs)', 'error'); return false; }
    if (busy) return false;
    busy = true; showLoading(true);
    try {
        const fresh = await fetchAddenda(); if (!fresh) throw new Error('Google Script не підтримує додаткові угоди');
        const next = fn(fresh).map(normAd);
        await postScript({ sheet: 'addenda', data: next });
        let chk = null, ok = false;
        for (let i = 0; i < 4 && !ok; i++) {
            await new Promise(r => setTimeout(r, 1200));
            chk = await fetchAddenda();
            ok = !!chk && chk.length === next.length && chk.every((a, k) => adSig(a) === adSig(next[k]));
        }
        if (chk) { addenda = chk; saveCache(); refreshAll(); }
        showToast(ok ? 'Додаткову угоду збережено та підтверджено' : 'Не вдалося підтвердити збереження. Натисніть «Синхронізація»', ok ? 'success' : 'error');
        return ok;
    } catch (err) { showToast(err.message || 'Помилка збереження', 'error'); return false; }
    finally { busy = false; showLoading(false); }
}
function openAdModal() {
    document.getElementById('adForm').reset();
    document.getElementById('adDate').value = new Date().toISOString().slice(0, 10);
    showM('adModal');
}
document.getElementById('adForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = id => document.getElementById(id).value, c = contracts[cardIdx()]; if (!c) return;
    const delta = parseFloat(v('adDelta')) || 0;
    if (!delta && !v('adEnd')) { showToast('Вкажіть зміну суми або новий кінцевий термін', 'error'); return; }
    if (v('adEnd') && v('adEnd') < c.startDate) { showToast('Новий термін не може бути раніше дати початку договору', 'error'); return; }
    if (c.baseAmount + delta < 0) { showToast('Сума договору не може стати від’ємною', 'error'); return; }
    const item = normAd({ key: keyOf(c), number: v('adNumber'), date: v('adDate'), delta, newEndDate: v('adEnd'), note: v('adNote') });
    if (await mutateAddenda(l => [...l, item])) hideM('adModal');
});
function deleteAddendum(id) {
    if (confirm('Видалити цю додаткову угоду? Сума й термін договору повернуться до попередніх значень.')) mutateAddenda(l => l.filter(a => a.id !== id));
}
async function migrateAddenda(o, n) {
    try {
        const fresh = await fetchAddenda(); if (!fresh) return;
        await postScript({ sheet: 'addenda', data: fresh.map(a => a.key === o ? { ...a, key: n } : a) });
        for (let i = 0; i < 4; i++) { await new Promise(r => setTimeout(r, 1200)); const l = await fetchAddenda(); if (l && !l.some(a => a.key === o)) { addenda = l; break; } }
        refreshAll();
    } catch (e) {}
}
async function migrateKeys(o, n) {
    if (contractFiles.some(f => f.key === o)) await migrateFiles(o, n);
    if (addenda.some(a => a.key === o)) await migrateAddenda(o, n);
}

const groupKey = c => ({ counterparty: c.counterparty || 'Без контрагента', dkCode: c.dkCode || 'Без коду ДК', kekv: c.kekv || 'Без КЕКВ' })[groupBy];
function groupRow(k, st) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td colspan="8" class="p-2.5 px-4" style="background:#e8eef5"><div class="flex flex-wrap items-center justify-between gap-2 text-sm"><span class="font-extrabold text-slate-800"><i class="fa-regular fa-folder-open mr-2 text-slate-500"></i>${escapeHtml(k)}</span><span class="text-xs font-bold text-slate-600 tnum">${st.n} дог. · ${money(st.sum)} грн${st.plan ? ' · план ' + money(st.plan) + ' грн' : ''}</span></div></td>`;
    return tr;
}

function anFilter(kind, val) {
    showView('contracts'); resetFilters();
    const id = { kekv: 'filterKekv', tpkvkmb: 'filterTpkvkmb', cp: 'filterCounterparty' }[kind];
    if (kind === 'dk') document.getElementById('searchInput').value = val; else document.getElementById(id).value = val;
    onFilterChange();
}
let anFrom = '', anTo = '', anCompare = false, anData = {};
const isoD = d => d.toISOString().slice(0, 10);
const shortN = v => v >= 1e6 ? (v / 1e6).toFixed(1) + ' млн' : v >= 1e3 ? Math.round(v / 1e3) + ' тис' : String(Math.round(v));
const PAL = ['#10b981', '#0ea5e9', '#f59e0b', '#8b5cf6', '#f43f5e', '#14b8a6', '#64748b', '#84cc16'];
function anPreset(k) {
    const y = new Date().getFullYear(), q = Math.floor(new Date().getMonth() / 3);
    if (k === 'all') { anFrom = ''; anTo = ''; }
    else if (k === 'year') { anFrom = `${y}-01-01`; anTo = `${y}-12-31`; }
    else if (k === 'prev') { anFrom = `${y - 1}-01-01`; anTo = `${y - 1}-12-31`; }
    else { anFrom = isoD(new Date(Date.UTC(y, q * 3, 1))); anTo = isoD(new Date(Date.UTC(y, q * 3 + 3, 0))); }
    renderAnalytics();
}
function prevRange() {
    if (!anFrom || !anTo) return null;
    const f = new Date(anFrom), t = new Date(anTo);
    const wholeMonths = f.getUTCDate() === 1 && new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate() === t.getUTCDate();
    if (wholeMonths) {
        const n = (t.getUTCFullYear() - f.getUTCFullYear()) * 12 + t.getUTCMonth() - f.getUTCMonth() + 1;
        return [isoD(new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() - n, 1))), isoD(new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), 0)))];
    }
    const len = Math.round((t - f) / 864e5) + 1, pt = new Date(f - 864e5);
    return [isoD(new Date(pt - (len - 1) * 864e5)), isoD(pt)];
}
function svgCols(entries) {
    if (!entries.length) return '<p class="text-sm text-slate-500 italic">Немає даних</p>';
    const W = 620, H = 230, pad = 12, step = (W - pad * 2) / entries.length, bw = Math.min(44, step * 0.7), max = Math.max(...entries.map(e => e[1]), 1);
    return `<svg viewBox="0 0 ${W} ${H}" class="w-full h-auto" role="img">${entries.map(([l, v, t], i) => {
        const h = (H - 70) * v / max, x = pad + i * step + (step - bw) / 2;
        return `<g><rect x="${x}" y="${H - 34 - h}" width="${bw}" height="${Math.max(h, 1.5)}" rx="4" fill="#10b981"><title>${escapeHtml(l)}: ${money(v)} грн${t ? ' · ' + t : ''}</title></rect>
            ${entries.length <= 12 && v ? `<text x="${x + bw / 2}" y="${H - 38 - h}" text-anchor="middle" font-size="10" font-weight="700" fill="#334155">${shortN(v)}</text>` : ''}
            <text x="${x + bw / 2}" y="${H - 14}" text-anchor="middle" font-size="10" fill="#64748b">${escapeHtml(l)}</text></g>`;
    }).join('')}</svg>`;
}
function anDonut(title, list, kind) {
    const top = list.slice(0, 7), rest = list.slice(7).reduce((a, e) => a + e[1], 0);
    const entries = rest > 0 ? [...top, ['Інші', rest]] : top, total = entries.reduce((a, e) => a + e[1], 0);
    if (!total) return '';
    const R = 54, C = 2 * Math.PI * R; let off = 0;
    const arcs = entries.map(([l, v], i) => { const len = v / total * C, a = `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${PAL[i % PAL.length]}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${escapeHtml(l)}: ${money(v)} грн (${(v / total * 100).toFixed(1)}%)</title></circle>`; off += len; return a; }).join('');
    return `<section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5"><h3 class="text-sm font-extrabold text-slate-800 mb-4">${title}</h3>
        <div class="flex flex-wrap items-center gap-5"><svg viewBox="0 0 140 140" class="w-36 h-36 shrink-0">${arcs}<text x="70" y="74" text-anchor="middle" font-size="13" font-weight="800" fill="#0f172a">${shortN(total)}</text></svg>
        <div class="min-w-0 flex-1 space-y-1.5 text-sm">${entries.map(([l, v], i) => {
            const click = kind && !['Не вказано', 'Інші'].includes(l);
            return `<div class="flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${PAL[i % PAL.length]}"></span><span class="min-w-0 truncate font-semibold text-slate-700 ${click ? 'cursor-pointer hover:text-emerald-700 hover:underline' : ''}" ${click ? `data-k="${kind}" data-v="${escapeHtml(l)}" onclick="anFilter(this.dataset.k, this.dataset.v)"` : ''} title="${escapeHtml(l)}">${escapeHtml(l)}</span><span class="ml-auto tnum text-xs text-slate-500 shrink-0">${(v / total * 100).toFixed(1)}% · ${shortN(v)}</span></div>`;
        }).join('')}</div></div></section>`;
}
function anBars(title, entries, kind, o = {}) {
    if (!entries.length) return '';
    const max = o.max || Math.max(...entries.map(e => e[1]), 1);
    return `<section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5"><h3 class="text-sm font-extrabold text-slate-800 mb-4">${title}</h3><div class="space-y-2.5">${entries.map(([l, v, cls]) => {
        const click = kind && l !== 'Не вказано';
        return `<div class="text-sm" title="${escapeHtml(l)}: ${o.fmt ? o.fmt(v) : money(v) + ' грн'}"><div class="flex justify-between gap-3 mb-1"><span class="min-w-0 truncate font-semibold text-slate-700 ${click ? 'cursor-pointer hover:text-emerald-700 hover:underline' : ''}" ${click ? `data-k="${kind}" data-v="${escapeHtml(l)}" onclick="anFilter(this.dataset.k, this.dataset.v)"` : ''}>${escapeHtml(l)}</span><span class="shrink-0 tnum text-slate-600 font-semibold">${o.fmt ? o.fmt(v) : money(v)}</span></div><div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full rounded-full ${cls || 'bg-emerald-500'}" style="width:${Math.min(100, Math.max(2, v / max * 100))}%"></div></div></div>`;
    }).join('')}</div></section>`;
}
const anTable = (title, note, heads, rows) => rows.length ? `<section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5"><h3 class="text-sm font-extrabold text-slate-800">${title}</h3>${note ? `<p class="text-xs text-slate-500 mt-1">${note}</p>` : ''}<div class="overflow-x-auto mt-3"><table class="w-full text-sm"><thead><tr class="text-left text-xs uppercase text-slate-500">${heads.map((h, i) => `<th class="py-1.5 pr-3 ${i ? 'text-right' : ''}">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div></section>` : '';
const anRow = (cells, attr = '') => `<tr class="border-t border-slate-100 ${attr ? 'cursor-pointer hover:bg-slate-50' : ''}" ${attr}>${cells.map((c, i) => `<td class="py-2 pr-3 tnum ${i ? 'text-right' : 'font-semibold text-slate-700'}">${c}</td>`).join('')}</tr>`;

function renderAnalytics() {
    const box = document.getElementById('analyticsBody'); if (!box) return;
    document.getElementById('anFrom').value = anFrom; document.getElementById('anTo').value = anTo;
    const sel = (a, b) => contracts.filter(c => (!a || c.startDate >= a) && (!b || c.startDate <= b) && !(anNoTerminated && c.status === 'Розірвано'));
    const src = sel(anFrom, anTo), pr = anCompare ? prevRange() : null, prev = pr ? sel(pr[0], pr[1]) : null;
    const S = (l, f) => l.reduce((a, c) => a + f(c), 0);
    const grp = (l, f) => { const m = {}; l.forEach(c => { const k = f(c) || 'Не вказано'; m[k] = (m[k] || 0) + c.amount; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const total = S(src, c => c.amount), plan = S(src, c => parseFloat(c.planAmount) || 0);
    const dl = (cur, pv) => !prev ? '' : !pv ? '<p class="text-xs text-slate-500 mt-1">у попередньому періоді: 0</p>' : (p => `<p class="text-xs font-bold mt-1 ${p > 0 ? 'text-sky-600' : p < 0 ? 'text-amber-600' : 'text-slate-500'}">${p > 0 ? '▲' : p < 0 ? '▼' : '='} ${Math.abs(p).toFixed(1)}% до попереднього періоду</p>`)((cur - pv) / pv * 100);
    const kpi = (ic, col, t, v, d = '') => `<div class="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 flex items-center justify-between"><div><p class="text-xs font-bold text-slate-500 uppercase tracking-wider">${t}</p><p class="text-xl font-black text-slate-800 mt-1 tnum">${v}</p>${d}</div><div class="p-3 bg-${col}-50 text-${col}-600 rounded-2xl"><i class="fa-solid ${ic} text-xl"></i></div></div>`;
    const soon = src.filter(c => { const d = getDaysUntilEnd(c.endDate); return c.status === 'Діє' && d !== null && d >= 0 && d <= 30; }).length;

    const months = grp(src, c => String(c.startDate).slice(0, 7)).filter(e => e[0] !== 'Не вказано').sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => [k.split('-').reverse().join('.'), v]);
    const kekv = grp(src, c => c.kekv), tpk = grp(src, c => c.tpkvkmb), cps = grp(src, c => c.counterparty), stat = grp(src, c => c.status);
    const byYear = {}; src.forEach(c => { const y = String(c.startDate).slice(0, 4); (byYear[y] = byYear[y] || []).push(c); });
    const risks = []; Object.entries(byYear).forEach(([y, l]) => Object.entries(calcGroups(l)).forEach(([dk, o]) => { if (dk !== 'Не вказано' && o.eff >= LIMIT_THRESHOLD * 0.8) risks.push({ y, dk, eff: o.eff, n: o.count }); }));
    risks.sort((a, b) => b.eff - a.eff);
    const sp = {}; src.forEach(c => { if (!c.dkCode || !c.counterparty) return; const k = [String(c.startDate).slice(0, 4), c.dkCode.trim(), c.counterparty].join('|'); (sp[k] = sp[k] || []).push(c); });
    const splits = Object.entries(sp).filter(([, l]) => l.length >= 2).map(([k, l]) => { const [y, dk, cp] = k.split('|'); return { y, dk, cp, n: l.length, eff: calcGroups(l)[dk].eff }; }).filter(x => x.eff >= LIMIT_THRESHOLD).sort((a, b) => b.eff - a.eff);
    const now = new Date(), cal = [];
    for (let i = 0; i < 6; i++) { const d = new Date(now.getFullYear(), now.getMonth() + i, 1), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; const l = contracts.filter(c => c.status === 'Діє' && String(c.endDate).slice(0, 7) === k); cal.push([k.split('-').reverse().join('.'), S(l, c => c.amount), `договорів: ${l.length}`]); }
    const overdue = contracts.filter(c => c.status === 'Діє' && (getDaysUntilEnd(c.endDate) ?? 0) < 0).sort((a, b) => a.endDate.localeCompare(b.endDate)).slice(0, 12);
    const withAd = contracts.filter(c => c.adCount), adSum = S(withAd, c => c.amount - c.baseAmount);
    const top5 = S(cps.filter(e => e[0] !== 'Не вказано').slice(0, 5), e => e[1]);
    const miss = f => src.filter(f).length, pc = n => src.length ? Math.round(n / src.length * 100) : 0;
    const nf = miss(c => !c.kekv), nt = miss(c => !c.tpkvkmb), nl = miss(c => !(c.link || '').trim()), nfi = miss(c => !contractFiles.some(f => f.key === keyOf(c)));

    let cmp = '';
    if (prev) {
        const pk = Object.fromEntries(grp(prev, c => c.kekv)), ck = Object.fromEntries(kekv), keys = [...new Set([...Object.keys(pk), ...Object.keys(ck)])].sort((a, b) => (ck[b] || 0) - (ck[a] || 0));
        cmp = anTable('Порівняння за КЕКВ', `Попередній період: ${pr[0].split('-').reverse().join('.')} – ${pr[1].split('-').reverse().join('.')}`, ['КЕКВ', 'Зараз', 'Раніше', 'Зміна'],
            keys.map(k => { const a = ck[k] || 0, b = pk[k] || 0; return anRow([escapeHtml(k), money(a), money(b), b ? `${(a - b) / b * 100 > 0 ? '+' : ''}${((a - b) / b * 100).toFixed(1)}%` : '—']); }));
    }
    const pm = prev && S(prev, c => c.amount);
    anData = { kpi: [['Договорів', src.length], ['Загальна сума, грн', total], ['Сума за планом, грн', plan], ['Закінчуються за 30 днів', soon]], months, kekv, tpk, cps,
        risks: risks.map(r => [r.y, r.dk, Math.round(r.eff), Math.round(r.eff / LIMIT_THRESHOLD * 100) + '%', Math.round(LIMIT_THRESHOLD - r.eff), r.n]),
        splits: splits.map(x => [x.y, x.dk, x.cp, x.n, Math.round(x.eff)]) };

    box.innerHTML = `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        ${kpi('fa-file-contract', 'emerald', 'Договорів', src.length, dl(src.length, prev && prev.length))}${kpi('fa-coins', 'sky', 'Загальна сума', money(total) + ' грн', dl(total, pm))}
        ${kpi('fa-scale-balanced', 'amber', 'Сума за планом', money(plan) + ' грн', dl(plan, prev && S(prev, c => parseFloat(c.planAmount) || 0)))}${kpi('fa-hourglass-half', 'rose', 'Закінчуються за 30 днів', soon)}</div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5"><h3 class="text-sm font-extrabold text-slate-800 mb-3">Суми за місяцями (за датою початку)</h3>${svgCols(months)}</section>
        <section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5"><h3 class="text-sm font-extrabold text-slate-800 mb-1">Календар завершень: наступні 6 місяців</h3><p class="text-xs text-slate-500 mb-3">Діючі договори за місяцем кінцевого терміну</p>${svgCols(cal)}</section>
        ${anDonut('Розподіл за КЕКВ', kekv, 'kekv')}${anDonut('Розподіл за статусами', stat, '')}
        ${anBars('Використання лімітів за кодами ДК', Object.entries(calcGroups(src)).filter(([k]) => k !== 'Не вказано').sort((a, b) => b[1].eff - a[1].eff).slice(0, 12).map(([k, o]) => [k, o.eff, o.eff >= LIMIT_THRESHOLD ? 'bg-rose-500' : o.eff >= LIMIT_THRESHOLD * 0.8 ? 'bg-amber-500' : 'bg-emerald-500']), 'dk', { max: LIMIT_THRESHOLD, fmt: v => `${Math.round(v / LIMIT_THRESHOLD * 100)}% · ${money(v)}` })}
        ${anBars('Топ-10 контрагентів за сумою', cps.slice(0, 10), 'cp')}
        ${anDonut('Розподіл за ТПКВКМБ', tpk, 'tpkvkmb')}${cmp}</div>
        ${anTable('Де ризик за лімітами ДК', `Коди ДК, використані на 80% і більше (за роком початку договору). Ліміт: ${LIMIT_THRESHOLD.toLocaleString('uk-UA')} грн.`, ['Код ДК (рік)', 'Використано', '% ліміту', 'Залишок', 'Договорів'], risks.map(r => anRow([`${escapeHtml(r.dk)} <span class="text-slate-500 font-normal">(${r.y})</span>`, money(r.eff), `<span class="font-bold ${r.eff >= LIMIT_THRESHOLD ? 'text-rose-600' : 'text-amber-600'}">${Math.round(r.eff / LIMIT_THRESHOLD * 100)}%</span>`, `<span class="${r.eff >= LIMIT_THRESHOLD ? 'text-rose-600 font-bold' : ''}">${LIMIT_THRESHOLD - r.eff < 0 ? 'перевищено на ' + money(r.eff - LIMIT_THRESHOLD) : money(LIMIT_THRESHOLD - r.eff)}</span>`, r.n], `data-k="dk" data-v="${escapeHtml(r.dk)}" onclick="anFilter(this.dataset.k, this.dataset.v)"`)))}
        ${anTable('Можливе дроблення закупівель: перевірте', 'Кілька договорів одного року з тим самим кодом ДК і контрагентом, сума яких сягає ліміту. Це лише підказка для перевірки, а не висновок.', ['Контрагент · код ДК (рік)', 'Договорів', 'Разом (з ПДВ)'], splits.map(x => anRow([`${escapeHtml(x.cp)} · ${escapeHtml(x.dk)} <span class="text-slate-500 font-normal">(${x.y})</span>`, x.n, money(x.eff)], `data-k="dk" data-v="${escapeHtml(x.dk)}" onclick="anFilter(this.dataset.k, this.dataset.v)"`)))}
        ${anTable('Прострочені діючі договори', 'Статус «Діє», але кінцевий термін минув. Клік відкриває картку.', ['Договір · контрагент', 'Прострочено, днів', 'Сума'], overdue.map(c => anRow([`№ ${escapeHtml(c.number || 'б/н')} · ${escapeHtml(c.counterparty || '—')}`, -getDaysUntilEnd(c.endDate), money(c.amount)], `onclick="openCard(${contracts.indexOf(c)})"`)))}
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 text-sm space-y-2"><h3 class="text-sm font-extrabold text-slate-800 mb-2">Контрагенти та додаткові угоди</h3>
            <p>Частка топ-5 контрагентів: <b class="tnum">${total ? (top5 / total * 100).toFixed(1) : 0}%</b> від загальної суми</p>
            <p>Договорів з додатковими угодами: <b class="tnum">${withAd.length}</b>, сумарна зміна суми: <b class="tnum ${adSum < 0 ? 'text-rose-600' : 'text-emerald-700'}">${adSum > 0 ? '+' : ''}${money(adSum)} грн</b></p></section>
        <section class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 text-sm space-y-2"><h3 class="text-sm font-extrabold text-slate-800 mb-2">Повнота даних (у вибраному періоді)</h3>
            ${[['Без КЕКВ', nf], ['Без ТПКВКМБ', nt], ['Без посилання на скан', nl], ['Без прикріплених файлів', nfi]].map(([t, n]) => `<div class="flex justify-between gap-3"><span class="text-slate-600">${t}</span><span class="tnum font-bold ${n ? 'text-amber-600' : 'text-emerald-700'}">${n} (${pc(n)}%)</span></div>`).join('')}</section></div>`;
}
function exportAnalytics() {
    if (!anData.kpi) return;
    const wb = XLSX.utils.book_new(), d = anData;
    const add = (n, aoa, w) => { const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = w.map(x => ({ wch: x })); XLSX.utils.book_append_sheet(wb, ws, n); };
    add('Показники', [['Показник', 'Значення'], ...d.kpi], [30, 20]);
    add('Місяці', [['Місяць', 'Сума, грн'], ...d.months], [12, 18]);
    add('КЕКВ', [['КЕКВ', 'Сума, грн'], ...d.kekv], [18, 18]);
    add('ТПКВКМБ', [['ТПКВКМБ', 'Сума, грн'], ...d.tpk], [18, 18]);
    add('Контрагенти', [['Контрагент', 'Сума, грн'], ...d.cps], [50, 18]);
    add('Ліміти ДК', [['Рік', 'Код ДК', 'Використано, грн', '% ліміту', 'Залишок, грн', 'Договорів'], ...d.risks], [8, 16, 18, 10, 16, 10]);
    add('Можливе дроблення', [['Рік', 'Код ДК', 'Контрагент', 'Договорів', 'Разом з ПДВ, грн'], ...d.splits], [8, 16, 50, 10, 18]);
    XLSX.writeFile(wb, `Analityka_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Звіт експортовано в Excel');
}
