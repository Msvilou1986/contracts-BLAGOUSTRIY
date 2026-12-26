// ===== Підказки кодів: ДК, КЕКВ, ТПКВКМБ (код + назва під час введення) =====
const CLS_CACHE = {}, CLS_MAP = {};
function clsList(t) {
    if (!CLS_CACHE[t]) CLS_CACHE[t] = (typeof CLS !== 'undefined' && CLS[t]) ? CLS[t].split('\n').filter(Boolean).map(l => { const i = l.indexOf('|'); return [l.slice(0, i), l.slice(i + 1)]; }) : [];
    return CLS_CACHE[t];
}
function clsName(t, code) {
    if (!CLS_MAP[t]) CLS_MAP[t] = new Map(clsList(t));
    code = String(code || '').trim();
    let n = CLS_MAP[t].get(code);
    if (!n && t === 'tpk') n = /^\d{3}$/.test(code) ? CLS_MAP[t].get('0' + code) : /^\d{7}$/.test(code) ? CLS_MAP[t].get(code.slice(3)) : '';
    return n || '';
}

let sugCandSig = '', sugCandCache = {};
function sugCandidates(t) {
    const sig = dirRows.length + '|' + contracts.length;
    if (sig !== sugCandSig) { sugCandSig = sig; sugCandCache = {}; }
    if (sugCandCache[t]) return sugCandCache[t];
    const m = new Map(clsList(t));
    dirOf(t).filter(r => !isArch(r) && r.code).forEach(r => m.set(r.code, r.name || m.get(r.code) || ''));
    const f = DIR_CFG[t].field; contracts.forEach(c => { const v = c[f]; if (v && !m.has(v)) m.set(v, ''); });
    return (sugCandCache[t] = [...m.entries()]);
}
function sugMatch(t, list, q) {
    q = q.trim().toLowerCase();
    if (!q) { const f = DIR_CFG[t].field, cnt = {}; contracts.forEach(c => { if (c[f]) cnt[c[f]] = (cnt[c[f]] || 0) + 1; }); return list.filter(([c]) => cnt[c]).sort((a, b) => cnt[b[0]] - cnt[a[0]]).slice(0, 12); }
    const isNum = /^[\d-]+$/.test(q), digits = q.replace(/\D/g, ''), toks = q.split(/\s+/), out = [];
    for (const [c, n] of list) {
        const cd = c.replace('-', ''), nl = n.toLowerCase(); let s = -1;
        if (isNum) { if (cd.startsWith(digits)) s = 0; else if (cd.includes(digits)) s = 1; }
        else if (toks.every(w => nl.includes(w) || c.includes(w))) s = nl.startsWith(toks[0]) ? 2 : nl.split(/[\s,(/-]+/).some(w => w.startsWith(toks[0])) ? 3 : 4;
        if (s >= 0) out.push([s, c, n]);
    }
    out.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'uk', { numeric: true }));
    return out.slice(0, 12).map(x => [x[1], x[2]]);
}
let sugEl = null, sug = { input: null, items: [], idx: 0 };
function sugClose() { if (sugEl) sugEl.classList.add('hidden'); sug.input = null; }
function sugRender() {
    if (!sugEl) {
        sugEl = document.createElement('div'); sugEl.id = 'sugBox'; sugEl.setAttribute('role', 'listbox');
        sugEl.className = 'hidden fixed z-[80] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-y-auto text-sm';
        sugEl.style.maxHeight = '15rem';
        sugEl.addEventListener('mousedown', (e) => { e.preventDefault(); const it = e.target.closest('[data-i]'); if (it) sugPick(+it.dataset.i); });
        document.body.appendChild(sugEl);
    }
    if (!sug.items.length) { sugClose(); return; }
    sugEl.innerHTML = sug.items.map(([c, n], i) => `<div role="option" data-i="${i}" class="px-3 py-2 cursor-pointer flex gap-3 ${i === sug.idx ? 'bg-emerald-50' : 'hover:bg-slate-50'}"><span class="font-bold text-slate-800 tnum shrink-0">${escapeHtml(c)}</span><span class="text-slate-600 min-w-0">${escapeHtml(n || 'без назви')}</span></div>`).join('');
    const r = sug.input.getBoundingClientRect();
    sugEl.style.width = Math.min(Math.max(r.width, 340), innerWidth - 16) + 'px';
    sugEl.style.left = Math.max(8, Math.min(r.left, innerWidth - parseFloat(sugEl.style.width) - 8)) + 'px';
    sugEl.classList.remove('hidden');
    const h = sugEl.offsetHeight;
    sugEl.style.top = (r.bottom + h + 8 > innerHeight && r.top > h + 8 ? r.top - h - 4 : r.bottom + 4) + 'px';
    const act = sugEl.querySelector(`[data-i="${sug.idx}"]`); if (act) act.scrollIntoView({ block: 'nearest' });
}
function sugPick(i) {
    const it = sug.items[i], inp = sug.input; if (!it || !inp) return;
    inp.value = it[0];
    inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    if (inp._onPick) inp._onPick(it[0], it[1]);
    sugClose(); refreshHints();
}
function attachSuggest(id, resolver, onPick) {
    const inp = document.getElementById(id); if (!inp) return;
    inp.removeAttribute('list'); inp.setAttribute('autocomplete', 'off'); inp._onPick = onPick;
    const open = () => { const t = resolver(); if (!t || !DIR_CFG[t]) { sugClose(); return; } sug = { input: inp, items: sugMatch(t, sugCandidates(t), inp.value), idx: 0 }; sugRender(); };
    inp.addEventListener('input', open); inp.addEventListener('focus', open);
    inp.addEventListener('blur', () => setTimeout(() => { if (sug.input === inp) sugClose(); }, 120));
    inp.addEventListener('keydown', (e) => {
        if (sug.input !== inp || !sugEl || sugEl.classList.contains('hidden')) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); sug.idx = Math.min(sug.items.length - 1, sug.idx + 1); sugRender(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sug.idx = Math.max(0, sug.idx - 1); sugRender(); }
        else if (e.key === 'Enter' && sug.items[sug.idx]) { e.preventDefault(); e.stopPropagation(); sugPick(sug.idx); }
        else if (e.key === 'Escape') { e.stopPropagation(); sugClose(); }
    });
}
window.addEventListener('scroll', () => { if (sug.input) sugClose(); }, true);
window.addEventListener('resize', sugClose);

