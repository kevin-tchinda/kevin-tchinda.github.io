// ============================================
// Code & Bilingual Typing Speed Test
// ============================================
const SNIPPETS = {
    python: [
        'def cosine_sim(a, b): return sum(x * y for x, y in zip(a, b)) / (len(a) ** 0.5)',
        'scores = [round(s, 3) for s in model.predict(batch) if s > threshold]',
        'with open("data/articles.json", "r", encoding="utf-8") as f: docs = json.load(f)'
    ],
    js: [
        'const top = items.filter((p) => p.enabled).reverse().slice(0, 6);',
        'const res = await fetch(url, { signal: controller.signal }); if (!res.ok) throw res;',
        'document.querySelectorAll(".chip").forEach((el) => el.classList.toggle("active"));'
    ],
    sql: [
        'SELECT model, ROUND(AVG(score), 3) AS avg_score FROM runs GROUP BY model ORDER BY avg_score DESC;',
        'SELECT zone_id, COUNT(*) AS hits FROM collisions WHERE severity = \'high\' GROUP BY zone_id;',
        'CREATE INDEX idx_docs_created ON embeddings (created_at DESC) WHERE archived = false;'
    ],
    en: [
        'Good engineering means choosing the simplest pipeline that still solves the real problem reliably.',
        'Retrieval keeps answers grounded in verified documents instead of letting a model guess facts.',
        'Small fast experiments often teach you more in an afternoon than weeks of reading theory alone.'
    ],
    fr: [
        'Un bon pipeline IA privilégie des réponses fiables ancrées dans des documents vérifiés.',
        'L\'apprentissage automatique transforme des données brutes en décisions claires et mesurables.',
        'Tester rapidement un prototype permet de repérer les vraies limites avant la mise en production.'
    ]
};

let mode = 'python';
let snippetIdx = 0;
let target = '';
let startTime = null;
let finished = false;
let timerId = null;
let totalTyped = 0;
let totalMistakes = 0;
let missedKeys = {};

const targetEl = document.getElementById('targetText');
const inputEl = document.getElementById('typeInput');

function getBestKey() {
    return `typing_pb_${mode}`;
}

function loadPB() {
    const val = typeof getHighScore === 'function' ? getHighScore(getBestKey()) : 0;
    const pbEl = document.getElementById('pbVal');
    if (pbEl) pbEl.textContent = String(val);
}

function pickSnippet(advance = false) {
    const pool = SNIPPETS[mode] || SNIPPETS.python;
    if (advance) snippetIdx = (snippetIdx + 1) % pool.length;
    else snippetIdx = Math.floor(Math.random() * pool.length);
    target = pool[snippetIdx];
    resetRun();
}

function resetRun() {
    if (timerId) {
        clearInterval(timerId);
        timerId = null;
    }
    startTime = null;
    finished = false;
    totalTyped = 0;
    totalMistakes = 0;
    missedKeys = {};

    if (inputEl) {
        inputEl.value = '';
        inputEl.disabled = false;
    }
    renderTarget('');
    updateStats(0, 100, 0);
    renderMissedKeys();
    setStatus('>_ ready; timer starts on your first keystroke.');
    loadPB();
}

function setStatus(text) {
    const el = document.getElementById('statusText');
    if (el) el.textContent = text;
}

function updateStats(wpm, acc, elapsed) {
    const wpmEl = document.getElementById('wpmVal');
    const accEl = document.getElementById('accVal');
    const timeEl = document.getElementById('timeVal');
    if (wpmEl) wpmEl.textContent = String(Math.round(wpm));
    if (accEl) accEl.textContent = `${Math.max(0, Math.round(acc))}%`;
    if (timeEl) timeEl.textContent = `${elapsed.toFixed(1)}s`;
}

function renderTarget(typed) {
    if (!targetEl) return;
    targetEl.innerHTML = '';
    for (let i = 0; i < target.length; i++) {
        const span = document.createElement('span');
        const ch = target[i];
        span.textContent = ch;
        if (i < typed.length) {
            span.className = typed[i] === ch ? 'ch-ok' : 'ch-bad';
        } else if (i === typed.length && !finished) {
            span.className = 'ch-cur';
        }
        targetEl.appendChild(span);
    }
}

function renderMissedKeys() {
    const wrap = document.getElementById('missChips');
    if (!wrap) return;
    wrap.innerHTML = '';
    const entries = Object.entries(missedKeys).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!entries.length) return;
    const lbl = document.createElement('span');
    lbl.textContent = 'missed:';
    wrap.appendChild(lbl);
    entries.forEach(([k, cnt]) => {
        const chip = document.createElement('span');
        chip.className = 'miss-chip';
        chip.textContent = `${k === ' ' ? 'space' : k} ×${cnt}`;
        wrap.appendChild(chip);
    });
}

function computeMetrics(typedLen) {
    const elapsed = startTime ? Math.max(0.05, (performance.now() - startTime) / 1000) : 0;
    const minutes = elapsed / 60;
    const wpm = minutes > 0 ? (typedLen / 5) / minutes : 0;
    const acc = totalTyped > 0 ? ((totalTyped - totalMistakes) / totalTyped) * 100 : 100;
    return { elapsed, wpm, acc };
}

function onInput() {
    if (finished || !inputEl) return;
    const typed = inputEl.value;

    if (!startTime && typed.length > 0) {
        startTime = performance.now();
        timerId = setInterval(() => {
            if (finished) return;
            const m = computeMetrics(inputEl.value.length);
            updateStats(m.wpm, m.acc, m.elapsed);
        }, 120);
    }

    // Track last newly typed char accuracy
    const idx = typed.length - 1;
    if (idx >= 0 && idx < target.length && typed.length > totalTyped - totalMistakes) {
        totalTyped++;
        if (typed[idx] !== target[idx]) {
            totalMistakes++;
            const expected = target[idx];
            missedKeys[expected] = (missedKeys[expected] || 0) + 1;
        }
    }

    renderTarget(typed);
    renderMissedKeys();

    const m = computeMetrics(typed.length);
    updateStats(m.wpm, m.acc, m.elapsed);

    if (typed === target) {
        finished = true;
        if (timerId) clearInterval(timerId);
        inputEl.disabled = true;
        const roundedWpm = Math.round(m.wpm);
        const isRecord = typeof saveHighScore === 'function' ? saveHighScore(getBestKey(), roundedWpm) : false;
        loadPB();
        setStatus(isRecord ? `>_ done! New personal best: ${roundedWpm} WPM.` : `>_ done! ${roundedWpm} WPM; press Tab or New snippet.`);
    }
}

function init() {
    pickSnippet(false);

    document.getElementById('promptCard')?.addEventListener('click', () => {
        if (!finished) inputEl?.focus();
    });

    inputEl?.addEventListener('input', onInput);

    inputEl?.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            resetRun();
            inputEl?.focus();
        }
    });

    document.getElementById('restartBtn')?.addEventListener('click', () => {
        resetRun();
        inputEl?.focus();
    });

    document.getElementById('nextBtn')?.addEventListener('click', () => {
        pickSnippet(true);
        inputEl?.focus();
    });

    document.querySelectorAll('#modeButtons [data-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
            mode = btn.dataset.mode;
            document.querySelectorAll('#modeButtons [data-mode]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            pickSnippet(false);
            inputEl?.focus();
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Tab' && finished) {
            e.preventDefault();
            pickSnippet(true);
            inputEl?.focus();
        }
    });
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
