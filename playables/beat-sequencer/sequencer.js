// ============================================
// Web Audio 16-Step Beat Sequencer
// ============================================
const STEPS = 16;
const TRACKS = [
    { key: 'kick', label: 'Kick', color: '#C45C3A' },
    { key: 'snare', label: 'Snare', color: '#6BA5CB' },
    { key: 'hat', label: 'Hi-Hat', color: '#E6B85C' },
    { key: 'rim', label: 'Rim', color: '#6BCB8A' },
    { key: 'bass', label: 'Bass', color: '#D88D68' }
];

const PRESETS = {
    lofi: {
        bpm: 88, swing: 22,
        kick:  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
        snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
        rim:   [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,1,0,0],
        bass:  [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,1]
    },
    afro: {
        bpm: 108, swing: 12,
        kick:  [1,0,0,0, 1,0,0,0, 1,0,0,1, 0,0,1,0],
        snare: [0,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,0],
        hat:   [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,1,0],
        rim:   [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
        bass:  [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,1,0]
    },
    minimal: {
        bpm: 122, swing: 6,
        kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
        snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hat:   [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
        rim:   [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,1,0,0],
        bass:  [0,0,1,0, 0,0,0,0, 1,0,0,0, 0,1,0,0]
    }
};

const BASS_NOTES = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42, 55, 65.41, 73.42, 55, 49, 55, 65.41, 73.42];

let pattern = {};
let bpm = 88;
let swing = 22;
let playing = false;
let currentStep = 0;
let stepTimer = null;
let audioCtx = null;
let tapTimes = [];

function ensureAudio() {
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}

function makeNoiseBuffer(ctx, duration) {
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
}

function triggerTrack(key, step) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (key === 'kick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
        gain.gain.setValueAtTime(0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
    } else if (key === 'snare') {
        const noise = ctx.createBufferSource();
        noise.buffer = makeNoiseBuffer(ctx, 0.18);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 950;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.38, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        noise.connect(filter).connect(gain).connect(ctx.destination);
        noise.start(now);
    } else if (key === 'hat') {
        const noise = ctx.createBufferSource();
        noise.buffer = makeNoiseBuffer(ctx, 0.06);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 5200;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        noise.connect(filter).connect(gain).connect(ctx.destination);
        noise.start(now);
    } else if (key === 'rim') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(780, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.04);
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
    } else if (key === 'bass') {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(BASS_NOTES[step % BASS_NOTES.length], now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(340, now);
        gain.gain.setValueAtTime(0.28, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(filter).connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
    }
}

function loadPreset(name) {
    const p = PRESETS[name] || PRESETS.lofi;
    bpm = p.bpm;
    swing = p.swing;
    pattern = {};
    TRACKS.forEach(t => {
        pattern[t.key] = (p[t.key] || new Array(STEPS).fill(0)).slice();
    });
    const bpmRange = document.getElementById('bpmRange');
    const bpmVal = document.getElementById('bpmVal');
    const swingRange = document.getElementById('swingRange');
    const swingVal = document.getElementById('swingVal');
    if (bpmRange) bpmRange.value = String(bpm);
    if (bpmVal) bpmVal.textContent = String(bpm);
    if (swingRange) swingRange.value = String(swing);
    if (swingVal) swingVal.textContent = `${swing}%`;
    renderGrid();
}

function renderGrid() {
    const host = document.getElementById('seqGrid');
    if (!host) return;
    host.innerHTML = '';

    const nums = document.createElement('div');
    nums.className = 'step-nums';
    nums.appendChild(document.createElement('div'));
    for (let s = 0; s < STEPS; s++) {
        const cell = document.createElement('div');
        cell.textContent = s % 4 === 0 ? String(s / 4 + 1) : '·';
        nums.appendChild(cell);
    }
    host.appendChild(nums);

    TRACKS.forEach(track => {
        const row = document.createElement('div');
        row.className = 'seq-row';

        const lbl = document.createElement('div');
        lbl.className = 'track-label';
        const dot = document.createElement('span');
        dot.className = 'track-dot';
        dot.style.background = track.color;
        lbl.appendChild(dot);
        lbl.appendChild(document.createTextNode(track.label));
        row.appendChild(lbl);

        for (let s = 0; s < STEPS; s++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `step-cell row-${track.key}`;
            if (Math.floor(s / 4) % 2 === 1) btn.classList.add('beat-group');
            if (pattern[track.key]?.[s]) btn.classList.add('on');
            btn.dataset.track = track.key;
            btn.dataset.step = String(s);
            btn.setAttribute('aria-label', `${track.label} step ${s + 1}`);
            btn.addEventListener('click', () => {
                pattern[track.key][s] = pattern[track.key][s] ? 0 : 1;
                btn.classList.toggle('on', Boolean(pattern[track.key][s]));
                if (pattern[track.key][s]) triggerTrack(track.key, s);
            });
            row.appendChild(btn);
        }

        host.appendChild(row);
    });
}

function highlightStep(step) {
    document.querySelectorAll('.step-cell.playing').forEach(el => el.classList.remove('playing'));
    if (step < 0) return;
    document.querySelectorAll(`.step-cell[data-step="${step}"]`).forEach(el => el.classList.add('playing'));
}

function scheduleNext() {
    if (!playing) return;
    const step = currentStep;
    highlightStep(step);
    TRACKS.forEach(t => {
        if (pattern[t.key]?.[step]) triggerTrack(t.key, step);
    });

    const sixteenthMs = (60 / bpm / 4) * 1000;
    const swingOffset = (step % 2 === 0 ? 1 : -1) * (swing / 100) * (sixteenthMs * 0.5);
    const delay = Math.max(40, sixteenthMs + swingOffset);

    currentStep = (currentStep + 1) % STEPS;
    stepTimer = setTimeout(scheduleNext, delay);
}

function togglePlay() {
    playing = !playing;
    const btn = document.getElementById('playBtn');
    const icon = btn?.querySelector('ion-icon');
    const span = btn?.querySelector('span');
    if (icon) icon.setAttribute('name', playing ? 'pause-outline' : 'play-outline');
    if (span) span.textContent = playing ? 'Stop' : 'Play';

    if (playing) {
        ensureAudio();
        currentStep = 0;
        scheduleNext();
    } else {
        if (stepTimer) clearTimeout(stepTimer);
        highlightStep(-1);
    }
}

function init() {
    loadPreset('lofi');

    document.getElementById('playBtn')?.addEventListener('click', togglePlay);
    document.getElementById('clearBtn')?.addEventListener('click', () => {
        TRACKS.forEach(t => pattern[t.key].fill(0));
        renderGrid();
    });

    document.getElementById('tapBtn')?.addEventListener('click', () => {
        const now = performance.now();
        if (tapTimes.length && now - tapTimes[tapTimes.length - 1] > 2000) tapTimes = [];
        tapTimes.push(now);
        if (tapTimes.length > 5) tapTimes.shift();
        if (tapTimes.length >= 2) {
            let sum = 0;
            for (let i = 1; i < tapTimes.length; i++) sum += tapTimes[i] - tapTimes[i - 1];
            const avg = sum / (tapTimes.length - 1);
            bpm = Math.max(65, Math.min(165, Math.round(60000 / avg)));
            document.getElementById('bpmRange').value = String(bpm);
            document.getElementById('bpmVal').textContent = String(bpm);
        }
    });

    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadPreset(btn.dataset.preset);
        });
    });

    document.getElementById('bpmRange')?.addEventListener('input', (e) => {
        bpm = Number(e.target.value);
        document.getElementById('bpmVal').textContent = String(bpm);
    });

    document.getElementById('swingRange')?.addEventListener('input', (e) => {
        swing = Number(e.target.value);
        document.getElementById('swingVal').textContent = `${swing}%`;
    });

    document.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && !['INPUT', 'BUTTON'].includes(document.activeElement?.tagName)) {
            e.preventDefault();
            togglePlay();
        }
    });
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
