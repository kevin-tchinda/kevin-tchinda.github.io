// ============================================
// Reflex & Reaction-Time Lab (5 Rounds)
// ============================================
const TOTAL_ROUNDS = 5;
const PB_KEY = 'reflex_lab_best_avg_ms';

let state = 'idle'; // 'idle' | 'waiting' | 'ready' | 'result' | 'too_soon' | 'done'
let rounds = [];
let waitTimer = null;
let readyTimestamp = 0;
let audioCtx = null;

const padEl = document.getElementById('reflexPad');
const mainEl = document.getElementById('padMain');
const subEl = document.getElementById('padSub');

function playTone(freq, duration, type = 'sine', vol = 0.14) {
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
}

function getBestAvg() {
    try {
        const v = Number(localStorage.getItem(PB_KEY));
        return Number.isFinite(v) && v > 0 ? v : null;
    } catch {
        return null;
    }
}

function saveBestAvg(avg) {
    const prev = getBestAvg();
    if (prev === null || avg < prev) {
        try { localStorage.setItem(PB_KEY, String(avg)); } catch {}
        return true;
    }
    return false;
}

function getRating(avg) {
    if (avg < 185) return 'Lightning reflex!';
    if (avg < 230) return 'Sharp; well above average';
    if (avg < 280) return 'Solid everyday speed';
    return 'Warm up and try again';
}

function setPad(cls, mainText, subText) {
    if (padEl) padEl.className = `reflex-pad ${cls}`.trim();
    if (mainEl) mainEl.textContent = mainText;
    if (subEl) subEl.textContent = subText;
}

function renderStatsAndChart() {
    const roundEl = document.getElementById('roundVal');
    const lastEl = document.getElementById('lastVal');
    const avgEl = document.getElementById('avgVal');
    const bestEl = document.getElementById('bestVal');
    const ratingEl = document.getElementById('ratingText');
    const grid = document.getElementById('roundsGrid');

    const last = rounds.length ? rounds[rounds.length - 1] : null;
    const avg = rounds.length ? Math.round(rounds.reduce((a, b) => a + b, 0) / rounds.length) : null;
    const best = getBestAvg();

    if (roundEl) roundEl.textContent = `${rounds.length} / ${TOTAL_ROUNDS}`;
    if (lastEl) lastEl.textContent = last !== null ? `${last} ms` : 'n/a';
    if (avgEl) avgEl.textContent = avg !== null ? `${avg} ms` : 'n/a';
    if (bestEl) bestEl.textContent = best !== null ? `${best} ms` : 'n/a';

    if (ratingEl) {
        ratingEl.textContent = state === 'done' && avg !== null
            ? `>_ ${getRating(avg)}`
            : '>_ round history';
    }

    if (!grid) return;
    grid.innerHTML = '';
    const maxMs = Math.max(360, ...rounds);

    for (let i = 0; i < TOTAL_ROUNDS; i++) {
        const col = document.createElement('div');
        col.className = 'round-col';

        const msLbl = document.createElement('div');
        msLbl.className = 'round-ms';
        msLbl.textContent = rounds[i] !== undefined ? `${rounds[i]}` : '';

        const bar = document.createElement('div');
        bar.className = rounds[i] !== undefined ? 'round-bar filled' : 'round-bar';
        bar.style.height = rounds[i] !== undefined ? `${Math.max(12, Math.round((rounds[i] / maxMs) * 84))}px` : '8px';

        const rLbl = document.createElement('div');
        rLbl.className = 'round-lbl';
        rLbl.textContent = `R${i + 1}`;

        col.appendChild(msLbl);
        col.appendChild(bar);
        col.appendChild(rLbl);
        grid.appendChild(col);
    }
}

function startRound() {
    if (waitTimer) clearTimeout(waitTimer);
    state = 'waiting';
    setPad('waiting', 'Wait for green...', 'Do not click early');

    const delay = 1400 + Math.random() * 2800;
    waitTimer = setTimeout(() => {
        state = 'ready';
        readyTimestamp = performance.now();
        playTone(680, 0.06, 'sine', 0.1);
        setPad('ready', 'CLICK NOW!', 'Hit as fast as you can');
    }, delay);
}

function handleAction() {
    if (state === 'idle' || state === 'result' || state === 'too_soon') {
        startRound();
        return;
    }

    if (state === 'done') {
        rounds = [];
        renderStatsAndChart();
        startRound();
        return;
    }

    if (state === 'waiting') {
        if (waitTimer) clearTimeout(waitTimer);
        state = 'too_soon';
        playTone(150, 0.18, 'sawtooth', 0.15);
        setPad('too-soon', 'Too soon!', 'Click or press Space to retry this round');
        return;
    }

    if (state === 'ready') {
        const ms = Math.max(1, Math.round(performance.now() - readyTimestamp));
        rounds.push(ms);
        playTone(880, 0.07, 'triangle', 0.12);

        if (rounds.length >= TOTAL_ROUNDS) {
            state = 'done';
            const avg = Math.round(rounds.reduce((a, b) => a + b, 0) / rounds.length);
            const isPb = saveBestAvg(avg);
            setPad('', `${avg} ms avg`, isPb ? 'New personal best! Click to play again' : `${getRating(avg)}; click to play again`);
        } else {
            state = 'result';
            setPad('', `${ms} ms`, `Round ${rounds.length} of ${TOTAL_ROUNDS}; click for next round`);
        }
        renderStatsAndChart();
    }
}

function resetSession() {
    if (waitTimer) clearTimeout(waitTimer);
    state = 'idle';
    rounds = [];
    setPad('', '>_ Click or press Space', 'Start a 5-round reflex test');
    renderStatsAndChart();
}

function init() {
    renderStatsAndChart();

    padEl?.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        handleAction();
    });

    document.getElementById('resetBtn')?.addEventListener('click', resetSession);

    document.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
            e.preventDefault();
            handleAction();
        }
    });
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
