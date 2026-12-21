// ============================================
// Weighted Decision Wheel
// ============================================
const SLICE_COLORS = ['#C45C3A', '#E6B85C', '#6BA5CB', '#6BCB8A', '#8D6E63', '#D88D68'];

const PRESETS = {
    dinner: [
        { label: 'Ramen', weight: 2 },
        { label: 'Tacos', weight: 2 },
        { label: 'Shawarma', weight: 3 },
        { label: 'Pizza', weight: 1 },
        { label: 'Cook at home', weight: 2 }
    ],
    break: [
        { label: 'Quick walk', weight: 2 },
        { label: 'Stretch 5 min', weight: 2 },
        { label: 'Hydrate', weight: 1 },
        { label: 'One anime ep', weight: 1 },
        { label: 'Swim later', weight: 1 }
    ],
    coin: [
        { label: 'Yes', weight: 1 },
        { label: 'No', weight: 1 }
    ]
};

let items = [];
let angle = 0;
let velocity = 0;
let spinning = false;
let elimination = false;
let soundOn = true;
let lastSliceIdx = -1;
let confetti = [];
let audioCtx = null;

const canvas = document.getElementById('wheelCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

function tickSound() {
    if (!soundOn) return;
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) audioCtx = new AC();
    }
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.025);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.032);
}

function getSliceAngles() {
    const totalW = items.reduce((s, it) => s + Math.max(1, it.weight), 0) || 1;
    let cur = 0;
    return items.map(it => {
        const span = (Math.max(1, it.weight) / totalW) * Math.PI * 2;
        const start = cur;
        cur += span;
        return { start, end: cur, item: it };
    });
}

function getPointerIndex() {
    if (items.length === 0) return -1;
    const slices = getSliceAngles();
    // Pointer sits at top (-PI/2)
    let rel = (-Math.PI / 2 - angle) % (Math.PI * 2);
    if (rel < 0) rel += Math.PI * 2;
    return slices.findIndex(s => rel >= s.start && rel < s.end);
}

function spawnConfetti(cx, cy) {
    for (let i = 0; i < 42; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 2 + Math.random() * 5;
        confetti.push({
            x: cx,
            y: cy,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 2.5,
            size: 3 + Math.random() * 4,
            color: SLICE_COLORS[i % SLICE_COLORS.length],
            life: 65 + Math.floor(Math.random() * 35)
        });
    }
}

function renderList() {
    const ul = document.getElementById('itemsList');
    if (!ul) return;
    ul.innerHTML = '';
    items.forEach((it, idx) => {
        const li = document.createElement('li');
        li.className = 'wheel-item';

        const left = document.createElement('div');
        left.className = 'wheel-item-left';
        const sw = document.createElement('span');
        sw.className = 'swatch';
        sw.style.background = SLICE_COLORS[idx % SLICE_COLORS.length];
        const lbl = document.createElement('span');
        lbl.className = 'wheel-item-label';
        lbl.textContent = it.label;
        left.appendChild(sw);
        left.appendChild(lbl);

        const right = document.createElement('div');
        right.style.display = 'flex';
        right.style.alignItems = 'center';
        right.style.gap = '0.25rem';
        const wSpan = document.createElement('span');
        wSpan.className = 'wheel-weight';
        wSpan.textContent = `w:${it.weight}`;
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'del-btn';
        del.textContent = '×';
        del.setAttribute('aria-label', `Remove ${it.label}`);
        del.addEventListener('click', () => {
            if (spinning) return;
            items.splice(idx, 1);
            renderList();
            drawWheel();
        });
        right.appendChild(wSpan);
        right.appendChild(del);

        li.appendChild(left);
        li.appendChild(right);
        ul.appendChild(li);
    });
}

