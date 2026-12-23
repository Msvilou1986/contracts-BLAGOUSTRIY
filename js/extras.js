// ===== Спільні функції додаткових аркушів та параметри =====
const EXTRA_SUPPORT = {};
let settings = { limit: 100000, vat: 20, warn: 80 };
const normSet = x => ({ id: String(x.id || '').trim(), value: String(x.value ?? '').trim() });
const sigSet = x => x.id + '|' + x.value;
function applySettings() { LIMIT_THRESHOLD = settings.limit; VAT_RATE = settings.vat / 100; WARN_RATIO = settings.warn / 100; }
function readSettings(rows) {
    const g = k => parseFloat((rows.find(r => r.id === k) || {}).value);
    const lim = g('limit'), vat = g('vat'), warn = g('warn');
    if (lim > 0) settings.limit = lim;
    if (vat >= 0 && vat <= 100) settings.vat = vat;
    if (warn > 0 && warn <= 100) settings.warn = warn;
    applySettings();
}
async function fetchExtra(name, norm) {
    const d = await (await fetch(GOOGLE_SCRIPT_URL + '?sheet=' + name, { cache: 'no-store' })).json();
    return d && Array.isArray(d[name]) ? d[name].map(norm) : null;
}
// Безпечна зміна: свіжі дані → зміна → запис → перевірка. Повертає актуальний список або false.
async function mutateExtra(name, norm, sig, fn, okMsg) {
    if (!EXTRA_SUPPORT[name]) { showToast('Спочатку оновіть Google Script (файл apps-script-full.gs)', 'error'); return false; }
    if (busy) return false;
    busy = true; showLoading(true);
    try {
        const fresh = await fetchExtra(name, norm); if (!fresh) throw new Error('Google Script не підтримує цей розділ');
        const next = fn(fresh).map(norm);
        await postScript({ sheet: name, data: next });
        let chk = null, ok = false;
        for (let i = 0; i < 4 && !ok; i++) {
            await new Promise(r => setTimeout(r, 1200));
            chk = await fetchExtra(name, norm);
            ok = !!chk && chk.length === next.length && chk.every((x, k) => sig(x) === sig(next[k]));
        }
        showToast(ok ? okMsg : 'Не вдалося підтвердити збереження. Натисніть «Синхронізація»', ok ? 'success' : 'error');
        return ok ? chk : false;
    } catch (e) { showToast(e.message || 'Помилка збереження', 'error'); return false; }
    finally { busy = false; showLoading(false); }
}
async function loadExtras() {
    for (const [name, norm] of [['settings', normSet], ['directory', normDir], ['tasks', normTask], ['budget', normBud]]) {
        try {
            const l = await fetchExtra(name, norm); EXTRA_SUPPORT[name] = l !== null;
            if (l) { if (name === 'settings') readSettings(l); else if (name === 'directory') dirRows = l; else if (name === 'budget') budRows = l; else taskRows = l; }
        } catch (e) {}
    }
    saveCache(); refreshAll();
}
// Перенесення ключів договорів у файлах, додаткових угодах і завданнях (після зміни номера, контрагента тощо)
async function rekeyAll(map) {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const run = async (sheet, fetcher, store) => {
        const l = await fetcher(); if (!l || !l.some(x => map[x.key])) return;
        await postScript({ sheet, data: l.map(x => ({ ...x, key: map[x.key] ?? x.key })) });
        for (let i = 0; i < 5; i++) { await sleep(1200); const c = await fetcher(); if (c && !c.some(x => map[x.key])) { store(c); return; } }
        throw new Error('timeout');
    };
    try {
        await run('files', fetchFiles, l => { contractFiles = l; });
        await run('addenda', fetchAddenda, l => { addenda = l; });
        if (EXTRA_SUPPORT.tasks) await run('tasks', () => fetchExtra('tasks', normTask), l => { taskRows = l; });
    } catch (e) { showToast('Не всі прикріплені файли, угоди чи завдання вдалося перенести. Перевірте картку договору', 'error'); }
}
