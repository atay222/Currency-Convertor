
// ===== Настройки API =====

const RATES_API = 'https://open.er-api.com/v6/latest/';
const HISTORY_API = 'https://api.frankfurter.dev/v2/';


// ===== Список валют =====

const CURRENCIES = {
    USD: ['Доллар США', 'us'],
    EUR: ['Евро', 'eu'],
    GBP: ['Фунт стерлингов', 'gb'],
    RUB: ['Российский рубль', 'ru'],
    KGS: ['Кыргызский сом', 'kg'],
    KZT: ['Казахстанский тенге', 'kz'],
    UZS: ['Узбекский сум', 'uz'],
    CNY: ['Китайский юань', 'cn'],
    JPY: ['Японская иена', 'jp'],
    TRY: ['Турецкая лира', 'tr'],
    AED: ['Дирхам ОАЭ', 'ae'],
    CHF: ['Швейцарский франк', 'ch'],
    CAD: ['Канадский доллар', 'ca'],
    AUD: ['Австралийский доллар', 'au'],
    PLN: ['Польский злотый', 'pl'],
    INR: ['Индийская рупия', 'in'],
    KRW: ['Южнокорейская вона', 'kr'],
    UAH: ['Украинская гривна', 'ua']
};


// ===== Получение элементов HTML =====

const $ = id => document.getElementById(id);

const amountEl = $('amount');
const fromEl = $('from');
const toEl = $('to');

let rates = null;
let ratesBase = null;


// ===== Инициализация валют =====

for (const [code, [name]] of Object.entries(CURRENCIES)) {
    for (const select of [fromEl, toEl]) {
        select.add(new Option(`${code} — ${name}`, code));
    }
}

fromEl.value = 'USD';
toEl.value = 'EUR';


// ===== Вспомогательные функции =====

const setStatus = (text, error = false) => {
    $('status').textContent = text;
    $('status').classList.toggle('error', error);
};

const fmt = (number, max = 2) => {
    return new Intl.NumberFormat('ru-RU', {
        maximumFractionDigits: max,
        minimumFractionDigits: max > 2 ? 0 : 2
    }).format(number);
};


// ===== Загрузка актуальных курсов =====

async function loadRates() {
    const base = fromEl.value;

    setStatus('Загрузка курсов…');

    try {
        const res = await fetch(RATES_API + base);

        if (!res.ok) {
            throw new Error(res.status);
        }

        const data = await res.json();

        if (data.result !== 'success') {
            throw new Error('Не удалось получить курсы');
        }

        rates = data.rates;
        ratesBase = base;

        const date = new Date(data.time_last_update_unix * 1000);

        setStatus('Курсы обновлены: ' + date.toLocaleString('ru-RU'));

        $('updated').textContent =
            'Обновлено ' + date.toLocaleDateString('ru-RU');

    } catch (error) {
        console.error('Rates error:', error);

        rates = null;

        setStatus(
            'Не удалось загрузить курсы. Проверьте интернет и попробуйте ещё раз.',
            true
        );
    }

    convert();
}


// ===== Конвертация валют =====

function convert() {
    const from = fromEl.value;
    const to = toEl.value;

    $('flagFrom').src =
        `https://flagcdn.com/w80/${CURRENCIES[from][1]}.png`;

    $('flagTo').src =
        `https://flagcdn.com/w80/${CURRENCIES[to][1]}.png`;

    $('pair').textContent = `${from} → ${to}`;

    if (!rates || ratesBase !== from || !rates[to]) {
        $('result').textContent = '—';
        $('rateText').textContent = '—';
        return;
    }

    const rate = rates[to];
    const amount = parseFloat(amountEl.value) || 0;

    $('result').textContent = fmt(amount * rate);

    $('rateText').textContent =
        `1 ${from} = ${fmt(rate, 4)} ${to}`;
}


// ===== Загрузка исторических курсов =====

