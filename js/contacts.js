// ===== Контрагенти (контакти) =====
const cNorm = c => ({ id: String(c.id || ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6))),
    company: String(c.company || '').trim(), person: String(c.person || '').trim(), position: String(c.position || '').trim(),
    phone: String(c.phone || '').trim(), email: String(c.email || '').trim(), note: String(c.note || '').trim() });
const cSig = c => [c.id, c.company, c.person, c.position, c.phone, c.email, c.note].join('|');

async function fetchContacts() {
    const d = await (await fetch(GOOGLE_SCRIPT_URL + '?sheet=contacts', { cache: 'no-store' })).json();
    return d && Array.isArray(d.contacts) ? d.contacts.map(cNorm) : null; // старий скрипт повертає масив договорів => null
}
async function loadContacts() {
    try {
        const list = await fetchContacts();
        contactsSupported = list !== null;
        if (list) { contacts = list; saveCache(); }
    } catch (e) { /* лишаємо кеш */ }
    fillLists(); renderContacts();
}
async function mutateContacts(fn) {
    if (!contactsSupported) { showToast('Спочатку підключіть контакти в Google Script (див. попередження на сторінці)', 'error'); return false; }
    if (busy) return false;
    busy = true; showLoading(true);
    try {
        const fresh = await fetchContacts();
        if (!fresh) throw new Error('Google Script не підтримує контакти');
        const next = fn(fresh);
        await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ sheet: 'contacts', data: next }) });
        let chk = null, ok = false;
        for (let i = 0; i < 3 && !ok; i++) {
            await new Promise(r => setTimeout(r, 1000));
            chk = await fetchContacts();
            ok = !!chk && chk.length === next.length && chk.every((c, k) => cSig(c) === cSig(next[k]));
        }
        if (chk) { contacts = chk; saveCache(); fillLists(); renderContacts(); }
        showToast(ok ? 'Контакт збережено та підтверджено' : 'Не вдалося підтвердити збереження. Натисніть «Синхронізація»', ok ? 'success' : 'error');
        return ok;
    } catch (err) { showToast(err.message || 'Помилка збереження', 'error'); return false; }
    finally { busy = false; showLoading(false); }
}

