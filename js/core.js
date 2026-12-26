let contracts = [];
let currentPage = 1;
let pageSize = 10;
let activeQuickFilter = 'all';
let sortKey = 'startDate';
let sortAsc = false;
let deletingTargetIndex = -1;
let lastFiltered = [];
let busy = false;
let dkLimitsExpanded = false;
let dkLimitsShowAll = false;

function toggleDkLimitsPanel() {
    dkLimitsExpanded = !dkLimitsExpanded;
    document.getElementById('dkLimitsPanel').classList.toggle('hidden', !dkLimitsExpanded);
    document.getElementById('dkLimitsChevron').classList.toggle('rotate-180', dkLimitsExpanded);
}

function toggleDkLimitsShowAll() {
    dkLimitsShowAll = !dkLimitsShowAll;
    renderDkLimits();
}

function showLoading(show) {
    const overlay = document.getElementById('loadingOverlay');
    if (show) overlay.classList.remove('hidden');
    else overlay.classList.add('hidden');
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    const bgClass = type === 'success' ? 'bg-emerald-600' : type === 'error' ? 'bg-rose-600' : 'bg-slate-800';
    toast.className = `${bgClass} text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-xl flex items-center gap-2 toast opacity-0 transform translate-y-2`;
    toast.innerHTML = `<i class="fa-solid ${type === 'success' ? 'fa-circle-check' : type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info'} text-sm"></i> ${escapeHtml(message)}`;
    
    container.appendChild(toast);
    setTimeout(() => toast.classList.remove('opacity-0', 'translate-y-2'), 10);
    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-2');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function normalize(c) {
    const d = v => {
        if (!v) return '';
        const str = String(v);
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        const t = new Date(str);
        if (isNaN(t)) return str;
        return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    };
    return { ...c,
        number: String(c.number ?? '').trim(), dkCode: String(c.dkCode ?? '').trim(),
        counterparty: String(c.counterparty ?? '').trim(),
        amount: parseFloat(c.amount) || 0, planAmount: parseFloat(c.planAmount) || 0,
        startDate: d(c.startDate), endDate: d(c.endDate), status: ({ 'Завершена': 'Завершено' })[c.status] || c.status || 'Діє',
        link: String(c.link || '').trim(), notes: String(c.notes || '').trim(),
        kekv: String(c.kekv ?? '').trim(), tpkvkmb: String(c.tpkvkmb ?? '').trim(),
        dept: String(c.dept ?? '').trim(), owner: String(c.owner ?? '').trim() };
}
const keyOf = c => [c.number, c.counterparty, c.startDate, c.dkCode].map(v => String(v || '').trim()).join('|');
const sigOf = c => keyOf(c) + '|' + [c.amount, c.planAmount, c.endDate, c.status, c.link, c.notes, c.kekv, c.tpkvkmb, c.dept, c.owner].join('|');
const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';

async function fetchServer() {
    const res = await fetch(GOOGLE_SCRIPT_URL, { cache: 'no-store' });
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Некоректна відповідь сервера');
    return data.map(normalize);
}

function refreshAll() {
    prepAddenda(); updateStats(); updateYearFilter(); populateCounterpartyFilter(); populateExtraFilters(); applyPendingState(); renderAnalytics(); renderContracts(); renderDkLimits(); fillLists(); renderContacts(); renderBlanks(); renderCard(); renderDirectories(); renderTasksBadge(); renderTasksModal(); renderBudgetPage();
}

async function loadFromGoogleSheets(manual = true) {
    showLoading(true);
    try {
        contracts = await fetchServer();
        refreshAll(); saveCache(); loadContacts(); loadFiles(); loadAddenda(); loadExtras();
        if (manual) showToast('Дані оновлено з Google Таблиці');
    } catch (err) {
        showToast('Помилка при зчитуванні даних з хмари', 'error');
    } finally {
        showLoading(false);
    }
}

// Безпечна зміна: беремо свіжі дані з сервера, застосовуємо зміну, зберігаємо і перевіряємо результат
async function mutate(fn) {
    if (busy) return false;
    busy = true; showLoading(true);
    try {
        const next = fn(await fetchServer());
        await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(next) });
        let check = null, ok = false;
        for (let i = 0; i < 3 && !ok; i++) {
            await new Promise(r => setTimeout(r, 1000));
            check = await fetchServer();
            ok = check.length === next.length && check.every((c, k) => sigOf(c) === sigOf(next[k]));
        }
        contracts = check; refreshAll(); saveCache();
        if (ok) { showToast('Збережено та підтверджено у Google Таблиці'); return true; }
        showToast('Не вдалося підтвердити збереження. Перевірте дані кнопкою «Синхронізація»', 'error');
        return false;
    } catch (err) {
        showToast(err.message || 'Помилка збереження в хмару', 'error');
        return false;
    } finally {
        busy = false; showLoading(false);
    }
}

