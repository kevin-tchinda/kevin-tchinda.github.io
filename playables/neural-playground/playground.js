// ============================================
// Pure-JS Neural Network Decision-Boundary Sandbox
// ============================================
const ACTIVATIONS = {
    tanh: {
        fn: (x) => Math.tanh(x),
        df: (y) => 1 - y * y
    },
    relu: {
        fn: (x) => (x >= 0 ? x : 0.1 * x),
        df: (y) => (y >= 0 ? 1 : 0.1)
    },
    sigmoid: {
        fn: (x) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x)))),
        df: (y) => y * (1 - y)
    }
};

function sigmoidOut(x) {
    return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
}

function randn() {
    // Box-Muller transform for cleaner weight initialization
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

class TinyMLP {
    constructor(layerSizes, activationName = 'tanh') {
        this.layerSizes = layerSizes;
        this.activationName = activationName;
        this.weights = [];
        this.biases = [];
        this.reset();
    }

    reset() {
        this.weights = [];
        this.biases = [];
        for (let l = 0; l < this.layerSizes.length - 1; l++) {
            const inSize = this.layerSizes[l];
            const outSize = this.layerSizes[l + 1];
            const scale = Math.sqrt(2 / (inSize + outSize));
            const W = [];
            const b = new Array(outSize).fill(0);
            for (let j = 0; j < outSize; j++) {
                const row = new Array(inSize);
                for (let i = 0; i < inSize; i++) row[i] = randn() * scale;
                W.push(row);
            }
            this.weights.push(W);
            this.biases.push(b);
        }
    }

    forward(input) {
        const act = ACTIVATIONS[this.activationName] || ACTIVATIONS.tanh;
        const a = [input];
        let cur = input;
        const lastIdx = this.weights.length - 1;
        for (let l = 0; l < this.weights.length; l++) {
            const W = this.weights[l];
            const b = this.biases[l];
            const next = new Array(W.length);
            for (let j = 0; j < W.length; j++) {
                let sum = b[j];
                const row = W[j];
                for (let i = 0; i < row.length; i++) sum += row[i] * cur[i];
                next[j] = l === lastIdx ? sigmoidOut(sum) : act.fn(sum);
            }
            a.push(next);
            cur = next;
        }
        return a;
    }

    predict(x, y) {
        const acts = this.forward([x, y]);
        return acts[acts.length - 1][0];
    }

    trainEpoch(data, lr = 0.06, reg = 0) {
        const n = data.length;
        if (n === 0) return { loss: 0, acc: 0 };

        const act = ACTIVATIONS[this.activationName] || ACTIVATIONS.tanh;
        const numLayers = this.weights.length;
        const gradW = this.weights.map(W => W.map(row => new Array(row.length).fill(0)));
        const gradB = this.biases.map(b => new Array(b.length).fill(0));

        let totalLoss = 0;
        let correct = 0;

        for (let idx = 0; idx < n; idx++) {
            const pt = data[idx];
            const acts = this.forward([pt.x, pt.y]);
            const out = acts[numLayers][0];
            const clamped = Math.max(1e-7, Math.min(1 - 1e-7, out));
            totalLoss += -(pt.label * Math.log(clamped) + (1 - pt.label) * Math.log(1 - clamped));
            if ((out >= 0.5 ? 1 : 0) === pt.label) correct++;

            // Output delta for sigmoid + binary cross-entropy simplifies to (out - target)
            const deltas = new Array(numLayers);
            deltas[numLayers - 1] = [out - pt.label];

            for (let l = numLayers - 2; l >= 0; l--) {
                const nextW = this.weights[l + 1];
                const nextD = deltas[l + 1];
                const curA = acts[l + 1];
                const d = new Array(curA.length);
                for (let i = 0; i < curA.length; i++) {
                    let err = 0;
                    for (let j = 0; j < nextD.length; j++) err += nextW[j][i] * nextD[j];
                    d[i] = err * act.df(curA[i]);
                }
                deltas[l] = d;
            }

            for (let l = 0; l < numLayers; l++) {
                const prevA = acts[l];
                const d = deltas[l];
                for (let j = 0; j < d.length; j++) {
                    gradB[l][j] += d[j];
                    const gwRow = gradW[l][j];
                    for (let i = 0; i < prevA.length; i++) {
                        gwRow[i] += d[j] * prevA[i];
                    }
                }
            }
        }

        let regPenalty = 0;
        for (let l = 0; l < numLayers; l++) {
            const W = this.weights[l];
            const b = this.biases[l];
            for (let j = 0; j < W.length; j++) {
                b[j] -= lr * (gradB[l][j] / n);
                const row = W[j];
                const gwRow = gradW[l][j];
                for (let i = 0; i < row.length; i++) {
                    regPenalty += row[i] * row[i];
                    row[i] -= lr * (gwRow[i] / n + reg * row[i]);
                }
            }
        }

        return {
            loss: totalLoss / n + (reg * 0.5 * regPenalty) / n,
            acc: correct / n
        };
    }
}

// ============================================
// Dataset Generators (normalized inside [-0.88, 0.88])
// ============================================
function generatePreset(name) {
    const pts = [];
    const jitter = (amt) => (Math.random() - 0.5) * amt;

    if (name === 'xor') {
        for (let i = 0; i < 120; i++) {
            const x = (Math.random() * 2 - 1) * 0.82;
            const y = (Math.random() * 2 - 1) * 0.82;
            if (Math.abs(x) < 0.08 || Math.abs(y) < 0.08) continue;
            pts.push({ x, y, label: x * y > 0 ? 1 : 0 });
        }
    } else if (name === 'circles') {
        for (let i = 0; i < 120; i++) {
            const cls = i % 2;
            const r = cls === 0 ? Math.random() * 0.34 : 0.56 + Math.random() * 0.25;
            const a = Math.random() * Math.PI * 2;
            pts.push({ x: r * Math.cos(a) + jitter(0.05), y: r * Math.sin(a) + jitter(0.05), label: cls });
        }
    } else if (name === 'spiral') {
        const half = 65;
        for (let cls = 0; cls < 2; cls++) {
            for (let i = 0; i < half; i++) {
                const t = i / half;
                const r = t * 0.78 + 0.06;
                const angle = t * Math.PI * 2.6 + (cls === 1 ? Math.PI : 0);
                pts.push({
                    x: r * Math.cos(angle) + jitter(0.055),
                    y: r * Math.sin(angle) + jitter(0.055),
                    label: cls
                });
            }
        }
    } else if (name === 'moons') {
        const half = 60;
        for (let i = 0; i < half; i++) {
            const t = (i / half) * Math.PI;
            pts.push({ x: Math.cos(t) * 0.5 - 0.18 + jitter(0.11), y: Math.sin(t) * 0.5 - 0.08 + jitter(0.11), label: 0 });
            pts.push({ x: 1 - Math.cos(t) * 0.5 - 0.82 + 0.5 + jitter(0.11), y: 0.18 - Math.sin(t) * 0.5 + jitter(0.11), label: 1 });
        }
    } else if (name === 'clusters') {
        for (let i = 0; i < 60; i++) {
            pts.push({ x: -0.4 + randn() * 0.18, y: -0.35 + randn() * 0.18, label: 0 });
            pts.push({ x: 0.4 + randn() * 0.18, y: 0.35 + randn() * 0.18, label: 1 });
        }
    }

    return pts.map(p => ({
        x: Math.max(-0.94, Math.min(0.94, p.x)),
        y: Math.max(-0.94, Math.min(0.94, p.y)),
        label: p.label
    }));
}

// ============================================
// State & Canvases
// ============================================
let points = [];
let net = null;
let epoch = 0;
let lossHistory = [];
let running = true;
let activeBrush = 0;
let currentPreset = 'xor';
let rafId = null;

const nnCanvas = document.getElementById('nnCanvas');
const nnCtx = nnCanvas ? nnCanvas.getContext('2d') : null;
const lossCanvas = document.getElementById('lossCanvas');
const lossCtx = lossCanvas ? lossCanvas.getContext('2d') : null;

// Low-res offscreen buffer for silky 60fps decision field painting
const FIELD_RES = 56;
let fieldCanvas = null;
let fieldCtx = null;
let fieldImg = null;
if (typeof document !== 'undefined' && document.createElement) {
    fieldCanvas = document.createElement('canvas');
    fieldCanvas.width = FIELD_RES;
    fieldCanvas.height = FIELD_RES;
    fieldCtx = fieldCanvas.getContext ? fieldCanvas.getContext('2d') : null;
    if (fieldCtx && fieldCtx.createImageData) {
        fieldImg = fieldCtx.createImageData(FIELD_RES, FIELD_RES);
    }
}

function getConfig() {
    return {
        layers: Number(document.getElementById('layersInput')?.value || 2),
        neurons: Number(document.getElementById('neuronsInput')?.value || 6),
        activation: document.getElementById('activationSelect')?.value || 'tanh',
        lr: Number(document.getElementById('lrInput')?.value || 0.06),
        reg: Number(document.getElementById('regInput')?.value || 0)
    };
}

function rebuildNetwork() {
    const cfg = getConfig();
    const sizes = [2];
    for (let i = 0; i < cfg.layers; i++) sizes.push(cfg.neurons);
    sizes.push(1);
    net = new TinyMLP(sizes, cfg.activation);
    epoch = 0;
    lossHistory = [];
    updateStats(0, 0);
    renderAll();
}

function updateStats(loss, acc) {
    const epochEl = document.getElementById('epochVal');
    const lossEl = document.getElementById('lossVal');
    const accEl = document.getElementById('accVal');
    if (epochEl) epochEl.textContent = String(epoch);
    if (lossEl) lossEl.textContent = loss.toFixed(3);
    if (accEl) accEl.textContent = `${Math.round(acc * 100)}%`;
}

function mixWarmColor(p) {
    // Class A (0) -> terracotta #C45C3A (196,92,58)
    // Neutral (0.5) -> warm dark #1C1A17 (28,26,23)
    // Class B (1) -> warm gold #E6B85C (230,184,92)
    const dist = Math.abs(p - 0.5) * 2; // 0..1
    const t = Math.pow(dist, 0.72) * 0.78;
    const targetR = p >= 0.5 ? 230 : 196;
    const targetG = p >= 0.5 ? 184 : 92;
    const targetB = p >= 0.5 ? 92 : 58;
    return [
        Math.round(28 + (targetR - 28) * t),
        Math.round(26 + (targetG - 26) * t),
        Math.round(23 + (targetB - 23) * t)
    ];
}

function renderBoundary() {
    if (!nnCanvas || !nnCtx || !net || !fieldCtx || !fieldImg) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = nnCanvas.getBoundingClientRect();
    const targetW = Math.max(1, Math.floor(rect.width * dpr));
    const targetH = Math.max(1, Math.floor(rect.height * dpr));
    if (nnCanvas.width !== targetW || nnCanvas.height !== targetH) {
        nnCanvas.width = targetW;
        nnCanvas.height = targetH;
    }
    nnCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = rect.width;
    const h = rect.height;

    const buf = fieldImg.data;
    for (let py = 0; py < FIELD_RES; py++) {
        const y = 1 - (py / (FIELD_RES - 1)) * 2;
        for (let px = 0; px < FIELD_RES; px++) {
            const x = (px / (FIELD_RES - 1)) * 2 - 1;
            const p = net.predict(x, y);
            const [r, g, b] = mixWarmColor(p);
            const off = (py * FIELD_RES + px) * 4;
            buf[off] = r;
            buf[off + 1] = g;
            buf[off + 2] = b;
            buf[off + 3] = 255;
        }
    }
    fieldCtx.putImageData(fieldImg, 0, 0);

    nnCtx.imageSmoothingEnabled = true;
    nnCtx.drawImage(fieldCanvas, 0, 0, w, h);

    // Subtle axes
    nnCtx.strokeStyle = 'rgba(245, 240, 232, 0.14)';
    nnCtx.lineWidth = 1;
    nnCtx.beginPath();
    nnCtx.moveTo(w / 2, 0);
    nnCtx.lineTo(w / 2, h);
    nnCtx.moveTo(0, h / 2);
    nnCtx.lineTo(w, h / 2);
    nnCtx.stroke();

    // Points
    points.forEach(pt => {
        const px = ((pt.x + 1) / 2) * w;
        const py = ((1 - pt.y) / 2) * h;
        nnCtx.beginPath();
        nnCtx.arc(px, py, 5.2, 0, Math.PI * 2);
        nnCtx.fillStyle = pt.label === 1 ? '#E6B85C' : '#C45C3A';
        nnCtx.fill();
        nnCtx.lineWidth = 1.6;
        nnCtx.strokeStyle = '#1C1A17';
        nnCtx.stroke();
    });
}

function renderLossCurve() {
    if (!lossCanvas || !lossCtx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = lossCanvas.getBoundingClientRect();
    const targetW = Math.max(1, Math.floor(rect.width * dpr));
    const targetH = Math.max(1, Math.floor(rect.height * dpr));
    if (lossCanvas.width !== targetW || lossCanvas.height !== targetH) {
        lossCanvas.width = targetW;
        lossCanvas.height = targetH;
    }
    lossCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = rect.width;
    const h = rect.height;

    lossCtx.clearRect(0, 0, w, h);

    if (lossHistory.length < 2) {
        lossCtx.font = '10px "JetBrains Mono", monospace';
        lossCtx.fillStyle = '#A0968A';
        lossCtx.fillText('waiting for data...', 10, h / 2 + 3);
        return;
    }

    const maxLoss = Math.max(0.8, ...lossHistory);
    lossCtx.strokeStyle = '#C45C3A';
    lossCtx.lineWidth = 1.8;
    lossCtx.beginPath();
    lossHistory.forEach((val, i) => {
        const x = (i / (lossHistory.length - 1)) * (w - 12) + 6;
        const y = h - 8 - (val / maxLoss) * (h - 16);
        if (i === 0) lossCtx.moveTo(x, y);
        else lossCtx.lineTo(x, y);
    });
    lossCtx.stroke();
}

function renderAll() {
    renderBoundary();
    renderLossCurve();
}

function stepTraining(steps = 1) {
    if (!net || points.length === 0) return;
    const cfg = getConfig();
    let res = { loss: 0, acc: 0 };
    for (let s = 0; s < steps; s++) {
        res = net.trainEpoch(points, cfg.lr, cfg.reg);
        epoch++;
    }
    lossHistory.push(res.loss);
    if (lossHistory.length > 220) lossHistory.shift();
    updateStats(res.loss, res.acc);
    renderAll();
}

function loop() {
    if (running) {
        stepTraining(3);
    }
    rafId = requestAnimationFrame(loop);
}

function setRunning(next) {
    running = next;
    const btn = document.getElementById('playPauseBtn');
    if (!btn) return;
    const icon = btn.querySelector('ion-icon');
    const span = btn.querySelector('span');
    if (icon) icon.setAttribute('name', running ? 'pause-outline' : 'play-outline');
    if (span) span.textContent = running ? 'Pause' : 'Play';
}

function addCanvasPoint(clientX, clientY, label) {
    const rect = nnCanvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = 1 - ((clientY - rect.top) / rect.height) * 2;
    if (x < -1 || x > 1 || y < -1 || y > 1) return;
    points.push({ x, y, label });
    renderBoundary();
}

function init() {
    points = generatePreset(currentPreset);
    rebuildNetwork();

    window.addEventListener('resize', renderAll);

    nnCanvas?.addEventListener('click', (e) => {
        addCanvasPoint(e.clientX, e.clientY, activeBrush);
    });
    nnCanvas?.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        addCanvasPoint(e.clientX, e.clientY, activeBrush === 0 ? 1 : 0);
    });

    document.getElementById('brushA')?.addEventListener('click', () => {
        activeBrush = 0;
        document.getElementById('brushA')?.classList.add('active');
        document.getElementById('brushB')?.classList.remove('active');
    });
    document.getElementById('brushB')?.addEventListener('click', () => {
        activeBrush = 1;
        document.getElementById('brushB')?.classList.add('active');
        document.getElementById('brushA')?.classList.remove('active');
    });

    document.getElementById('playPauseBtn')?.addEventListener('click', () => setRunning(!running));
    document.getElementById('stepBtn')?.addEventListener('click', () => {
        setRunning(false);
        stepTraining(1);
    });
    document.getElementById('resetWeightsBtn')?.addEventListener('click', rebuildNetwork);
    document.getElementById('clearPointsBtn')?.addEventListener('click', () => {
        points = [];
        epoch = 0;
        lossHistory = [];
        updateStats(0, 0);
        renderAll();
    });

    document.querySelectorAll('#presetButtons [data-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
            currentPreset = btn.dataset.preset;
            document.querySelectorAll('#presetButtons [data-preset]').forEach(b => b.classList.remove('active-preset'));
            btn.classList.add('active-preset');
            points = generatePreset(currentPreset);
            rebuildNetwork();
        });
    });

    const syncSlider = (id, labelId, fmt, rebuild = false) => {
        const el = document.getElementById(id);
        const lbl = document.getElementById(labelId);
        el?.addEventListener('input', () => {
            if (lbl) lbl.textContent = fmt(el.value);
            if (rebuild) rebuildNetwork();
        });
    };

    syncSlider('layersInput', 'layersVal', (v) => v, true);
    syncSlider('neuronsInput', 'neuronsVal', (v) => v, true);
    syncSlider('lrInput', 'lrVal', (v) => Number(v).toFixed(3), false);
    syncSlider('regInput', 'regVal', (v) => Number(v).toFixed(3), false);
    document.getElementById('activationSelect')?.addEventListener('change', rebuildNetwork);

    rafId = requestAnimationFrame(loop);
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