function renderContacts() { renderContactsList(); const dp = document.getElementById('cpDup'); if (dp) dp.innerHTML = dirDupOpen ? cpDupHtml() : ''; }
const cpLine = co => { const r = dirMatch(co); if (!r) return ''; const ex = exOf(r), p = [r.code ? 'ЄДРПОУ ' + r.code : '', ex.iban ? 'IBAN ' + ex.iban : '', ex.vat ? 'платник ПДВ' : ''].filter(Boolean); return p.length ? `<p class="text-xs text-slate-500 mt-0.5 tnum break-all">${escapeHtml(p.join(' · '))}</p>` : ''; };
function renderContactsList() {
    const box = document.getElementById('contactsList');
    document.getElementById('contactsWarn').classList.toggle('hidden', contactsSupported !== false);
    const q = document.getElementById('contactSearch').value.toLowerCase().trim();
    const map = new Map();
    contracts.forEach(c => { if (c.counterparty && !map.has(c.counterparty)) map.set(c.counterparty, []); });
    contacts.forEach(p => { if (!map.has(p.company)) map.set(p.company, []); map.get(p.company).push(p); });
    let list = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], 'uk'));
    if (document.getElementById('onlyNoContacts').checked) list = list.filter(([, p]) => p.length === 0);
    if (q) list = list.filter(([co, p]) => co.toLowerCase().includes(q) || p.some(x => [x.person, x.position, x.phone, x.email].join(' ').toLowerCase().includes(q)));
    document.getElementById('contactsCount').textContent = `Підприємств: ${list.length}`;
    if (!list.length) { box.innerHTML = '<div class="lg:col-span-2 p-12 text-center text-slate-500"><i class="fa-regular fa-address-book text-5xl mb-3 text-slate-300"></i><p class="font-medium">Нічого не знайдено</p></div>'; return; }
    const act = 'text-slate-500 hover:text-emerald-600 p-1.5 rounded-lg hover:bg-emerald-50 transition';
    box.innerHTML = list.map(([co, ps]) => `
        <div class="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5">
            <div class="flex justify-between items-start gap-3 mb-3">
                <div class="min-w-0"><h3 class="font-extrabold text-slate-800 leading-snug break-words">${escapeHtml(co)}</h3>${statLine(co)}${cpLine(co)}</div>
                <div class="no-print shrink-0 flex flex-wrap gap-1.5 justify-end"><button type="button" data-act="add" data-co="${escapeHtml(co)}" class="no-print shrink-0 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg hover:bg-emerald-100 transition"><i class="fa-solid fa-plus"></i> Контакт</button><button type="button" data-act="card" data-co="${escapeHtml(co)}" class="text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-lg hover:bg-slate-50 transition">Картка</button><button type="button" data-act="req" data-co="${escapeHtml(co)}" class="text-xs font-bold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-lg hover:bg-slate-50 transition">Реквізити</button></div>
            </div>
            ${ps.length ? ps.map(p => {
                const tel = p.phone.replace(/[^\d+]/g, '');
                const mail = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(p.email);
                return `<div class="py-2.5 border-t border-slate-100 flex justify-between gap-2">
                    <div class="min-w-0 text-sm space-y-0.5">
                        <div class="font-bold text-slate-800">${escapeHtml(p.person)}${p.position ? ` <span class="font-medium text-slate-500">· ${escapeHtml(p.position)}</span>` : ''}</div>
                        ${p.phone ? `<div class="tnum">${tel ? `<a href="tel:${tel}" class="text-sky-700 hover:underline"><i class="fa-solid fa-phone text-xs mr-1.5"></i>${escapeHtml(p.phone)}</a>` : escapeHtml(p.phone)}</div>` : ''}
                        ${p.email ? `<div class="break-all">${mail ? `<a href="mailto:${escapeHtml(p.email)}" class="text-sky-700 hover:underline"><i class="fa-solid fa-envelope text-xs mr-1.5"></i>${escapeHtml(p.email)}</a>` : escapeHtml(p.email)}</div>` : ''}
                        ${p.note ? `<div class="text-xs text-slate-500">${escapeHtml(p.note)}</div>` : ''}
                    </div>
                    <div class="no-print shrink-0 whitespace-nowrap">
                        <button type="button" data-act="edit" data-id="${escapeHtml(p.id)}" aria-label="Редагувати" class="${act}"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button type="button" data-act="del" data-id="${escapeHtml(p.id)}" aria-label="Видалити" class="${act.replace(/emerald/g, 'rose')}"><i class="fa-solid fa-trash"></i></button>
                    </div></div>`;
            }).join('') : '<p class="text-sm text-slate-500 italic border-t border-slate-100 pt-3">Контактів ще немає</p>'}
        </div>`).join('');
}
document.getElementById('contactsList').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    if (b.dataset.act === 'add') openContactModal(null, b.dataset.co);
    else if (b.dataset.act === 'card') openCpCardFor(b.dataset.co);
    else if (b.dataset.act === 'req') editCpRequisites(b.dataset.co);
    else if (b.dataset.act === 'edit') openContactModal(contacts.find(c => c.id === b.dataset.id));
    else if (b.dataset.act === 'del') {
        const p = contacts.find(c => c.id === b.dataset.id);
        if (p && confirm(`Видалити контакт «${p.person}» (${p.company})?`)) mutateContacts(l => l.filter(c => c.id !== p.id));
    }
});
function openContactModal(p, company) {
    document.getElementById('contactForm').reset();
    const set = (id, v) => { document.getElementById(id).value = v || ''; };
    set('cId', p && p.id); set('cCompany', p ? p.company : company); set('cPerson', p && p.person); set('cPosition', p && p.position);
    set('cPhone', p && p.phone); set('cEmail', p && p.email); set('cNote', p && p.note);
    document.getElementById('contactFormTitle').textContent = p ? 'Редагувати контакт' : 'Новий контакт';
    const m = document.getElementById('contactModal'); m.classList.remove('hidden'); m.classList.add('flex');
    document.getElementById(company ? 'cPerson' : 'cCompany').focus();
}
function closeContactModal() {
    const m = document.getElementById('contactModal'); m.classList.add('hidden'); m.classList.remove('flex');
}
document.getElementById('contactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = id => document.getElementById(id).value;
    const item = cNorm({ id: v('cId'), company: v('cCompany'), person: v('cPerson'), position: v('cPosition'), phone: v('cPhone'), email: v('cEmail'), note: v('cNote') });
    const btn = document.getElementById('cSubmit'); btn.disabled = true;
    const ok = await mutateContacts(l => {
        const i = l.findIndex(c => c.id === item.id);
        if (i >= 0) l[i] = item; else l.push(item);
        return l;
    });
    btn.disabled = false;
    if (ok) closeContactModal();
});
