// ============================================
// In-Browser Embedding & Similarity Explorer
// ============================================
const CLUSTER_COLORS = {
    ai: '#C45C3A',
    infra: '#E6B85C',
    ottawa: '#6BCB8A',
    food: '#6BA5CB',
    custom: '#F5F0E8'
};

// Starter concepts with clean 12D topic vectors for instant zero-download exploration.
// Once the visitor loads the live MiniLM model, every vector is replaced by real 384-dim embeddings.
const STARTER_ITEMS = [
    // AI & ML cluster
    { text: 'Fine-tuning a language model with LoRA', cluster: 'ai', vec: [0.95, 0.85, 0.25, 0.20, 0.05, 0.05, 0.02, 0.02, 0.03, 0.02, 0.02, 0.04] },
    { text: 'Vector retrieval augmented generation', cluster: 'ai', vec: [0.90, 0.80, 0.35, 0.25, 0.04, 0.03, 0.02, 0.02, 0.02, 0.03, 0.02, 0.02] },
    { text: 'Neural network backpropagation training', cluster: 'ai', vec: [0.92, 0.72, 0.15, 0.10, 0.02, 0.02, 0.03, 0.04, 0.01, 0.02, 0.01, 0.02] },
    { text: 'Transformer attention mechanism', cluster: 'ai', vec: [0.88, 0.90, 0.18, 0.12, 0.03, 0.02, 0.01, 0.02, 0.02, 0.01, 0.02, 0.02] },
    // Security & Infra cluster
    { text: 'Docker containers and Kubernetes pods', cluster: 'infra', vec: [0.18, 0.15, 0.92, 0.82, 0.04, 0.04, 0.02, 0.02, 0.03, 0.02, 0.03, 0.02] },
    { text: 'Zero-trust firewall authentication', cluster: 'infra', vec: [0.14, 0.12, 0.86, 0.90, 0.03, 0.02, 0.02, 0.04, 0.01, 0.02, 0.01, 0.02] },
    { text: 'FastAPI REST endpoint deployment', cluster: 'infra', vec: [0.35, 0.22, 0.85, 0.68, 0.05, 0.03, 0.02, 0.03, 0.02, 0.03, 0.02, 0.04] },
    { text: 'Encrypted database backup pipeline', cluster: 'infra', vec: [0.12, 0.10, 0.82, 0.88, 0.02, 0.02, 0.01, 0.02, 0.02, 0.01, 0.02, 0.01] },
    // Ottawa & Daily Life cluster
    { text: 'Skating on the Rideau Canal in winter', cluster: 'ottawa', vec: [0.02, 0.03, 0.04, 0.02, 0.92, 0.86, 0.18, 0.20, 0.05, 0.04, 0.02, 0.03] },
    { text: 'Light rail transit commute downtown', cluster: 'ottawa', vec: [0.04, 0.03, 0.12, 0.08, 0.88, 0.72, 0.22, 0.18, 0.04, 0.05, 0.03, 0.02] },
    { text: 'Morning lap swimming at the pool', cluster: 'ottawa', vec: [0.02, 0.02, 0.03, 0.04, 0.68, 0.82, 0.35, 0.28, 0.08, 0.06, 0.05, 0.04] },
    { text: 'Snowy forecast across Ontario', cluster: 'ottawa', vec: [0.03, 0.02, 0.04, 0.03, 0.85, 0.80, 0.15, 0.22, 0.03, 0.02, 0.02, 0.02] },
    // Food & Kitchen cluster
    { text: 'Simmering spiced tomato pasta sauce', cluster: 'food', vec: [0.02, 0.02, 0.02, 0.01, 0.05, 0.04, 0.03, 0.04, 0.94, 0.88, 0.22, 0.18] },
    { text: 'Fresh sourdough bread baking in oven', cluster: 'food', vec: [0.02, 0.03, 0.03, 0.02, 0.06, 0.05, 0.04, 0.02, 0.90, 0.84, 0.35, 0.20] },
    { text: 'Pour-over espresso coffee beans', cluster: 'food', vec: [0.03, 0.02, 0.02, 0.03, 0.08, 0.06, 0.03, 0.05, 0.80, 0.76, 0.48, 0.32] },
    { text: 'Grilled salmon with lemon and herbs', cluster: 'food', vec: [0.02, 0.02, 0.01, 0.02, 0.04, 0.04, 0.02, 0.03, 0.89, 0.92, 0.18, 0.24] }
];