function updateStats() {
    const act = contracts.filter(c => c.status === 'Діє');
    const sum = act.reduce((a, c) => a + (parseFloat(c.amount) || 0), 0);
    let expired = 0, expiring = 0;
    act.forEach(c => {
        const d = getDaysUntilEnd(c.endDate);
        if (d === null) return;
        if (d < 0) expired++; else if (d <= 30) expiring++;
    });
    const set = (id, v) => { document.getElementById(id).innerText = v; };
    set('statActive', act.length);
    set('statActiveSum', sum.toLocaleString('uk-UA', { minimumFractionDigits: 2 }) + ' грн');
    set('statExpiring', expiring);
    set('statExpired', expired);

    const yr = String(new Date().getFullYear());
    const g = calcGroups(contracts.filter(c => String(c.startDate || '').slice(0, 4) === yr));
    const near = Object.values(g).filter(o => o.eff >= LIMIT_THRESHOLD * WARN_RATIO).length;
    const parts = [];
    if (expired) parts.push(`<button type="button" onclick="cardFilter('expired')" class="underline font-bold">${expired} прострочених</button>`);
    if (near) parts.push(`<button type="button" onclick="openDkPanel()" class="underline font-bold">${near} код(ів) ДК біля ліміту або понад ліміт (${yr})</button>`);
    const tn = taskAttention();
    if (tn.n) parts.push(`<button type="button" onclick="openTasks()" class="underline font-bold">${tn.n} завдань потребують уваги${tn.od ? ` (прострочено: ${tn.od})` : ''}</button>`);
    const bo = budgetOver(new Date().getFullYear());
    if (bo.length) parts.push(`<button type="button" onclick="openBudget()" class="underline font-bold">${bo.length} кодів КЕКВ/ТПКВКМБ перевищують асигнування</button>`);
    const strip = document.getElementById('alertStrip');
    strip.classList.toggle('hidden', parts.length === 0);
    strip.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i><span class="font-semibold">Потребує уваги:</span>' + parts.join('<span class="opacity-40">·</span>');
}

function cardFilter(t) {
    document.getElementById('filterStatus').value = t === 'active' ? 'Діє' : 'Усі';
    setQuickFilter(t === 'active' ? 'all' : t);
}

