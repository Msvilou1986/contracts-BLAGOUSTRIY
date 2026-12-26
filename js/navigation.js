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
function viewFromHash() { return ({ '#contacts': 'contacts', '#blanks': 'blanks', '#analytics': 'analytics', '#budget': 'budget', '#settings': 'settings', '#dirs': 'settings' })[location.hash.split('?')[0]] || 'contracts'; }
let curView = null, navApprox = false, navI = (history.state && history.state.i != null) ? history.state.i : 0;
const navMax = () => { try { return +sessionStorage.getItem('cl_nav_max') || 0; } catch (e) { return 0; } };
function updateNavButtons() {
    const b = document.getElementById('navBack'), f = document.getElementById('navFwd'); if (!b || !f) return;
    b.disabled = !navApprox && navI <= 0; f.disabled = !navApprox && navI >= Math.max(navMax(), navI);
    [b, f].forEach(x => x.classList.toggle('opacity-40', x.disabled));
}
function showView(v, fromHistory) {
    ['contracts', 'contacts', 'budget', 'analytics', 'blanks', 'settings'].forEach(k => {
        const on = k === v;
        const el = document.getElementById('view' + k[0].toUpperCase() + k.slice(1));
        if (el) el.classList.toggle('hidden', !on);
        document.getElementById('tab-' + k).className = k === 'settings' ? 'w-9 h-9 rounded-xl border transition ' + (on ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50') : 'px-4 py-2 rounded-xl text-sm font-bold transition whitespace-nowrap ' + (on ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800');
    });
    document.getElementById('headerActions').classList.toggle('hidden', v !== 'contracts');
    const h = '#' + v;
    if (!fromHistory && curView !== null && curView !== v) {
        navI += 1; try { sessionStorage.setItem('cl_nav_max', String(navI)); } catch (e) {}
        try { history.pushState({ v, i: navI }, '', h); } catch (e) { navApprox = true; location.hash = h; }
    } else if (location.hash.split('?')[0] !== h) {
        try { history.replaceState({ v, i: navI }, '', h); } catch (e) { navApprox = true; location.hash = h; }
    }
    curView = v; updateNavButtons();
}
window.addEventListener('popstate', (e) => { navI = e.state && e.state.i != null ? e.state.i : navI; closeCard(); showView(viewFromHash(), true); });
window.addEventListener('hashchange', () => showView(viewFromHash(), true));