let points = [];
let projected = []; // [{ x, y }] normalized to [0, 1]
let screenPoints = []; // [{ px, py }]
let selectedIndex = 0;
let hoveredIndex = -1;
let modelReady = false;
let modelLoading = false;
let worker = null;
let currentDims = 12;
let reqCounter = 0;
const pendingRequests = new Map();
const queuedPhrases = [];

const canvas = document.getElementById('embeddingCanvas');
const ctx = canvas.getContext('2d');

// ============================================
// Vector Math & Pure-JS PCA (Power Iteration)
// ============================================
function cosineSimilarity(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        magA += a[i] * a[i];
        magB += b[i] * b[i];
    }
    const denom = Math.sqrt(magA) * Math.sqrt(magB);
    return denom > 0 ? dot / denom : 0;
}

function powerIterationPC(centered, dims, iterations = 35, seed = 1) {
    const v = new Array(dims);
    let norm = 0;
    for (let j = 0; j < dims; j++) {
        // Deterministic pseudo-random seed for stable 2D layout across reloads
        const val = Math.sin((j + 1) * 12.9898 + seed * 78.233) * 43758.5453;
        v[j] = val - Math.floor(val) - 0.5;
        norm += v[j] * v[j];
    }
    norm = Math.sqrt(norm) || 1;
    for (let j = 0; j < dims; j++) v[j] /= norm;

    const w = new Array(dims);
    for (let it = 0; it < iterations; it++) {
        w.fill(0);
        for (let i = 0; i < centered.length; i++) {
            const row = centered[i];
            let dot = 0;
            for (let j = 0; j < dims; j++) dot += row[j] * v[j];
            for (let j = 0; j < dims; j++) w[j] += row[j] * dot;
        }
        let wNorm = 0;
        for (let j = 0; j < dims; j++) wNorm += w[j] * w[j];
        wNorm = Math.sqrt(wNorm);
        if (wNorm < 1e-10) break;
        for (let j = 0; j < dims; j++) v[j] = w[j] / wNorm;
    }
    return v;
}

function computePCA2D(items) {
    const n = items.length;
    if (n === 0) return [];
    if (n === 1) return [{ x: 0.5, y: 0.5 }];

    const dims = items[0].vec.length;
    const mean = new Array(dims).fill(0);
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < dims; j++) mean[j] += items[i].vec[j];
    }
    for (let j = 0; j < dims; j++) mean[j] /= n;

    const centered = items.map(it => it.vec.map((val, j) => val - mean[j]));

    // Principal component 1
    const pc1 = powerIterationPC(centered, dims, 40, 1);

    // Deflate along pc1 for orthogonal pc2
    const deflated = centered.map(row => {
        let proj = 0;
        for (let j = 0; j < dims; j++) proj += row[j] * pc1[j];
        return row.map((val, j) => val - proj * pc1[j]);
    });

    const pc2 = powerIterationPC(deflated, dims, 40, 2);

    const coords = centered.map(row => {
        let x = 0;
        let y = 0;
        for (let j = 0; j < dims; j++) {
            x += row[j] * pc1[j];
            y += row[j] * pc2[j];
        }
        return { x, y };
    });

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    coords.forEach(c => {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y < minY) minY = c.y;
        if (c.y > maxY) maxY = c.y;
    });

    const spanX = (maxX - minX) || 1;
    const spanY = (maxY - minY) || 1;
    return coords.map(c => ({
        x: (c.x - minX) / spanX,
        y: (c.y - minY) / spanY
    }));
}

// ============================================
// Canvas Rendering
// ============================================
function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMap();
}

function getNeighbors(idx, count = 4) {
    if (idx < 0 || idx >= points.length) return [];
    const base = points[idx];
    const ranked = [];
    for (let i = 0; i < points.length; i++) {
        if (i === idx) continue;
        ranked.push({
            index: i,
            point: points[i],
            score: cosineSimilarity(base.vec, points[i].vec)
        });
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, count);
}