async function loadHistory() {
    const from = fromEl.value;
    const to = toEl.value;
    const svg = $('chart');

    if (from === to) {
        svg.innerHTML = '';

        ['sCur', 'sHigh', 'sLow', 'change'].forEach(id => {
            $(id).textContent = '—';
        });

        $('days').innerHTML = '';
        return;
    }

    const end = new Date();
    const start = new Date(Date.now() - 10 * 864e5);

    const iso = date => date.toISOString().slice(0, 10);

    try {
        const url = new URL(HISTORY_API + 'rates');

        url.search = new URLSearchParams({
            from: iso(start),
            to: iso(end),
            base: from,
            quotes: to
        }).toString();

        const res = await fetch(url);

        if (!res.ok) {
            throw new Error('API error: ' + res.status);
        }

        const data = await res.json();

        if (!Array.isArray(data)) {
            throw new Error('Неверный формат данных');
        }

        const entries = data
            .filter(item => item.base === from && item.quote === to)
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(-7);

        if (entries.length < 2) {
            throw new Error('Недостаточно исторических данных');
        }

        const points = entries.map(item => ({
            date: item.date,
            value: item.rate
        }));

        drawChart(points);

    } catch (error) {
        console.error('History error:', error);

        svg.innerHTML = `
            <text
                x="200"
                y="90"
                text-anchor="middle"
                fill="#5f7069"
                font-size="12"
            >
                Исторические данные недоступны
            </text>
        `;

        ['sCur', 'sHigh', 'sLow', 'change'].forEach(id => {
            $(id).textContent = '—';
        });

        $('days').innerHTML = '';
    }
}


// ===== Построение графика =====

function drawChart(points) {
    const values = points.map(point => point.value);

    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = (max - min) || 1;

    const W = 400;
    const H = 180;
    const pad = 14;

    const xy = points.map((point, index) => {
        const x = (index / (points.length - 1)) * W;

        const y =
            H - pad - ((point.value - min) / span) * (H - pad * 2);

        return [x, y];
    });

    const line = xy
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');

    const isUp = values.at(-1) >= values[0];
    const color = isUp ? '#0f8a6a' : '#c2410c';

    const svgHtml = `
        <defs>
            <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stop-color="${color}" stop-opacity=".25"/>
                <stop offset="1" stop-color="${color}" stop-opacity="0"/>
            </linearGradient>
        </defs>

        <polygon
            points="0,${H} ${line} ${W},${H}"
            fill="url(#g)"
        />

        <polyline
            points="${line}"
            fill="none"
            stroke="${color}"
            stroke-width="3"
            stroke-linejoin="round"
            stroke-linecap="round"
            vector-effect="non-scaling-stroke"
        />
    `;

    $('chart').innerHTML = svgHtml;

    $('sCur').textContent = fmt(values.at(-1), 4);
    $('sHigh').textContent = fmt(max, 4);
    $('sLow').textContent = fmt(min, 4);

    const percent = (values.at(-1) / values[0] - 1) * 100;

    $('change').textContent =
        (percent >= 0 ? '+' : '') + percent.toFixed(2) + '%';

    $('change').classList.toggle('down', percent < 0);

    $('days').innerHTML = points.map(point => {
        const day = new Date(point.date + 'T12:00:00');

        return `
            <span>
                ${day.toLocaleDateString('ru-RU', { weekday: 'short' })}
            </span>
        `;
    }).join('');
}


// ===== События =====

amountEl.addEventListener('input', convert);

fromEl.addEventListener('change', () => {
    loadRates();
    loadHistory();
});

toEl.addEventListener('change', () => {
    convert();
    loadHistory();
});

$('swap').addEventListener('click', () => {
    [fromEl.value, toEl.value] = [toEl.value, fromEl.value];

    loadRates();
    loadHistory();
});

document.querySelectorAll('[data-add]').forEach(button => {
    button.addEventListener('click', () => {
        amountEl.value =
            (parseFloat(amountEl.value) || 0) +
            Number(button.dataset.add);

        convert();
    });
});


// ===== Первый запуск =====

loadRates();
loadHistory();