function openDkPanel() {
    if (!dkLimitsExpanded) toggleDkLimitsPanel();
    document.getElementById('dkLimitsPanel').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetFilters() {
    resetAdv();
    document.getElementById('searchInput').value = '';
    ['filterYear', 'filterStatus', 'filterCounterparty', 'filterKekv', 'filterTpkvkmb', 'filterDept', 'filterOwner'].forEach(id => { document.getElementById(id).value = 'Усі'; });
    setQuickFilter('all');
}

function updateFilterBadge() {
    renderChips();
    const n = [document.getElementById('searchInput').value.trim(), ...['filterYear', 'filterStatus', 'filterCounterparty', 'filterKekv', 'filterTpkvkmb', 'filterDept', 'filterOwner'].map(id => document.getElementById(id).value !== 'Усі' ? 1 : '')]
        .filter(Boolean).length + (activeQuickFilter !== 'all' ? 1 : 0) + advCount();
    const b = document.getElementById('resetFiltersBtn');
    b.classList.toggle('hidden', n === 0);
    b.innerHTML = `<i class="fa-solid fa-xmark"></i> Скинути (${n})`;
}

function calcGroups(source) {
    const g = {};
    source.forEach(c => {
        const dk = c.dkCode ? c.dkCode.trim() : 'Не вказано';
        const o = g[dk] || (g[dk] = { count: 0, total: 0, plan: 0, eff: 0 });
        const a = parseFloat(c.amount) || 0, p = parseFloat(c.planAmount) || 0;
        o.count++; o.total += a; o.plan += p; o.eff += p > 0 ? p + dPart(c) * (1 + VAT_RATE) : a * (1 + VAT_RATE);
    });
    return g;
}

function renderDkLimits() {
    const tbody = document.getElementById('dkLimitsTable');
    tbody.innerHTML = '';

    const yearFilter = document.getElementById('dkLimitsYearFilter').value;
    const source = yearFilter === 'Усі' ? contracts : contracts.filter(c => c.startDate && new Date(c.startDate).getFullYear().toString() === yearFilter);

    const grouped = calcGroups(source);
    const rows = Object.keys(grouped).map(dk => {
        const item = grouped[dk];
        const effectiveSum = item.eff;
        const percent = Math.round(effectiveSum / LIMIT_THRESHOLD * 100);
        return { dk, item, effectiveSum, percent, isProblem: effectiveSum >= LIMIT_THRESHOLD * WARN_RATIO };
    });

    const totalCount = rows.length;
    const problemRows = rows.filter(r => r.isProblem);
    const problemCount = problemRows.length;

    // Бейдж/підсумок у заголовку — видно навіть коли панель згорнута
    const badge = document.getElementById('dkLimitsAlertBadge');
    if (problemCount > 0) {
        badge.textContent = `${problemCount} потребує${problemCount === 1 ? '' : (problemCount < 5 ? 'ють' : 'є')} уваги`;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
    document.getElementById('dkLimitsSummary').textContent = totalCount > 0 ? `Кодів: ${totalCount}` : '';

    const showAllBtn = document.getElementById('dkLimitsShowAllBtn');
    if (problemCount === 0 || problemCount === totalCount) {
        showAllBtn.classList.add('hidden');
    } else {
        showAllBtn.classList.remove('hidden');
        showAllBtn.textContent = dkLimitsShowAll ? `Лише проблемні (${problemCount})` : `Показати всі (${totalCount})`;
    }

    const visibleRows = (dkLimitsShowAll || problemCount === 0) ? rows : problemRows;

    if (totalCount === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-slate-500 italic">Немає договорів для розрахунку лімітів${yearFilter !== 'Усі' ? ' за ' + yearFilter + ' рік' : ''}</td></tr>`;
        return;
    }
    if (visibleRows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="p-4 text-center text-emerald-600 font-semibold"><i class="fa-solid fa-circle-check"></i> Усі коди в межах ліміту</td></tr>`;
        return;
    }

    visibleRows.forEach(({ dk, item, effectiveSum, percent }) => {
        let statusBadge = '';
        let progressColor = 'bg-emerald-500';

        if (effectiveSum > LIMIT_THRESHOLD) {
            statusBadge = `<span class="px-2.5 py-1 text-xs font-bold rounded-lg bg-rose-100 text-rose-700 border border-rose-200"><i class="fa-solid fa-triangle-exclamation"></i> Перевищено (>100k)</span>`;
            progressColor = 'bg-rose-500';
        } else if (effectiveSum >= LIMIT_THRESHOLD * WARN_RATIO) {
            statusBadge = `<span class="px-2.5 py-1 text-xs font-bold rounded-lg bg-amber-100 text-amber-700 border border-amber-200"><i class="fa-solid fa-triangle-exclamation"></i> Увага (80%+)</span>`;
            progressColor = 'bg-amber-500';
        } else {
            statusBadge = `<span class="px-2.5 py-1 text-xs font-bold rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-200"><i class="fa-solid fa-check"></i> В нормі</span>`;
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="p-2.5 font-mono font-bold text-slate-800 text-xs">${escapeHtml(dk)}</td>
            <td class="p-2.5 text-slate-600 text-xs">${item.count} дог.</td>
            <td class="p-2.5 font-bold text-slate-700 text-xs">${item.total.toLocaleString('uk-UA', {minimumFractionDigits: 2})} грн</td>
            <td class="p-2.5 font-bold text-xs ${effectiveSum > LIMIT_THRESHOLD ? 'text-rose-600' : 'text-slate-800'}">${item.plan.toLocaleString('uk-UA', {minimumFractionDigits: 2})} грн</td>
            <td class="p-2.5 w-48">
                <div class="flex items-center gap-2">
                    <div class="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                        <div class="${progressColor} h-full" style="width: ${Math.min(percent, 100)}%"></div>
                    </div>
                    <span class="text-xs text-slate-500 font-bold">${percent}%</span>
                </div>
            </td>
            <td class="p-2.5">${statusBadge}</td>
        `;
        tbody.appendChild(tr);
    });
}

function checkDkLimitLive() {
    const dk = document.getElementById('dkCode').value.trim();
    const amount = parseFloat(document.getElementById('amount').value) || 0;
    const planAmount = parseFloat(document.getElementById('planAmount').value) || 0;
    const editIdx = parseInt(document.getElementById('editIndex').value);
    const alertBox = document.getElementById('limitAlert');

    if (!dk) {
        alertBox.classList.add('hidden');
        return;
    }

    const yr = (document.getElementById('startDate').value || new Date().toISOString()).slice(0, 4);
    const sameDk = contracts.filter((c, idx) => idx !== editIdx && (c.dkCode || '').trim() === dk && String(c.startDate || '').slice(0, 4) === yr);
    const currentSum = sameDk.reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0);
    const currentPlanSum = sameDk.length ? calcGroups(sameDk)[dk].eff : 0;
    const formDelta = (editIdx >= 0 && contracts[editIdx]) ? dPart(contracts[editIdx]) : 0;
    const newTotal = currentSum + amount + formDelta;
    const newTotalVat = newTotal * (1 + VAT_RATE);
    const newRowPlan = (planAmount > 0 ? planAmount : (amount * (1 + VAT_RATE))) + formDelta * (1 + VAT_RATE);
    const newPlanTotal = currentPlanSum + newRowPlan;
    alertBox.classList.remove('hidden');

    // Ліміт 100 тис. грн порівнюється із сумою по плану (правило "плануємо з ПДВ" з 1 липня 2026)
    if (newPlanTotal > LIMIT_THRESHOLD) {
        alertBox.className = "p-3 rounded-xl text-xs bg-rose-50 border border-rose-200 text-rose-800 space-y-0.5";
        alertBox.innerHTML = `
            <div class="font-bold flex items-center gap-1.5"><i class="fa-solid fa-triangle-exclamation text-rose-600"></i> Увага! Перевищення ліміту!</div>
            <div>Факт по ДК <b>${escapeHtml(dk)}</b>: ${newTotal.toLocaleString('uk-UA')} грн без ПДВ (${newTotalVat.toLocaleString('uk-UA')} грн з ПДВ).</div>
            <div>По плану буде: <b>${newPlanTotal.toLocaleString('uk-UA')} грн</b> (поріг перевищено на ${(newPlanTotal - LIMIT_THRESHOLD).toLocaleString('uk-UA')} грн).</div>
        `;
    } else if (newPlanTotal >= LIMIT_THRESHOLD * WARN_RATIO) {
        alertBox.className = "p-3 rounded-xl text-xs bg-amber-50 border border-amber-200 text-amber-800 space-y-0.5";
        alertBox.innerHTML = `
            <div class="font-bold flex items-center gap-1.5"><i class="fa-solid fa-circle-exclamation text-amber-600"></i> Наближення до ліміту</div>
            <div>Факт по ДК <b>${escapeHtml(dk)}</b>: ${newTotal.toLocaleString('uk-UA')} грн без ПДВ. По плану складе <b>${newPlanTotal.toLocaleString('uk-UA')} грн</b> з 100 000 грн.</div>
        `;
    } else {
        alertBox.className = "p-3 rounded-xl text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-0.5";
        alertBox.innerHTML = `
            <div class="font-bold flex items-center gap-1.5"><i class="fa-solid fa-shield-check text-emerald-600"></i> У межах ліміту</div>
            <div>Факт по ДК <b>${escapeHtml(dk)}</b>: ${newTotal.toLocaleString('uk-UA')} грн без ПДВ. По плану складе <b>${newPlanTotal.toLocaleString('uk-UA')} грн</b>. Залишок до ліміту: ${(LIMIT_THRESHOLD - newPlanTotal).toLocaleString('uk-UA')} грн.</div>
        `;
    }
}

