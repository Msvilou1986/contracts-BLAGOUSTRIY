const GOOGLE_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbzd76zFFMkCpUEDczFz0kAtQhjuEl92DsD9sinuWew3-AHyhYiFuzCZR4p60XLxunuWYQ/exec';

let LIMIT_THRESHOLD = 100000;
let WARN_RATIO = 0.8; // частка ліміту, з якої діє попередження (змінюється в «Довідники → Параметри»)
let VAT_RATE = 0.2; // ПДВ 20% — з 1 липня 2026 планові суми порівнюються з лімітом з урахуванням ПДВ
const withVat = (amount) => (parseFloat(amount) || 0) * (1 + VAT_RATE);
