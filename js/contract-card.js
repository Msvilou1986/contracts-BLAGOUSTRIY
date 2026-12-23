// ===== Картка договору та файли на Google Диску =====
let cardKey = null, contractFiles = [], filesSupported = null;
const cardIdx = () => contracts.findIndex(c => keyOf(c) === cardKey);
function openCard(idx) { cardKey = keyOf(contracts[idx]); renderCard(); showM('cardModal'); }
function closeCard() { cardKey = null; hideM('cardModal'); }
function cardNav(d) {
    const i = lastFiltered.findIndex(c => keyOf(c) === cardKey), n = lastFiltered[i + d];
    if (n) { cardKey = keyOf(n); renderCard(); document.getElementById('cardBody').scrollTop = 0; }
}
document.addEventListener('keydown', (e) => {
    if (cardKey === null || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') cardNav(-1); else if (e.key === 'ArrowRight') cardNav(1);
});
async function fetchFiles() {
    const d = await (await fetch(GOOGLE_SCRIPT_URL + '?sheet=files', { cache: 'no-store' })).json();
    return d && Array.isArray(d.files) ? d.files : null;
}
async function loadFiles() {
    try { const l = await fetchFiles(); filesSupported = l !== null; if (l) contractFiles = l; } catch (e) {}
    renderCard();
}
async function pollFiles(cond) {
    for (let i = 0; i < 10; i++) {
        await new Promise(r => setTimeout(r, 1500));
        const l = await fetchFiles();
        if (l) { contractFiles = l; if (cond(l)) return true; }
    }
    return false;
}
const postScript = body => fetch(GOOGLE_SCRIPT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
async function uploadCardFile(file) {
    if (!file) return;
    if (!filesSupported) { showToast('Спочатку оновіть Google Script (файл apps-script-full.gs)', 'error'); return; }
    if (file.size > 8 * 1024 * 1024) { showToast('Файл завеликий (максимум 8 МБ)', 'error'); return; }
    if (busy) return;
    busy = true; showLoading(true);
    try {
        const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
        const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await postScript({ sheet: 'upload', id, key: cardKey, name: file.name, mime: file.type, data });
        const ok = await pollFiles(l => l.some(f => f.id === id));
        renderCard();
        showToast(ok ? 'Файл завантажено на Google Диск' : 'Не вдалося підтвердити завантаження. Перевірте Google Диск і натисніть «Синхронізація»', ok ? 'success' : 'error');
    } catch (e) { showToast('Помилка завантаження файлу', 'error'); }
    finally { busy = false; showLoading(false); }
}
async function deleteAttachment(id) {
    const f = contractFiles.find(x => x.id === id);
    if (!f || !confirm(`Видалити файл «${f.name}»? Його буде переміщено до кошика Google Диска.`) || busy) return;
    busy = true; showLoading(true);
    try {
        await postScript({ sheet: 'trashfile', id });
        const ok = await pollFiles(l => !l.some(x => x.id === id));
        renderCard(); showToast(ok ? 'Файл видалено' : 'Не вдалося підтвердити видалення', ok ? 'success' : 'error');
    } catch (e) { showToast('Помилка видалення файлу', 'error'); }
    finally { busy = false; showLoading(false); }
}
function duplicateContract(idx) {
    const c = contracts[idx]; closeCard(); resetForm(); openFormModal();
    const set = (id, v) => { document.getElementById(id).value = v ?? ''; };
    ['dkCode', 'kekv', 'tpkvkmb', 'dept', 'owner', 'counterparty', 'amount', 'planAmount', 'status', 'link', 'notes'].forEach(k => set(k, c[k]));
    set('amount', c.baseAmount ?? c.amount);
    ['number', 'startDate', 'endDate'].forEach(k => set(k, ''));
}
function copyCardText() {
    const c = contracts[cardIdx()]; if (!c) return;
    const t = `Договір № ${c.number || 'б/н'} від ${fmtD(c.startDate)}\nКонтрагент: ${c.counterparty}\nКод ДК: ${c.dkCode || '—'}\nСума: ${money(c.amount)} грн\nТермін дії: ${fmtD(c.startDate)} – ${fmtD(c.endDate)}\nСтатус: ${c.status}` + (c.notes ? `\nПредмет: ${c.notes}` : '');
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => showToast('Скопійовано в буфер обміну'));
}
function renderCard() {
    if (cardKey === null) return;
    const idx = cardIdx(); if (idx < 0) { closeCard(); return; }
    const c = contracts[idx]; prepMarks();
    const days = getDaysUntilEnd(c.endDate), open = ['Діє', 'На підписанні'].includes(c.status);
    const total = new Date(c.endDate) - new Date(c.startDate);
    const pct = total > 0 ? Math.min(100, Math.max(0, (Date.now() - new Date(c.startDate)) / total * 100)) : 0;
    const dayTxt = days === null ? '' : days < 0 ? `Прострочено на ${-days} дн.` : `Залишилось ${days} дн.`;
    const dayCls = !open || days === null ? 'text-slate-500' : days < 0 ? 'text-rose-600' : days <= 30 ? 'text-amber-600' : 'text-emerald-600';
    const u = usageMap[String(c.startDate).slice(0, 4) + '|' + (c.dkCode || '').trim()] || 0, up = Math.round(u / LIMIT_THRESHOLD * 100);
    const ps = contacts.filter(p => p.company === c.counterparty), fl = contractFiles.filter(f => f.key === cardKey);
    const pos = lastFiltered.findIndex(x => keyOf(x) === cardKey);
    const stCls = { 'Діє': 'bg-emerald-400/20 text-emerald-200 ring-emerald-300/40', 'На підписанні': 'bg-amber-400/20 text-amber-200 ring-amber-300/40', 'Розірвано': 'bg-rose-400/20 text-rose-200 ring-rose-300/40' }[c.status] || 'bg-white/10 text-slate-200 ring-white/20';
    const blk = (t, inner) => `<section class="bg-slate-50 rounded-2xl p-4 border border-slate-100"><h4 class="text-xs font-extrabold text-slate-500 uppercase tracking-wider mb-3">${t}</h4>${inner}</section>`;
    const nb = 'w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30 transition';
    const act = 'text-sm font-bold px-3.5 py-2 rounded-xl border transition';
    document.getElementById('cardBody').innerHTML = `
        <div class="bg-gradient-to-br from-slate-900 to-emerald-950 text-white p-6 rounded-t-3xl">
            <div class="flex items-center justify-between gap-2 mb-4">
                <div class="flex items-center gap-2 text-xs text-slate-300">
                    <button type="button" onclick="cardNav(-1)" ${pos <= 0 ? 'disabled' : ''} aria-label="Попередній" class="${nb}"><i class="fa-solid fa-chevron-left"></i></button>
                    <button type="button" onclick="cardNav(1)" ${pos < 0 || pos >= lastFiltered.length - 1 ? 'disabled' : ''} aria-label="Наступний" class="${nb}"><i class="fa-solid fa-chevron-right"></i></button>
                    ${pos >= 0 ? `<span class="tnum">${pos + 1} / ${lastFiltered.length}</span>` : ''}
                </div>
                <button type="button" onclick="closeCard()" aria-label="Закрити" class="${nb}"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                    <p class="text-xs font-bold text-emerald-300 uppercase tracking-wider">${c.dkCode ? 'ДК 021:2015 · ' + escapeHtml(c.dkCode) + (dirName('dk', c.dkCode) ? ' · ' + escapeHtml(dirName('dk', c.dkCode)) : '') : 'Код ДК не вказано'}</p>
                    <h2 class="text-2xl font-black mt-1 tnum">Договір № ${escapeHtml(c.number || 'б/н')}</h2>
                    <a href="#contacts" onclick="closeCard(); goCounterparty(event, ${idx})" class="text-slate-200 hover:text-white hover:underline text-sm break-words">${escapeHtml(c.counterparty || 'Контрагента не вказано')}</a>${cpMeta(c.counterparty)}
                </div>
                <button type="button" onclick="openStatusMenu(event, ${idx})" title="Змінити статус" class="px-3.5 py-1.5 rounded-full text-sm font-bold ring-1 ${stCls}">${escapeHtml(c.status)} <i class="fa-solid fa-chevron-down text-xs ml-1"></i></button>
            </div>
        </div>
        <div class="p-5 sm:p-6 space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                ${blk('Суми', `<p class="text-2xl font-black text-slate-900 tnum">${money(c.amount)} <span class="text-sm font-semibold text-slate-500">грн</span></p>
                    <p class="text-sm font-semibold text-sky-700 mt-1 tnum">${c.planAmount ? money(c.planAmount) + ' грн (план)' : 'План не вказано'}</p>
                    ${c.dkCode ? `<div class="mt-3"><div class="flex justify-between text-xs font-semibold text-slate-500 mb-1"><span>Ліміт за кодом ДК (${escapeHtml(String(c.startDate).slice(0, 4))})</span><span class="tnum ${up >= 100 ? 'text-rose-600' : up >= WARN_RATIO * 100 ? 'text-amber-600' : ''}">${up}%</span></div>
                    <div class="h-2 bg-slate-200 rounded-full overflow-hidden"><div class="h-full ${up >= 100 ? 'bg-rose-500' : up >= WARN_RATIO * 100 ? 'bg-amber-500' : 'bg-emerald-500'}" style="width:${Math.min(up, 100)}%"></div></div>
                    <p class="text-xs text-slate-500 mt-1 tnum">${Math.round(u).toLocaleString('uk-UA')} з ${LIMIT_THRESHOLD.toLocaleString('uk-UA')} грн (з ПДВ)</p></div>` : ''}`)}
                ${blk('Терміни', `<p class="text-sm font-semibold text-slate-800 tnum">${escapeHtml(fmtD(c.startDate))} → ${escapeHtml(fmtD(c.endDate))}</p>
                    <div class="relative h-2 bg-slate-200 rounded-full mt-4 mb-2"><div class="h-full rounded-full ${days !== null && days < 0 && open ? 'bg-rose-500' : 'bg-emerald-500'}" style="width:${pct}%"></div>
                    <div class="absolute -top-1 w-4 h-4 rounded-full bg-white border-2 border-slate-700 shadow" style="left:calc(${pct}% - 8px)" title="Сьогодні"></div></div>
                    <p class="text-sm font-bold ${dayCls}">${open ? dayTxt : 'Договір не діє'}</p>`)}
            </div>
            ${blk('Додаткові угоди', `${addendaSupported === false ? '<p class="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5 mb-2">Щоб вести додаткові угоди, замініть код у Google Script на <b>apps-script-full.gs</b> і опублікуйте нову версію.</p>' : ''}
                <p class="text-sm text-slate-600 tnum">Початкова сума: <b class="text-slate-800">${money(c.baseAmount ?? c.amount)}</b> · Актуальна: <b class="text-slate-900">${money(c.amount)}</b> грн${c.baseEnd && c.baseEnd !== c.endDate ? `<br>Початковий термін: <b>${escapeHtml(fmtD(c.baseEnd))}</b> · Актуальний: <b>${escapeHtml(fmtD(c.endDate))}</b>` : ''}</p>
                ${adOf(c).map(a => `<div class="flex items-start gap-3 py-2 mt-2 border-t border-slate-200 text-sm"><div class="min-w-0 flex-1"><p class="font-bold text-slate-800">ДУ ${a.number ? '№ ' + escapeHtml(a.number) : ''} <span class="font-medium text-slate-500 tnum">від ${escapeHtml(fmtD(a.date))}</span></p><p class="text-slate-600 tnum">${parseFloat(a.delta) ? `<span class="${parseFloat(a.delta) > 0 ? 'text-emerald-700' : 'text-rose-600'} font-bold">${parseFloat(a.delta) > 0 ? '+' : ''}${money(a.delta)} грн</span>` : ''}${a.newEndDate ? ` · новий термін до ${escapeHtml(fmtD(a.newEndDate))}` : ''}</p>${a.note ? `<p class="text-xs text-slate-500">${escapeHtml(a.note)}</p>` : ''}</div><button type="button" data-aid="${escapeHtml(a.id)}" onclick="deleteAddendum(this.dataset.aid)" aria-label="Видалити додаткову угоду" class="text-slate-500 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"><i class="fa-solid fa-trash"></i></button></div>`).join('')}
                <button type="button" onclick="openAdModal()" class="mt-3 text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3.5 py-2 rounded-xl hover:bg-emerald-100 transition"><i class="fa-solid fa-plus mr-1.5"></i>Додати додаткову угоду</button>`)}
            ${(c.dept || c.owner) ? blk('Підрозділ і відповідальний', `<p class="text-sm text-slate-800">${[c.dept, c.owner].filter(Boolean).map(escapeHtml).join(' · ')}</p>`) : ''}
                    ${blk('Завдання', taskBlock(c))}
                    ${(c.kekv || c.tpkvkmb) ? blk('Бюджетна класифікація', `<div class="grid grid-cols-2 gap-3 text-sm"><div><p class="text-xs text-slate-500">Код КЕКВ</p><p class="font-bold text-slate-800 tnum">${escapeHtml(c.kekv || '—')}</p>${nameLine('kekv', c.kekv)}</div><div><p class="text-xs text-slate-500">ТПКВКМБ</p><p class="font-bold text-slate-800 tnum">${escapeHtml(c.tpkvkmb || '—')}</p>${nameLine('tpk', c.tpkvkmb)}</div></div>`) : ''}
            ${c.notes ? blk('Предмет / примітка', `<p class="text-sm text-slate-700 whitespace-pre-line">${escapeHtml(c.notes)}</p>`) : ''}
            ${blk('Контакти контрагента', ps.length ? ps.map(p => {
                const tel = p.phone.replace(/[^\d+]/g, ''), mail = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(p.email);
                return `<div class="py-2 border-t border-slate-200 first:border-0 text-sm"><p class="font-bold text-slate-800">${escapeHtml(p.person)}${p.position ? ` <span class="font-medium text-slate-500">· ${escapeHtml(p.position)}</span>` : ''}</p>
                    <p class="flex flex-wrap gap-x-4 gap-y-1">${tel ? `<a href="tel:${tel}" class="text-sky-700 hover:underline tnum"><i class="fa-solid fa-phone text-xs mr-1.5"></i>${escapeHtml(p.phone)}</a>` : ''}${mail ? `<a href="mailto:${escapeHtml(p.email)}" class="text-sky-700 hover:underline break-all"><i class="fa-solid fa-envelope text-xs mr-1.5"></i>${escapeHtml(p.email)}</a>` : ''}</p></div>`;
            }).join('') : '<p class="text-sm text-slate-500 italic">Контактів ще немає. Додайте їх на вкладці «Контрагенти».</p>')}
            ${blk('Документи', `${safeUrl(c.link) ? `<a href="${escapeHtml(safeUrl(c.link))}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 text-sm font-bold text-sky-700 hover:underline mb-2"><i class="fa-solid fa-paperclip"></i> Скан-копія договору</a>` : '<p class="text-xs text-slate-500 mb-2">Посилання на скан-копію не вказано.</p>'}
                ${filesSupported === false ? '<p class="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-2.5 mb-2">Щоб прикріплювати файли, замініть код у Google Script на <b>apps-script-full.gs</b> і опублікуйте нову версію.</p>' : ''}
                ${fl.map(f => `<div class="flex items-center gap-3 py-2 border-t border-slate-200 text-sm"><a href="${escapeHtml(safeUrl(f.url))}" target="_blank" rel="noopener noreferrer" class="min-w-0 flex-1 truncate font-semibold text-sky-700 hover:underline"><i class="fa-solid fa-file-word mr-2"></i>${escapeHtml(f.name)}</a><span class="text-xs text-slate-500 shrink-0 tnum">${escapeHtml(f.date)}</span><button type="button" data-fid="${escapeHtml(f.id)}" onclick="deleteAttachment(this.dataset.fid)" aria-label="Видалити файл" class="text-slate-500 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition"><i class="fa-solid fa-trash"></i></button></div>`).join('')}
                <div ondragover="event.preventDefault()" ondrop="event.preventDefault(); uploadCardFile(event.dataTransfer.files[0])" onclick="document.getElementById('cardFile').click()" class="mt-3 border-2 border-dashed border-slate-300 hover:border-emerald-400 hover:bg-emerald-50/40 rounded-xl text-center p-4 text-sm text-slate-500 cursor-pointer transition"><i class="fa-solid fa-cloud-arrow-up mr-1.5"></i> Перетягніть файл (Word, PDF…) або натисніть, щоб вибрати. До 8 МБ.</div>
                <input type="file" id="cardFile" class="hidden" accept=".doc,.docx,.pdf,.xls,.xlsx,.jpg,.jpeg,.png" onchange="uploadCardFile(this.files[0]); this.value=''">`)}
            <div class="flex flex-wrap gap-2 pt-1">
                <button type="button" onclick="closeCard(); editContract(${idx})" class="${act} bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"><i class="fa-solid fa-pen-to-square mr-1.5"></i>Редагувати</button>
                <button type="button" onclick="duplicateContract(${idx})" class="${act} bg-white hover:bg-slate-50 text-slate-700 border-slate-200"><i class="fa-regular fa-clone mr-1.5"></i>Дублювати</button>
                <button type="button" onclick="copyCardText()" class="${act} bg-white hover:bg-slate-50 text-slate-700 border-slate-200"><i class="fa-regular fa-copy mr-1.5"></i>Скопіювати текстом</button>
                <button type="button" onclick="closeCard(); askDeleteContract(${idx})" class="${act} bg-white hover:bg-rose-50 text-rose-600 border-rose-200 ml-auto"><i class="fa-solid fa-trash mr-1.5"></i>Видалити</button>
            </div>
        </div>`;
}