function populateYearSelect(selectId) {
    const yearSelect = document.getElementById(selectId);
    const currentSelected = yearSelect.value;
    const years = new Set();
    contracts.forEach(c => { if (c.startDate) years.add(new Date(c.startDate).getFullYear()); });

    yearSelect.innerHTML = '<option value="Усі">Усі роки</option>';
    Array.from(years).sort((a, b) => b - a).forEach(y => {
        const opt = document.createElement('option');
        opt.value = y;
        opt.innerText = y + ' рік';
        if (y.toString() === currentSelected) opt.selected = true;
        yearSelect.appendChild(opt);
    });
}

function populateCounterpartyFilter() {
    const select = document.getElementById('filterCounterparty');
    const currentSelected = select.value;
    const names = new Set();
    contracts.forEach(c => { if (c.counterparty) names.add(c.counterparty.trim()); });

    select.innerHTML = '<option value="Усі">Усі контрагенти</option>';
    Array.from(names).sort((a, b) => a.localeCompare(b, 'uk')).forEach(name => {
        const opt = document.createElement('option');
        opt.value = name;
        opt.innerText = name;
        if (name === currentSelected) opt.selected = true;
        select.appendChild(opt);
    });
}

function updateYearFilter() {
    populateYearSelect('filterYear');
    populateYearSelect('dkLimitsYearFilter');
}

function getDaysUntilEnd(endDateStr) {
    if (!endDateStr) return null;
    const today = new Date(); today.setHours(0,0,0,0);
    return Math.ceil((new Date(endDateStr) - today) / (1000 * 60 * 60 * 24));
}

function setQuickFilter(type) {
    activeQuickFilter = type;
    ['all', 'expired', 'expiring', 'nofile'].forEach(f => {
        const btn = document.getElementById(`qf-${f}`);
        if (f === type) {
            btn.className = "px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-600 text-white transition";
        } else {
            btn.className = "px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition";
        }
    });
    onFilterChange();
}