function drawMap() {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const padX = 56;
    const padY = 44;

    ctx.clearRect(0, 0, w, h);

    // Subtle terminal grid
    ctx.strokeStyle = 'rgba(74, 66, 60, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
        const gx = (w / 6) * i;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
    }
    for (let i = 1; i < 5; i++) {
        const gy = (h / 5) * i;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
    }

    screenPoints = projected.map(p => ({
        px: padX + p.x * (w - padX * 2),
        py: padY + (1 - p.y) * (h - padY * 2)
    }));

    // Draw similarity edges from selected point to its top 4 neighbors
    const activeIdx = hoveredIndex >= 0 ? hoveredIndex : selectedIndex;
    if (activeIdx >= 0 && screenPoints[activeIdx]) {
        const origin = screenPoints[activeIdx];
        const neighbors = getNeighbors(activeIdx, 4);
        neighbors.forEach(n => {
            const target = screenPoints[n.index];
            if (!target) return;
            const alpha = Math.max(0.15, Math.min(0.9, (n.score + 0.1) * 0.85));
            ctx.strokeStyle = `rgba(230, 184, 92, ${alpha.toFixed(2)})`;
            ctx.lineWidth = 1 + Math.max(0, n.score) * 1.6;
            ctx.beginPath();
            ctx.moveTo(origin.px, origin.py);
            ctx.lineTo(target.px, target.py);
            ctx.stroke();

            // Midpoint score label
            const mx = (origin.px + target.px) / 2;
            const my = (origin.py + target.py) / 2;
            ctx.font = '10px "JetBrains Mono", monospace';
            ctx.fillStyle = '#E6B85C';
            ctx.textAlign = 'center';
            ctx.fillText(n.score.toFixed(2), mx, my - 4);
        });
    }

    // Draw nodes and concise labels
    points.forEach((pt, idx) => {
        const pos = screenPoints[idx];
        if (!pos) return;
        const isSelected = idx === selectedIndex;
        const isHovered = idx === hoveredIndex;
        const color = CLUSTER_COLORS[pt.cluster] || '#F5F0E8';
        const radius = isSelected ? 7.5 : (isHovered ? 6.5 : 5);

        if (isSelected || pt.cluster === 'custom') {
            ctx.beginPath();
            ctx.arc(pos.px, pos.py, radius + 4.5, 0, Math.PI * 2);
            ctx.strokeStyle = isSelected ? 'rgba(230, 184, 92, 0.8)' : 'rgba(245, 240, 232, 0.35)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(pos.px, pos.py, radius, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        const short = pt.text.length > 24 ? pt.text.slice(0, 22) + '…' : pt.text;
        ctx.font = isSelected ? '600 10.5px Inter, sans-serif' : '10px Inter, sans-serif';
        ctx.fillStyle = isSelected || isHovered ? '#F5F0E8' : 'rgba(200, 192, 181, 0.82)';
        ctx.textAlign = 'center';
        ctx.fillText(short, pos.px, pos.py + radius + 13);
    });
}

// ============================================
// UI Panels
// ============================================
function updateInspector() {
    const phraseEl = document.getElementById('selectedPhrase');
    const metaEl = document.getElementById('selectedMeta');
    const listEl = document.getElementById('neighborsList');

    const pt = points[selectedIndex];
    if (!pt || !phraseEl || !metaEl || !listEl) return;

    phraseEl.textContent = pt.text;
    metaEl.textContent = `${pt.cluster.toUpperCase()}; ${modelReady ? `live ${currentDims}D` : 'demo 12D'} cosine similarity`;

    const neighbors = getNeighbors(selectedIndex, 5);
    listEl.innerHTML = '';
    neighbors.forEach(n => {
        const li = document.createElement('li');
        li.className = 'neighbor-item';
        const pct = Math.max(0, Math.min(100, Math.round(((n.score + 1) / 2) * 100)));

        const row = document.createElement('div');
        row.className = 'neighbor-row';
        const label = document.createElement('span');
        label.textContent = n.point.text;
        const score = document.createElement('span');
        score.className = 'neighbor-score';
        score.textContent = n.score.toFixed(3);
        row.appendChild(label);
        row.appendChild(score);

        const track = document.createElement('div');
        track.className = 'sim-bar-track';
        const fill = document.createElement('div');
        fill.className = 'sim-bar-fill';
        fill.style.width = `${pct}%`;
        fill.style.backgroundColor = CLUSTER_COLORS[n.point.cluster] || '#C45C3A';
        track.appendChild(fill);

        li.appendChild(row);
        li.appendChild(track);
        li.addEventListener('click', () => {
            selectedIndex = n.index;
            updateInspector();
            drawMap();
        });
        listEl.appendChild(li);
    });
}

function populateCompareDropdowns() {
    const selA = document.getElementById('compareA');
    const selB = document.getElementById('compareB');
    if (!selA || !selB) return;

    const prevA = Number(selA.value) || 0;
    const prevB = Number(selB.value) || 1;

    [selA, selB].forEach(sel => {
        sel.innerHTML = '';
        points.forEach((pt, idx) => {
            const opt = document.createElement('option');
            opt.value = String(idx);
            opt.textContent = pt.text;
            sel.appendChild(opt);
        });
    });

    selA.value = String(prevA < points.length ? prevA : 0);
    selB.value = String(prevB < points.length ? prevB : Math.min(1, points.length - 1));
    updateCompareScore();
}

