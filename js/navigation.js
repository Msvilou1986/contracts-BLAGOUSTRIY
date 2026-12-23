// ===== Кеш, підказки, навігація =====
let contacts = [], contactsSupported = null;
function saveCache() {
    try {
        localStorage.setItem('cl_cache', JSON.stringify({ t: Date.now(), contracts, contacts, addenda, dirRows, taskRows, budRows, settings }));
        setSynced(Date.now());
    } catch (e) {}
}
function setSynced(t) {
    document.getElementById('syncInfo').textContent = 'Оновлено о ' + new Date(t).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
}
function fillLists() {
    const fill = (id, arr) => { document.getElementById(id).innerHTML = [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'uk')).map(v => `<option value="${escapeHtml(v)}">`).join(''); };
    fill('cpList', [...contracts.map(c => c.counterparty), ...contacts.map(c => c.company), ...dirOf('cp').map(r => r.name)]);
    fill('dkList', [...contracts.map(c => c.dkCode), ...dirOf('dk').filter(r => !isArch(r)).map(r => r.code)]);
    fill('deptList', [...contracts.map(c => c.dept), ...dirOf('dept').filter(r => !isArch(r)).map(r => r.name)]);
    fill('ownerList', [...contracts.map(c => c.owner), ...dirOf('resp').filter(r => !isArch(r)).map(r => r.name)]);
}
function viewFromHash() { return ({ '#contacts': 'contacts', '#blanks': 'blanks', '#analytics': 'analytics', '#dirs': 'dirs' })[location.hash.split('?')[0]] || 'contracts'; }
function showView(v) {
    ['contracts', 'contacts', 'blanks', 'analytics', 'dirs'].forEach(k => {
        const on = k === v;
        const el = document.getElementById('view' + k[0].toUpperCase() + k.slice(1));
        if (el) el.classList.toggle('hidden', !on);
        document.getElementById('tab-' + k).className = 'px-4 py-2 rounded-xl text-sm font-bold transition ' + (on ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800');
    });
    document.getElementById('headerActions').classList.toggle('hidden', v !== 'contracts');
    const h = '#' + v;
    if (location.hash.split('?')[0] !== h) { try { history.replaceState(null, '', h); } catch (e) { location.hash = h; } }
}
window.addEventListener('hashchange', () => showView(viewFromHash()));
