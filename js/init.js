// Автоматичне завантаження даних при відкритті сайту
try {
    const cache = JSON.parse(localStorage.getItem('cl_cache') || 'null');
    if (cache && Array.isArray(cache.contracts)) { contracts = cache.contracts; contacts = cache.contacts || []; addenda = cache.addenda || []; dirRows = cache.dirRows || []; taskRows = cache.taskRows || []; budRows = cache.budRows || []; if (cache.settings) { Object.assign(settings, cache.settings); applySettings(); } refreshAll(); setSynced(cache.t); }
} catch (e) {}
showView(viewFromHash());
applyView();
loadFromGoogleSheets(false);
    