function updateCompareScore() {
    const selA = document.getElementById('compareA');
    const selB = document.getElementById('compareB');
    const scoreEl = document.getElementById('compareScore');
    if (!selA || !selB || !scoreEl) return;

    const a = points[Number(selA.value)];
    const b = points[Number(selB.value)];
    const score = (a && b) ? cosineSimilarity(a.vec, b.vec) : 0;
    scoreEl.textContent = score.toFixed(3);
}

function setStatus(state, text, progress = null) {
    const dot = document.getElementById('modelDot');
    const txt = document.getElementById('modelStatusText');
    const track = document.getElementById('progressTrack');
    const fill = document.getElementById('progressFill');

    if (dot) {
        dot.className = 'status-dot' + (state ? ` ${state}` : '');
    }
    if (txt) txt.textContent = text;

    if (track && fill) {
        if (typeof progress === 'number') {
            track.hidden = false;
            fill.style.width = `${Math.max(2, Math.min(100, progress))}%`;
        } else if (state !== 'loading') {
            track.hidden = true;
            fill.style.width = '0%';
        }
    }
}

// ============================================
// Worker Bridge (Transformers.js)
// ============================================
function requestEmbed(texts) {
    return new Promise((resolve, reject) => {
        if (!worker) return reject(new Error('Worker not initialized.'));
        const id = ++reqCounter;
        pendingRequests.set(id, { resolve, reject });
        worker.postMessage({ type: 'embed', id, texts });
    });
}

function initLiveModel() {
    if (modelLoading || modelReady) return;
    modelLoading = true;

    const loadBtn = document.getElementById('loadModelBtn');
    if (loadBtn) {
        loadBtn.disabled = true;
        loadBtn.textContent = 'Loading model...';
    }
    setStatus('loading', 'Starting Web Worker...', 5);

    worker = new Worker('worker.js', { type: 'module' });

    worker.addEventListener('message', async (event) => {
        const msg = event.data || {};
        if (msg.type === 'status') {
            setStatus('loading', msg.text);
        } else if (msg.type === 'progress') {
            setStatus('loading', `Downloading weights (${msg.progress}%)`, msg.progress);
        } else if (msg.type === 'ready') {
            try {
                setStatus('loading', 'Embedding starter concepts in 384D...', 95);
                const result = await requestEmbed(points.map(p => p.text));
                currentDims = result.dims;
                points = points.map((p, i) => ({ ...p, vec: result.vectors[i] }));
                projected = computePCA2D(points);
                modelReady = true;
                modelLoading = false;

                setStatus('ready', `Live MiniLM-L6-v2 ready (${currentDims}D; cached locally)`);
                const dimBadge = document.getElementById('dimBadge');
                if (dimBadge) dimBadge.textContent = `Live ${currentDims}D → PCA 2D`;
                if (loadBtn) {
                    loadBtn.textContent = 'Live model active';
                    loadBtn.disabled = true;
                }
                const phraseInput = document.getElementById('phraseInput');
                const embedBtn = document.getElementById('embedBtn');
                const addHint = document.getElementById('addHint');
                if (phraseInput) phraseInput.disabled = false;
                if (embedBtn) embedBtn.disabled = false;
                if (addHint) addHint.textContent = 'Try adding a phrase in English or French and watch where it lands.';

                updateInspector();
                populateCompareDropdowns();
                drawMap();

                // Process any custom phrases queued while the model was loading
                if (queuedPhrases.length > 0) {
                    const batch = queuedPhrases.splice(0, queuedPhrases.length);
                    for (const phrase of batch) {
                        await embedAndPlotPhrase(phrase);
                    }
                }
            } catch (err) {
                modelLoading = false;
                setStatus('error', `Embedding failed: ${err.message}`);
                if (loadBtn) {
                    loadBtn.disabled = false;
                    loadBtn.textContent = 'Retry live model';
                }
            }
        } else if (msg.type === 'embedded') {
            const req = pendingRequests.get(msg.id);
            if (req) {
                pendingRequests.delete(msg.id);
                req.resolve({ vectors: msg.vectors, dims: msg.dims });
            }
        } else if (msg.type === 'error') {
            if (msg.id && pendingRequests.has(msg.id)) {
                const req = pendingRequests.get(msg.id);
                pendingRequests.delete(msg.id);
                req.reject(new Error(msg.message));
            } else {
                modelLoading = false;
                queuedPhrases.length = 0;
                const embedBtn = document.getElementById('embedBtn');
                if (embedBtn) {
                    embedBtn.disabled = false;
                    embedBtn.textContent = 'Embed & plot';
                }
                setStatus('error', `Model unavailable: ${msg.message}; demo map remains interactive.`);
                if (loadBtn) {
                    loadBtn.disabled = false;
                    loadBtn.textContent = 'Retry live model';
                }
            }
        }
    });

    worker.addEventListener('error', (err) => {
        console.error('Embedding worker error:', err);
        modelLoading = false;
        queuedPhrases.length = 0;
        const embedBtn = document.getElementById('embedBtn');
        if (embedBtn) {
            embedBtn.disabled = false;
            embedBtn.textContent = 'Embed & plot';
        }
        setStatus('error', `Worker error: ${err.message || 'failed to load module'}; demo map remains active.`);
        if (loadBtn) {
            loadBtn.disabled = false;
            loadBtn.textContent = 'Retry live model';
        }
    });

    worker.postMessage({ type: 'load' });
}