// назва під полем у формі договору
const HINTS = [['dkCode', 'dk'], ['kekv', 'kekv'], ['tpkvkmb', 'tpk']];
function refreshHints() {
    HINTS.forEach(([id, t]) => { const p = document.getElementById(id + 'Hint'), v = document.getElementById(id).value.trim(); if (p) p.textContent = v ? (dirName(t, v) || '') : ''; });
}
HINTS.forEach(([id]) => {
    const inp = document.getElementById(id); if (!inp) return;
    inp.insertAdjacentHTML('afterend', `<p id="${id}Hint" class="text-xs text-emerald-700 mt-1 min-h-[1rem] leading-snug"></p>`);
    inp.addEventListener('input', refreshHints); inp.addEventListener('change', refreshHints);
});
// підключення до полів
attachSuggest('dkCode', () => 'dk'); attachSuggest('kekv', () => 'kekv'); attachSuggest('tpkvkmb', () => 'tpk');
attachSuggest('qeKekv', () => 'kekv'); attachSuggest('qeTpk', () => 'tpk'); attachSuggest('bulkKekv', () => 'kekv'); attachSuggest('bulkTpk', () => 'tpk');
attachSuggest('budCode', () => document.getElementById('budKind').value === 'tpk' ? 'tpk' : 'kekv');
attachSuggest('dirCode', () => ({ kekv: 'kekv', tpk: 'tpk', dk: 'dk' })[dirModalType] || null, (code, name) => { const n = document.getElementById('dirName'); if (name && !n.value.trim()) n.value = name; });
