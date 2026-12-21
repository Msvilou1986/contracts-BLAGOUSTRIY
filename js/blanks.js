// ===== Бланки: завантаження, скачування, групування за видами =====
const BF = 'blank|';
const DEF_TYPES = ['Договір поставки', 'Договір надання послуг', 'Договір підряду', 'Додаткова угода', 'Акт', 'Інше'];
let bfFilter = 'Усі', bfEditId = null;
const bfList = () => contractFiles.filter(f => String(f.key).startsWith(BF));
const bfType = f => String(f.key).slice(BF.length) || 'Інше';
const bfTypes = () => [...new Set([...DEF_TYPES, ...bfList().map(bfType)])];
const bfDl = f => /^[\w-]+$/.test(f.fileId || '') ? `https://drive.google.com/uc?export=download&id=${f.fileId}` : safeUrl(f.url);
function renderBlanks() {
    const box = document.getElementById('blanksList'); if (!box) return;
    document.getElementById('blanksWarn').classList.toggle('hidden', filesSupported !== false);
    document.getElementById('bfTypeList').innerHTML = bfTypes().map(t => `<option value="${escapeHtml(t)}">`).join('');
    const all = bfList(), counts = {};
    all.forEach(f => { counts[bfType(f)] = (counts[bfType(f)] || 0) + 1; });
    document.getElementById('bfChips').innerHTML = ['Усі', ...bfTypes().filter(t => counts[t] || DEF_TYPES.includes(t))].map(t => {
        const n = t === 'Усі' ? all.length : (counts[t] || 0), on = t === bfFilter;
        return `<button type="button" data-t="${escapeHtml(t)}" onclick="bfFilter = this.dataset.t; renderBlanks()" class="px-3 py-1.5 text-xs font-bold rounded-xl border transition ${on ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}">${escapeHtml(t)} <span class="opacity-60 tnum">${n}</span></button>`;
    }).join('');
    const q = document.getElementById('blankSearch').value.toLowerCase().trim();
    const list = all.filter(f => (bfFilter === 'Усі' || bfType(f) === bfFilter) && (!q || (f.name + ' ' + bfType(f)).toLowerCase().includes(q)));
    document.getElementById('blanksCount').textContent = `Файлів: ${list.length}`;
    if (!list.length) { box.innerHTML = '<div class="p-12 text-center text-slate-500"><i class="fa-regular fa-file-lines text-5xl mb-3 text-slate-300"></i><p class="font-medium">Бланків ще немає</p><p class="text-xs mt-1">Натисніть «Завантажити бланк», щоб додати перший файл</p></div>'; return; }
    const groups = {}; list.forEach(f => { (groups[bfType(f)] = groups[bfType(f)] || []).push(f); });
    const ib = 'text-slate-500 hover:text-emerald-600 p-1.5 rounded-lg hover:bg-emerald-50 transition';
    const icon = n => /\.pdf$/i.test(n) ? 'fa-file-pdf text-rose-500' : /\.xlsx?$/i.test(n) ? 'fa-file-excel text-emerald-600' : /\.(docx?|odt|rtf)$/i.test(n) ? 'fa-file-word text-sky-600' : 'fa-file text-slate-500';
    box.innerHTML = bfTypes().filter(t => groups[t]).map(t => `
        <section><h3 class="text-sm font-extrabold text-slate-700 mb-3 flex items-center gap-2"><i class="fa-regular fa-folder-open text-slate-500"></i>${escapeHtml(t)} <span class="text-xs font-bold text-slate-500 tnum">${groups[t].length}</span></h3>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">${groups[t].sort((a, b) => a.name.localeCompare(b.name, 'uk', { numeric: true })).map(f => `
            <div class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-4 flex items-center gap-3">
                <i class="fa-solid ${icon(f.name)} text-2xl shrink-0"></i>
                <div class="min-w-0 flex-1"><p class="font-bold text-slate-800 text-sm leading-snug break-words">${escapeHtml(f.name)}</p><p class="text-xs text-slate-500 mt-0.5">${f.date ? 'додано ' + escapeHtml(formatDate(f.date)) : ''}</p></div>
                <div class="shrink-0 flex items-center gap-1 whitespace-nowrap no-print">
                    ${bfDl(f) ? `<a href="${escapeHtml(bfDl(f))}" target="_blank" rel="noopener noreferrer" class="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition"><i class="fa-solid fa-download mr-1"></i>Скачати</a>` : ''}
                    ${safeUrl(f.url) ? `<a href="${escapeHtml(safeUrl(f.url))}" target="_blank" rel="noopener noreferrer" aria-label="Відкрити" title="Відкрити на Google Диску" class="${ib}"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
                    <button type="button" data-bf="edit" data-id="${escapeHtml(f.id)}" aria-label="Редагувати" class="${ib}"><i class="fa-solid fa-pen-to-square"></i></button>
                    <button type="button" data-bf="del" data-id="${escapeHtml(f.id)}" aria-label="Видалити" class="${ib.replace(/emerald/g, 'rose')}"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>`).join('')}</div></section>`).join('');
}
document.getElementById('blanksList').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-bf]'); if (!b) return;
    const f = contractFiles.find(x => x.id === b.dataset.id); if (!f) return;
    if (b.dataset.bf === 'edit') {
        bfEditId = f.id; document.getElementById('bfName').value = f.name; document.getElementById('bfType2').value = bfType(f); showM('bfEdit');
    } else deleteBlankFile(f.id);
});
async function deleteBlankFile(id) { await deleteAttachment(id); renderBlanks(); }
function openBfUpload() {
    document.getElementById('bfUploadForm').reset();
    document.getElementById('bfDropText').textContent = 'Перетягніть файли (Word, PDF…) або натисніть, щоб вибрати. До 8 МБ кожен.';
    if (bfFilter !== 'Усі') document.getElementById('bfType').value = bfFilter;
    showM('bfUpload');
}
function bfPick(files) {
    const dt = new DataTransfer(); [...files].forEach(f => dt.items.add(f));
    document.getElementById('bfFiles').files = dt.files;
    document.getElementById('bfDropText').textContent = dt.files.length ? `Вибрано файлів: ${dt.files.length} (${[...dt.files].map(f => f.name).join(', ')})` : 'Файли не вибрано';
}
document.getElementById('bfUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const files = [...document.getElementById('bfFiles').files], type = document.getElementById('bfType').value.trim();
    if (!files.length) { showToast('Оберіть хоча б один файл', 'error'); return; }
    if (!filesSupported) { showToast('Спочатку оновіть Google Script (файл apps-script-full.gs)', 'error'); return; }
    if (files.some(f => f.size > 8 * 1024 * 1024)) { showToast('Файл завеликий (максимум 8 МБ)', 'error'); return; }
    if (busy) return;
    busy = true; showLoading(true);
    try {
        const ids = [];
        for (const file of files) {
            const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
            const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); ids.push(id);
            await postScript({ sheet: 'upload', id, key: BF + type, name: file.name, mime: file.type, data });
        }
        const ok = await pollFiles(l => ids.every(i => l.some(f => f.id === i)));
        bfFilter = type; renderBlanks();
        showToast(ok ? `Завантажено файлів: ${ids.length}` : 'Не вдалося підтвердити завантаження. Перевірте Google Диск і натисніть «Синхронізація»', ok ? 'success' : 'error');
        if (ok) hideM('bfUpload');
    } catch (err) { showToast('Помилка завантаження файлів', 'error'); }
    finally { busy = false; showLoading(false); }
});
document.getElementById('bfEditForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('bfName').value.trim(), key = BF + document.getElementById('bfType2').value.trim();
    if (busy) return; busy = true; showLoading(true);
    try {
        const fresh = await fetchFiles(); if (!fresh) throw new Error('x');
        await postScript({ sheet: 'files', data: fresh.map(f => f.id === bfEditId ? { ...f, name, key } : f) });
        const ok = await pollFiles(l => { const f = l.find(x => x.id === bfEditId); return f && f.name === name && f.key === key; });
        renderBlanks(); showToast(ok ? 'Збережено' : 'Не вдалося підтвердити збереження', ok ? 'success' : 'error');
        if (ok) hideM('bfEdit');
    } catch (err) { showToast('Помилка збереження', 'error'); }
    finally { busy = false; showLoading(false); }
});
