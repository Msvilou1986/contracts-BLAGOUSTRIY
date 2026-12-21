const showM = id => { const m = document.getElementById(id); m.classList.remove('hidden'); m.classList.add('flex'); };
const hideM = id => { const m = document.getElementById(id); m.classList.add('hidden'); m.classList.remove('flex'); };
const fmtD = d => d ? d.split('-').reverse().join('.') : '';
const money = n => Number(n || 0).toLocaleString('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