function drawWheel() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const size = Math.max(220, Math.floor(rect.width));
    if (canvas.width !== Math.floor(size * dpr) || canvas.height !== Math.floor(size * dpr)) {
        canvas.width = Math.floor(size * dpr);
        canvas.height = Math.floor(size * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 20;

    ctx.clearRect(0, 0, size, size);

    if (items.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#4A423C';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#A0968A';
        ctx.font = '12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('Add options to spin', cx, cy + 4);
        return;
    }

    const slices = getSliceAngles();
    slices.forEach((s, idx) => {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, angle + s.start, angle + s.end);
        ctx.closePath();
        ctx.fillStyle = SLICE_COLORS[idx % SLICE_COLORS.length];
        ctx.fill();
        ctx.strokeStyle = '#1C1A17';
        ctx.lineWidth = 2;
        ctx.stroke();

        const mid = angle + (s.start + s.end) / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(mid);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#1C1A17';
        ctx.font = '600 12px Inter, sans-serif';
        const txt = s.item.label.length > 15 ? s.item.label.slice(0, 14) + '…' : s.item.label;
        ctx.fillText(txt, r - 14, 4);
        ctx.restore();
    });

    // Center hub
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#1C1A17';
    ctx.fill();
    ctx.strokeStyle = '#F5F0E8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pointer triangle at top
    ctx.beginPath();
    ctx.moveTo(cx, 26);
    ctx.lineTo(cx - 10, 6);
    ctx.lineTo(cx + 10, 6);
    ctx.closePath();
    ctx.fillStyle = '#F5F0E8';
    ctx.fill();

    // Confetti particles
    confetti.forEach(c => {
        ctx.fillStyle = c.color;
        ctx.globalAlpha = Math.max(0, c.life / 80);
        ctx.fillRect(c.x, c.y, c.size, c.size);
    });
    ctx.globalAlpha = 1;
}

function spinWheel() {
    if (spinning || items.length < 2) {
        if (items.length < 2) {
            const banner = document.getElementById('winnerBanner');
            if (banner) banner.textContent = '>_ add at least 2 options to spin.';
        }
        return;
    }
    spinning = true;
    lastSliceIdx = -1;
    velocity = 0.28 + Math.random() * 0.22;
    const spinBtn = document.getElementById('spinBtn');
    if (spinBtn) spinBtn.disabled = true;
    const banner = document.getElementById('winnerBanner');
    if (banner) banner.textContent = '>_ spinning...';
}

function loop() {
    if (spinning) {
        angle += velocity;
        velocity *= 0.986;

        const curIdx = getPointerIndex();
        if (curIdx !== lastSliceIdx && curIdx >= 0) {
            lastSliceIdx = curIdx;
            tickSound();
        }

        if (velocity < 0.0025) {
            spinning = false;
            velocity = 0;
            const winIdx = getPointerIndex();
            const winner = items[winIdx];
            const banner = document.getElementById('winnerBanner');
            const spinBtn = document.getElementById('spinBtn');
            if (spinBtn) spinBtn.disabled = false;

            if (winner) {
                if (banner) banner.textContent = `>_ winner: ${winner.label}${elimination ? ' (eliminated)' : ''}`;
                const rect = canvas.getBoundingClientRect();
                spawnConfetti(rect.width / 2, rect.width / 2);
                if (elimination) {
                    items.splice(winIdx, 1);
                    renderList();
                }
            }
        }
    }

    if (confetti.length > 0) {
        confetti.forEach(c => {
            c.x += c.vx;
            c.y += c.vy;
            c.vy += 0.14;
            c.life--;
        });
        confetti = confetti.filter(c => c.life > 0);
    }

    drawWheel();
    requestAnimationFrame(loop);
}

function loadPreset(name) {
    if (spinning) return;
    items = (PRESETS[name] || PRESETS.dinner).map(x => ({ ...x }));
    renderList();
    drawWheel();
}

function init() {
    loadPreset('dinner');
    window.addEventListener('resize', drawWheel);

    document.getElementById('spinBtn')?.addEventListener('click', spinWheel);
    canvas?.addEventListener('click', spinWheel);

    document.getElementById('addItemForm')?.addEventListener('submit', (e) => {
        e.preventDefault();
        if (spinning) return;
        const lblEl = document.getElementById('itemLabel');
        const wEl = document.getElementById('itemWeight');
        const label = lblEl?.value.trim();
        const weight = Math.max(1, Math.min(20, Number(wEl?.value || 1)));
        if (!label) return;
        items.push({ label, weight });
        lblEl.value = '';
        renderList();
        drawWheel();
    });

    document.getElementById('elimToggle')?.addEventListener('click', (e) => {
        elimination = !elimination;
        e.currentTarget.textContent = `Elimination: ${elimination ? 'on' : 'off'}`;
        e.currentTarget.classList.toggle('active', elimination);
    });

    document.getElementById('soundToggle')?.addEventListener('click', (e) => {
        soundOn = !soundOn;
        e.currentTarget.textContent = `Sound: ${soundOn ? 'on' : 'off'}`;
    });

    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
    });

    requestAnimationFrame(loop);
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