function toggleSort(key) {
    if (sortKey === key) sortAsc = !sortAsc; else { sortKey = key; sortAsc = true; }
    ['number', 'counterparty', 'amount', 'endDate'].forEach(k => {
        const i = document.getElementById('sortIcon-' + k);
        if (i) i.className = 'fa-solid ml-1 ' + (k === sortKey ? (sortAsc ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort');
    });
    renderContracts();
}

function onFilterChange() { currentPage = 1; renderContracts(); }
function onPageSizeChange() { pageSize = parseInt(document.getElementById('pageSizeSelect').value); currentPage = 1; renderContracts(); }

function renderContracts() {
    const tbody = document.getElementById('contractTable');
    const emptyState = document.getElementById('emptyState');
    const search = document.getElementById('searchInput').value.toLowerCase();
    const filterStatus = document.getElementById('filterStatus').value;
    const filterYear = document.getElementById('filterYear').value;
    const filterCounterparty = document.getElementById('filterCounterparty').value;
    const groupStats = {};
    const filterKekv = document.getElementById('filterKekv').value, filterTpk = document.getElementById('filterTpkvkmb').value, filterDept = document.getElementById('filterDept').value, filterOwner = document.getElementById('filterOwner').value;
    updateFilterBadge();
    prepMarks();

    tbody.innerHTML = '';

    let filtered = contracts.filter(item => {
        const matchesSearch = String(item.number || '').toLowerCase().includes(search) || 
                             (item.dkCode && item.dkCode.toLowerCase().includes(search)) || 
                             (item.counterparty && item.counterparty.toLowerCase().includes(search)) ||
        (item.kekv && item.kekv.includes(search)) || (item.tpkvkmb && item.tpkvkmb.includes(search)) ||
        (item.dept && item.dept.toLowerCase().includes(search)) || (item.owner && item.owner.toLowerCase().includes(search));
        const matchesStatus = filterStatus === 'Усі' || item.status === filterStatus;
        const matchesYear = filterYear === 'Усі' || (item.startDate && new Date(item.startDate).getFullYear().toString() === filterYear);
        const matchesCounterparty = filterCounterparty === 'Усі' || (item.counterparty && item.counterparty.trim() === filterCounterparty);
    const matchesKekv = filterKekv === 'Усі' || item.kekv === filterKekv;
    const matchesTpk = filterTpk === 'Усі' || item.tpkvkmb === filterTpk;
    const matchesDept = filterDept === 'Усі' || item.dept === filterDept;
    const matchesOwner = filterOwner === 'Усі' || item.owner === filterOwner;
        
        let matchesQuick = true;
        const daysLeft = getDaysUntilEnd(item.endDate);
        if (activeQuickFilter === 'expired') matchesQuick = item.status === 'Діє' && daysLeft !== null && daysLeft < 0;
        else if (activeQuickFilter === 'expiring') matchesQuick = item.status === 'Діє' && daysLeft !== null && daysLeft >= 0 && daysLeft <= 30;
        else if (activeQuickFilter === 'nofile') matchesQuick = !item.link || item.link.trim() === '';

        return matchesSearch && matchesStatus && matchesYear && matchesCounterparty && matchesKekv && matchesTpk && matchesDept && matchesOwner && matchesQuick && matchesAdv(item);
    });

    filtered.sort((a, b) => {
        if (sortKey === 'urgency') { const o = x => (x.status === 'Діє' || x.status === 'На підписанні') ? 0 : 1; return o(a) - o(b) || String(a.endDate || '9999').localeCompare(String(b.endDate || '9999')); }
        let valA = a[sortKey] || '';
        let valB = b[sortKey] || '';
        if (sortKey === 'amount') { valA = parseFloat(valA) || 0; valB = parseFloat(valB) || 0; }
        if (sortKey === 'number' || sortKey === 'counterparty') return String(valA).localeCompare(String(valB), 'uk', { numeric: true }) * (sortAsc ? 1 : -1);
        if (valA < valB) return sortAsc ? -1 : 1;
        if (valA > valB) return sortAsc ? 1 : -1;
        return 0;
    });

    if (groupBy) {
        filtered.sort((a, b) => groupKey(a).localeCompare(groupKey(b), 'uk', { numeric: true }));
        filtered.forEach(c => { const k = groupKey(c), o = groupStats[k] || (groupStats[k] = { n: 0, sum: 0, plan: 0 }); o.n++; o.sum += c.amount; o.plan += parseFloat(c.planAmount) || 0; });
    }
    lastFiltered = filtered; renderSelBar();
    const sumFiltered = filtered.reduce((acc, c) => acc + (parseFloat(c.amount) || 0), 0);
    const planFiltered = filtered.reduce((acc, c) => acc + (parseFloat(c.planAmount) || 0), 0);
    document.getElementById('filteredSum').innerText = sumFiltered.toLocaleString('uk-UA', { minimumFractionDigits: 2 }) + ' грн';
    document.getElementById('filteredSumVat').innerText = planFiltered.toLocaleString('uk-UA', { minimumFractionDigits: 2 }) + ' грн (план)';
    document.getElementById('resultCountInfo').innerText = `Знайдено: ${filtered.length}`;
    const bySt = {}; filtered.forEach(c => { bySt[c.status] = (bySt[c.status] || 0) + (parseFloat(c.amount) || 0); });
    document.getElementById('filteredByStatus').innerHTML = Object.entries(bySt).map(([k, v]) => `${escapeHtml(k)}: <span class="tnum text-slate-700">${v.toLocaleString('uk-UA', { minimumFractionDigits: 2 })}</span>`).join(' · ');

    if (filtered.length === 0) {
        emptyState.innerHTML = '<div class="p-12 text-center text-slate-500"><i class="fa-regular fa-folder-open text-5xl mb-3 text-slate-300"></i><p class="font-medium mb-3">Нічого не знайдено</p><button type="button" onclick="resetFilters()" class="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-2 rounded-xl hover:bg-emerald-100 transition">Скинути фільтри</button></div>';
    emptyState.classList.remove('hidden');
    document.getElementById('paginationBar').classList.add('hidden');
        return;
    } else {
        emptyState.classList.add('hidden');
        document.getElementById('paginationBar').classList.remove('hidden');
    }

    const perPage = groupBy ? filtered.length : pageSize;
    const totalPages = Math.ceil(filtered.length / perPage);
    if (currentPage > totalPages) currentPage = totalPages;
    
    const startIdx = (currentPage - 1) * pageSize;
    const pageItems = filtered.slice(startIdx, startIdx + perPage);

    document.getElementById('pageInfo').innerText = `Сторінка ${currentPage} з ${totalPages || 1}`;
    document.getElementById('resultCountInfo').innerText = `Показано ${startIdx + 1}–${startIdx + pageItems.length} з ${filtered.length}`;
    document.getElementById('paginationBar').classList.toggle('hidden', !!groupBy);
    document.getElementById('prevPageBtn').disabled = currentPage === 1;
    document.getElementById('nextPageBtn').disabled = currentPage === totalPages || totalPages === 0;

    let lastG = null;
    pageItems.forEach((item) => {
        if (groupBy) { const gk = groupKey(item); if (gk !== lastG) { lastG = gk; tbody.appendChild(groupRow(gk, groupStats[gk])); } }
        const actualIndex = contracts.indexOf(item);
        const tr = document.createElement('tr');
        tr.className = 'group hover:bg-slate-100/60 transition-colors border-b border-slate-100 cursor-pointer';
        tr.onclick = (e) => {
            if (!e.target.closest('button') && !e.target.closest('a')) openCard(actualIndex);
        };

        let statusBadge = '';
        if (item.status === 'Діє') {
            statusBadge = `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"><span class="h-2 w-2 rounded-full bg-emerald-500"></span>Діє</span>`;
        } else if (item.status === 'На підписанні') {
            statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">На підписанні</span>`;
        } else if (item.status === 'Розірвано') {
            statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Розірвано</span>`;
        } else {
            statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">Завершено</span>`;
        }

        statusBadge = statusDot(item.status);
        const daysLeft = getDaysUntilEnd(item.endDate);
        let daysLeftBadge = '<span class="text-xs text-slate-300">—</span>';
        let rowBorderClass = '';
        const isOpenStatus = item.status === 'Діє' || item.status === 'На підписанні';
        if (isOpenStatus && daysLeft !== null) {
            if (daysLeft < 0) {
                daysLeftBadge = `<span class="inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200"><i class="fa-solid fa-triangle-exclamation"></i> Прострочено на ${Math.abs(daysLeft)} дн.</span>`;
                if (item.status === 'Діє') rowBorderClass = 'border-l-4 border-l-rose-500 row-overdue';
            } else if (daysLeft <= 30) {
                daysLeftBadge = `<span class="inline-flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200"><i class="fa-solid fa-clock"></i> Залишилось ${daysLeft} дн.</span>`;
                if (item.status === 'Діє') rowBorderClass = 'border-l-4 border-l-amber-500';
            } else {
                daysLeftBadge = `<span class="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200"><i class="fa-solid fa-calendar-days"></i> Залишилось ${daysLeft} дн.</span>`;
            }
        }
        if (!rowBorderClass && ['Завершено', 'Завершена', 'Розірвано'].includes(item.status)) rowBorderClass = 'border-l-4 border-l-slate-300';
    if (rowBorderClass) tr.className += ' ' + rowBorderClass;

        const docLinkHtml = safeUrl(item.link) ? `<a href="${escapeHtml(safeUrl(item.link))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="text-slate-500 hover:text-sky-600 hover:bg-sky-50 p-2 rounded-lg border border-transparent hover:border-sky-100 transition inline-flex items-center" title="Відкрити файл"><i class="fa-solid fa-paperclip"></i></a>` : '<span class="text-slate-300 text-xs">—</span>';

        tr.innerHTML = `
            <td data-label="№" class="p-3 pl-4 align-top overflow-hidden">
                <div class="flex items-start gap-1.5"><input type="checkbox" class="row-sel shrink-0 accent-emerald-600 mt-1" data-key="${escapeHtml(keyOf(item))}" ${selected.has(keyOf(item)) ? 'checked' : ''} onclick="event.stopPropagation(); toggleSel(this.dataset.key, this.checked)" aria-label="Вибрати договір"><div class="min-w-0"><div class="font-bold text-slate-900 text-sm leading-snug [overflow-wrap:anywhere]" title="${escapeHtml(String(item.number))}">${item.number ? hl(item.number) : '<span class="font-normal text-slate-400">б/н</span>'}</div><div class="flex flex-wrap items-center gap-1 mt-0.5"><button type="button" data-key="${escapeHtml(keyOf(item))}" onclick="toggleExpand(event, this.dataset.key)" aria-label="Показати деталі" class="shrink-0 text-slate-400 hover:text-emerald-600 transition"><i class="fa-solid ${expanded.has(keyOf(item)) ? 'fa-chevron-down' : 'fa-chevron-right'} text-[10px]"></i></button>${issueIcon(item)}${adBadge(item)}${taskBadge(item)}<button type="button" data-copy="${escapeHtml(String(item.number))}" onclick="copyText(event, this)" class="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-emerald-600 transition" title="Копіювати номер"><i class="fa-regular fa-copy text-xs"></i></button></div></div></div>
            </td>
            <td data-label="Код ДК" class="p-3 align-top overflow-hidden" onclick="event.stopPropagation()" ondblclick="openQuickEdit(event, ${actualIndex})" title="Подвійний клік: змінити КЕКВ / ТПКВКМБ">
            <div class="text-xs font-mono font-semibold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded inline-block border border-emerald-100 truncate max-w-full">
                    <button type="button" data-v="${escapeHtml(item.dkCode || '')}" onclick="setSearch(event, this.dataset.v)" class="hover:underline" title="${escapeHtml(dirName('dk', item.dkCode) || 'Фільтр за цим кодом')}">${dkDot(item)}${hl(item.dkCode || '—')}</button>
            </div>
            ${kekvChips(item)}
            </td>
            <td data-label="Контрагент" class="p-3 align-top overflow-hidden">
                <a href="#contacts" onclick="goCounterparty(event, ${actualIndex})" class="block font-semibold text-slate-800 hover:text-emerald-700 hover:underline text-sm leading-snug break-words" title="Відкрити картку контрагента">${hl(item.counterparty)}</a>
                ${item.notes ? `<div class="text-xs text-slate-500 mt-0.5 line-clamp-2">${hl(item.notes)}</div>` : ''}
                ${(item.dept || item.owner) ? `<div class="text-xs text-slate-500 mt-0.5">${[item.dept, item.owner].filter(Boolean).map(escapeHtml).join(' · ')}</div>` : ''}
            </td>
            <td data-label="Сума" class="p-3 align-top whitespace-nowrap text-right tnum">
                <div class="font-bold text-slate-900 text-sm cursor-copy" title="Клік — скопіювати суму" data-copy="${Number(item.amount)}" onclick="copyText(event, this)">${Number(item.amount).toLocaleString('uk-UA', { minimumFractionDigits: 2 })} <span class="text-xs font-normal text-slate-500">грн</span></div>
                ${item.adCount && item.amount !== item.baseAmount ? (d => `<div class="text-xs mt-0.5 ${d >= 0 ? 'text-emerald-700' : 'text-rose-600'}" title="Початкова сума та зміна за додатковими угодами">було ${Number(item.baseAmount).toLocaleString('uk-UA')} → ${d >= 0 ? '+' : '−'}${Math.abs(d).toLocaleString('uk-UA')}</div>`)(item.amount - item.baseAmount) : ''}
                ${item.planAmount ? `<div class="text-xs text-slate-500 mt-0.5">план ${Number(item.planAmount).toLocaleString('uk-UA', { minimumFractionDigits: 2 })}</div>` : ''}
            </td>
            <td data-label="Термін дії" class="p-3 align-top whitespace-nowrap">
                <div class="text-xs text-slate-600 tnum">${formatDate(item.startDate)} → ${formatDate(item.endDate)}</div>
                ${termBar(item)}
            </td>
            <td data-label="Скан" class="p-3 align-top">${docLinkHtml}</td>
            <td data-label="Статус" class="p-3 align-top"><div><button type="button" onclick="openStatusMenu(event, ${actualIndex})" class="rounded-full" title="Змінити статус">${statusBadge}</button></div></td>
            <td data-label="Дії" class="p-3 pr-4 align-top text-right whitespace-nowrap"><div class="row-actions opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition">
                <button onclick="editContract(${actualIndex})" class="text-slate-500 hover:text-emerald-600 p-1.5 rounded-lg hover:bg-emerald-50 transition" title="Редагувати">
                    <i class="fa-solid fa-pen-to-square"></i>
                </button>
                <button onclick="askDeleteContract(${actualIndex})" class="text-slate-500 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition" title="Видалити">
                    <i class="fa-solid fa-trash"></i>
                </button></div>
            </td>
        `;
        tbody.appendChild(tr);
        if (expanded.has(keyOf(item))) tbody.appendChild(expRow(item));
    });
}

function changePage(delta) { currentPage += delta; renderContracts(); }

document.getElementById('contractForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const g = id => document.getElementById(id).value;
    if (new Date(g('endDate')) < new Date(g('startDate'))) {
        showToast('Кінцевий термін не може бути раніше дати початку!', 'error');
        return;
    }
    const editIdx = parseInt(g('editIndex'));
    const origKey = editIdx >= 0 && contracts[editIdx] ? keyOf(contracts[editIdx]) : null;
    const data = normalize({ number: g('number'), dkCode: g('dkCode'), counterparty: g('counterparty'),
        amount: g('amount'), planAmount: g('planAmount'), startDate: g('startDate'), endDate: g('endDate'),
        status: g('status'), link: g('link'), notes: g('notes'), kekv: g('kekv'), tpkvkmb: g('tpkvkmb'), dept: g('dept'), owner: g('owner') });
    if (data.link && !safeUrl(data.link)) { showToast('Посилання має починатися з http:// або https://', 'error'); return; }
    const hit = dirMatch(data.counterparty);
    if (hit && hit.name !== data.counterparty && confirm(`У довіднику є «${hit.name}». Використати цю назву?`)) data.counterparty = hit.name;
    const bm = budgetCheck(data, origKey, editIdx >= 0 && contracts[editIdx] ? dPart(contracts[editIdx]) : 0);
    if (bm.length && !confirm('Перевищення асигнувань:\n' + bm.join('\n') + '\n\nЗберегти договір?')) return;
    const btn = document.getElementById('submitBtn');
    btn.disabled = true;
    const ok = await mutate(list => {
        if (list.some(c => keyOf(c) !== origKey && c.number === data.number && c.counterparty === data.counterparty))
            throw new Error('Договір з таким номером і контрагентом уже існує');
        if (origKey === null) list.push(data);
        else {
            const i = list.findIndex(c => keyOf(c) === origKey);
            if (i < 0) throw new Error('Договір змінено або видалено іншим користувачем. Оновіть дані');
            list[i] = data;
        }
        return list;
    });
    btn.disabled = false;
    if (ok) { closeFormModal(); if (origKey && origKey !== keyOf(data)) migrateKeys(origKey, keyOf(data)); }
});

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeDeleteModal(); closeContactModal(); closeCard(); hideM('bfUpload'); hideM('bfEdit'); hideM('adModal'); hideM('taskModal'); hideM('tasksModal'); hideM('dirModal'); hideM('dirBulkModal'); hideM('bulkModal'); hideM('budModal'); hideM('cpCardModal');
    if (!document.getElementById('formModal').classList.contains('hidden')) closeFormModal();
});

