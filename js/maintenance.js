// ===== Обслуговування: очищення осиротілих записів =====
async function cleanupOrphans() {
    if (busy) return;
    busy = true; showLoading(true);
    let of = [], oa = [], ot = [], keys = null;
    try {
        const [cs, fs, ads, tks] = await Promise.all([fetchServer(), fetchFiles(), fetchAddenda(), EXTRA_SUPPORT.tasks ? fetchExtra('tasks', normTask) : Promise.resolve([])]);
        if (!fs || !ads) throw new Error('Спочатку оновіть Google Script (файл apps-script-full.gs)');
        if (!cs.length) throw new Error('Список договорів порожній. Очищення скасовано для безпеки');
        keys = new Set(cs.map(keyOf));
        of = fs.filter(f => !String(f.key).startsWith(BF) && !keys.has(f.key));
        oa = ads.filter(a => !keys.has(a.key));
        ot = (tks || []).filter(t => !keys.has(t.key));
        if (!of.length && !oa.length && !ot.length) { showToast('Осиротілих записів немає'); return; }
        const lbl = k => { const p = String(k).split('|'); return `№ ${p[0] || 'б/н'} · ${p[1] || '—'}`; };
        const list = [...of.slice(0, 4).map(f => `• файл «${f.name}» (${lbl(f.key)})`), ...oa.slice(0, 3).map(a => `• додаткова угода ${a.number ? '№ ' + a.number : ''} (${lbl(a.key)})`), ...ot.slice(0, 3).map(t => `• завдання «${t.title}» (${lbl(t.key)})`)].join('\n');
        if (!confirm(`Знайдено записів без договору:\nфайлів: ${of.length}, додаткових угод: ${oa.length}, завдань: ${ot.length}\n\n${list}\n\nФайли буде переміщено до кошика Google Диска (їх можна відновити), угоди та завдання видаляться з таблиці.\nУвага: якщо ви змінювали номер чи контрагента договору безпосередньо в таблиці, перевірте цей список.\n\nПродовжити?`)) return;
        for (const f of of) await postScript({ sheet: 'trashfile', id: f.id });
        if (of.length) await pollFiles(l => of.every(f => !l.some(x => x.id === f.id)));
    } catch (err) { showToast(err.message || 'Помилка очищення', 'error'); return; }
    finally { busy = false; showLoading(false); }
    if (oa.length) await mutateAddenda(l => l.filter(a => keys.has(a.key)));
    if (ot.length) { const r = await mutateExtra('tasks', normTask, sigTask, l => l.filter(t => keys.has(t.key)), 'Завдання очищено'); if (r) taskRows = r; }
    refreshAll();
    showToast(`Очищено: файлів ${of.length}, додаткових угод ${oa.length}, завдань ${ot.length}`);
}