async function embedAndPlotPhrase(text) {
    const embedBtn = document.getElementById('embedBtn');
    if (embedBtn) {
        embedBtn.disabled = true;
        embedBtn.textContent = 'Embedding...';
    }
    try {
        const res = await requestEmbed([text]);
        points.push({ text, cluster: 'custom', vec: res.vectors[0] });
        projected = computePCA2D(points);
        selectedIndex = points.length - 1;
        updateInspector();
        populateCompareDropdowns();
        const selB = document.getElementById('compareB');
        if (selB) {
            selB.value = String(selectedIndex);
            updateCompareScore();
        }
        drawMap();
    } catch (err) {
        setStatus('error', `Could not embed phrase: ${err.message}`);
    } finally {
        if (embedBtn) {
            embedBtn.disabled = false;
            embedBtn.textContent = 'Embed & plot';
        }
    }
}

// ============================================
// Pointer & Form Interactions
// ============================================
function hitTest(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = -1;
    let bestDist = 18;
    screenPoints.forEach((pos, idx) => {
        const d = Math.hypot(x - pos.px, y - pos.py);
        if (d < bestDist) {
            bestDist = d;
            best = idx;
        }
    });
    return best;
}

function resetStarterPoints() {
    points = STARTER_ITEMS.map(it => ({ ...it, vec: it.vec.slice() }));
    selectedIndex = 0;
    hoveredIndex = -1;
    currentDims = 12;

    if (modelReady && worker) {
        setStatus('loading', 'Re-embedding starter concepts...', 50);
        requestEmbed(points.map(p => p.text))
            .then(res => {
                currentDims = res.dims;
                points = points.map((p, i) => ({ ...p, vec: res.vectors[i] }));
                projected = computePCA2D(points);
                setStatus('ready', `Live MiniLM-L6-v2 ready (${currentDims}D; cached locally)`);
                updateInspector();
                populateCompareDropdowns();
                drawMap();
            })
            .catch(err => setStatus('error', err.message));
        return;
    }

    projected = computePCA2D(points);
    updateInspector();
    populateCompareDropdowns();
    drawMap();
}

function init() {
    resetStarterPoints();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    canvas.addEventListener('mousemove', (e) => {
        const hit = hitTest(e.clientX, e.clientY);
        if (hit !== hoveredIndex) {
            hoveredIndex = hit;
            canvas.style.cursor = hit >= 0 ? 'pointer' : 'crosshair';
            drawMap();
        }
    });

    canvas.addEventListener('mouseleave', () => {
        hoveredIndex = -1;
        drawMap();
    });

    canvas.addEventListener('click', (e) => {
        const hit = hitTest(e.clientX, e.clientY);
        if (hit >= 0) {
            selectedIndex = hit;
            updateInspector();
            drawMap();
        }
    });

    document.getElementById('loadModelBtn')?.addEventListener('click', initLiveModel);
    document.getElementById('resetBtn')?.addEventListener('click', resetStarterPoints);
    document.getElementById('compareA')?.addEventListener('change', updateCompareScore);
    document.getElementById('compareB')?.addEventListener('change', updateCompareScore);

    document.getElementById('addPhraseForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const input = document.getElementById('phraseInput');
        const embedBtn = document.getElementById('embedBtn');
        const text = input?.value.trim();
        if (!text) return;

        input.value = '';

        if (!modelReady) {
            queuedPhrases.push(text);
            if (embedBtn) {
                embedBtn.disabled = true;
                embedBtn.textContent = 'Queued...';
            }
            const addHint = document.getElementById('addHint');
            if (addHint) addHint.textContent = 'Loading live model; your phrase will be plotted as soon as it is ready.';
            if (!modelLoading) initLiveModel();
            return;
        }

        await embedAndPlotPhrase(text);
    });
}

document.addEventListener('DOMContentLoaded', init);