function openFormModal() {
    setTimeout(refreshHints, 0);
    document.getElementById('formModal').classList.remove('hidden');
    document.getElementById('formModal').classList.add('flex');
}

function closeFormModal() {
    document.getElementById('formModal').classList.add('hidden');
    document.getElementById('formModal').classList.remove('flex');
    resetForm();
}

function editContract(index) {
    const item = contracts[index];
    document.getElementById('editIndex').value = index;
    document.getElementById('number').value = item.number;
    document.getElementById('dkCode').value = item.dkCode || '';
    document.getElementById('counterparty').value = item.counterparty;
    document.getElementById('amount').value = item.baseAmount ?? item.amount;
    document.getElementById('planAmount').value = item.planAmount || '';
    document.getElementById('startDate').value = item.startDate;
    document.getElementById('endDate').value = item.baseEnd ?? item.endDate;
    document.getElementById('status').value = item.status;
    document.getElementById('link').value = item.link || '';
    document.getElementById('notes').value = item.notes || '';
document.getElementById('kekv').value = item.kekv || '';
document.getElementById('tpkvkmb').value = item.tpkvkmb || '';
    document.getElementById('dept').value = item.dept || '';
    document.getElementById('owner').value = item.owner || '';

    document.getElementById('formTitle').innerHTML = '<i class="fa-solid fa-pen-to-square text-emerald-600"></i> Редагувати договір';
    document.getElementById('submitBtn').innerHTML = '<i class="fa-solid fa-check"></i> Оновити';
    document.getElementById('cancelBtn').classList.remove('hidden');
    
    checkDkLimitLive();
    openFormModal();
}

