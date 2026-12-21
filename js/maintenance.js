// ===== Обслуговування: очищення осиротілих записів =====
async function cleanupOrphans() {
    if (busy) return;
    busy = true; showLoading(true);
    let of = [], oa = [], keys = null;
    try {
const [cs, fs, ads] = await Promise.all([fetchServer(), fetchFiles(), fetchAddenda()]);
if (!fs || !ads) throw new Error('Спочатку оновіть Google Script (файл apps-script-full.gs)');
if (!cs.length) throw new Error('Список договорів порожній. Очищення скасовано для безпеки');
keys = new Set(cs.map(keyOf));
of = fs.filter(f => !String(f.key).startsWith(BF) && !keys.has(f.key));
oa = ads.filter(a => !keys.has(a.key));
if (!of.length && !oa.length) { showToast('Осиротілих записів немає'); return; }
const lbl = k => { const p = String(k).split('|'); return `№ ${p[0] || 'б/н'} · ${p[1] || '—'}`; };
const list = [...of.slice(0, 5).map(f => `• файл «${f.name}» (${lbl(f.key)})`), ...oa.slice(0, 5).map(a => `• додаткова угода ${a.number ? '№ ' + a.number : ''} (${lbl(a.key)})`)].join('\n');
if (!confirm(`Знайдено записів без договору:\nфайлів: ${of.length}, додаткових угод: ${oa.length}\n\n${list}\n\nФайли буде переміщено до кошика Google Диска (їх можна відновити), додаткові угоди видаляться з таблиці.\nУвага: якщо ви змінювали номер чи контрагента договору безпосередньо в таблиці, перевірте цей список.\n\nПродовжити?`)) return;
for (const f of of) await postScript({ sheet: 'trashfile', id: f.id });
if (of.length) await pollFiles(l => of.every(f => !l.some(x => x.id === f.id)));
    } catch (err) { showToast(err.message || 'Помилка очищення', 'error'); return; }
    finally { busy = false; showLoading(false); }
    if (oa.length) await mutateAddenda(l => l.filter(a => keys.has(a.key)));
    refreshAll();
    showToast(`Очищено: файлів ${of.length}, додаткових угод ${oa.length}`);
}