function resetForm() {
    document.getElementById('contractForm').reset();
    document.getElementById('editIndex').value = '-1';
    document.getElementById('formTitle').innerHTML = '<i class="fa-solid fa-plus-circle text-emerald-600"></i> Додати новий договір';
    document.getElementById('submitBtn').innerHTML = '<i class="fa-solid fa-save"></i> Зберегти';
    document.getElementById('cancelBtn').classList.add('hidden');
    document.getElementById('limitAlert').classList.add('hidden');
}

function askDeleteContract(index) {
    deletingTargetIndex = index;
    document.getElementById('deleteModal').classList.remove('hidden');
}

function closeDeleteModal() {
    deletingTargetIndex = -1;
    document.getElementById('deleteModal').classList.add('hidden');
}

document.getElementById('confirmDeleteBtn').addEventListener('click', async () => {
    if (deletingTargetIndex < 0 || !contracts[deletingTargetIndex]) return;
    const key = keyOf(contracts[deletingTargetIndex]);
    const removed = { ...contracts[deletingTargetIndex], amount: contracts[deletingTargetIndex].baseAmount ?? contracts[deletingTargetIndex].amount, endDate: contracts[deletingTargetIndex].baseEnd ?? contracts[deletingTargetIndex].endDate };
    const okDel = await mutate(list => {
        const i = list.findIndex(c => keyOf(c) === key);
        if (i < 0) throw new Error('Договір уже видалено або змінено. Оновіть дані');
        list.splice(i, 1);
        return list;
    });
    if (okDel) showUndo('Договір видалено', () => mutate(l => { l.push(removed); return l; }));
    closeDeleteModal();
});

function formatDate(dateStr) {
    if (!dateStr) return '';
    const datePart = String(dateStr).split('T')[0];
    const parts = datePart.split('-');
    if (parts.length < 3) return dateStr;
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function(m) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m];
    });
}

function csvCell(v) {
    let t = String(v ?? '');
    if (/^[=+@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
}

function exportToCSV() {
    if (lastFiltered.length === 0) { showToast('Немає даних для експорту', 'info'); return; }
    let csv = "\uFEFFНомер;Код ДК;Контрагент;Сума;Сума по плану;Дата початку;Дата закінчення;Статус;Посилання;Примітка;Код КЕКВ;ТПКВКМБ;Підрозділ;Відповідальний\n";
    lastFiltered.forEach(c => {
        csv += [c.number, c.dkCode, c.counterparty, c.amount, c.planAmount || '', c.startDate, c.endDate, c.status, c.link, c.notes, c.kekv, c.tpkvkmb, c.dept, c.owner].map(csvCell).join(';') + '\n';
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = `Dogovory_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    showToast(`Експортовано договорів: ${lastFiltered.length} (з урахуванням фільтрів)`);
}
