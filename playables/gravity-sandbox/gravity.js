// ============================================
// Gravity & Orbit Slingshot Sandbox (N-Body)
// ============================================
const G = 120;
const SOFTENING = 36;
const MAX_TRAIL = 110;
const MAX_BODIES = 60;

const BODY_PRESETS = {
    moon: { mass: 1.5, color: '#6BA5CB', radiusScale: 2.3 },
    planet: { mass: 7, color: '#C45C3A', radiusScale: 2.5 },
    star: { mass: 180, color: '#E6B85C', radiusScale: 1.55 },
    blackhole: { mass: 420, color: '#0B0A09', radiusScale: 0.9 }
};

let width = 820;
let height = 480;
let bodies = [];
let starsBg = [];
let activeType = 'planet';
let paused = false;
let showTrails = true;

let dragging = false;
let dragStart = null;
let dragCurrent = null;

const canvas = document.getElementById('gravCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

function radiusFromMass(mass, type) {
    if (type === 'blackhole') return Math.max(10, Math.min(26, 7 + Math.cbrt(mass) * 1.4));
    if (type === 'star') return Math.max(10, Math.min(28, 4 + Math.cbrt(mass) * 2.1));
    return Math.max(3.5, Math.min(18, 2.2 + Math.cbrt(mass) * 2.1));
}

function makeBody(x, y, vx, vy, type, massOverride = null, colorOverride = null) {
    const preset = BODY_PRESETS[type] || BODY_PRESETS.planet;
    const mass = massOverride ?? preset.mass;
    return {
        x,
        y,
        vx,
        vy,
        mass,
        type,
        color: colorOverride || preset.color,
        radius: radiusFromMass(mass, type),
        trail: []
    };
}

function seedBgStars() {
    starsBg = Array.from({ length: 85 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.3 + 0.3,
        a: Math.random() * 0.45 + 0.1
    }));
}

function loadPreset(name) {
    const cx = width / 2;
    const cy = height / 2;
    bodies = [];

    if (name === 'solar') {
        bodies.push(makeBody(cx, cy, 0, 0, 'star', 240, '#E6B85C'));
        const orbits = [
            { d: 68, m: 3, t: 'moon', c: '#6BA5CB' },
            { d: 112, m: 8, t: 'planet', c: '#C45C3A' },
            { d: 162, m: 12, t: 'planet', c: '#6BCB8A' },
            { d: 210, m: 6, t: 'planet', c: '#D88D68' }
        ];
        orbits.forEach((o, i) => {
            const v = Math.sqrt((G * 240) / o.d);
            const ang = i * 1.55;
            const px = cx + Math.cos(ang) * o.d;
            const py = cy + Math.sin(ang) * o.d;
            const vx = -Math.sin(ang) * v;
            const vy = Math.cos(ang) * v;
            bodies.push(makeBody(px, py, vx, vy, o.t, o.m, o.c));
        });
    } else if (name === 'binary') {
        const sep = 62;
        const m = 160;
        const v = Math.sqrt((G * m) / (4 * sep)) * 0.96;
        bodies.push(makeBody(cx - sep, cy, 0, v, 'star', m, '#E6B85C'));
        bodies.push(makeBody(cx + sep, cy, 0, -v, 'star', m, '#C45C3A'));
        bodies.push(makeBody(cx, cy - 170, 14.5, 0, 'moon', 3, '#6BA5CB'));
        bodies.push(makeBody(cx, cy + 195, -13.6, 0, 'planet', 6, '#6BCB8A'));
    } else if (name === 'chaos') {
        bodies.push(makeBody(cx, cy, 0, 0, 'blackhole', 380, '#0B0A09'));
        for (let i = 0; i < 16; i++) {
            const ang = (i / 16) * Math.PI * 2;
            const d = 95 + Math.random() * 115;
            const v = Math.sqrt((G * 380) / d) * (0.72 + Math.random() * 0.45);
            const px = cx + Math.cos(ang) * d;
            const py = cy + Math.sin(ang) * d;
            const palette = ['#C45C3A', '#E6B85C', '#6BA5CB', '#6BCB8A'];
            bodies.push(makeBody(px, py, -Math.sin(ang) * v, Math.cos(ang) * v, 'planet', 3 + Math.random() * 7, palette[i % palette.length]));
        }
    }

    updateBodyCount();
}

function stepPhysics(dt) {
    const n = bodies.length;
    if (n === 0) return;

    const ax = new Float64Array(n);
    const ay = new Float64Array(n);

    for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
            const bi = bodies[i];
            const bj = bodies[j];
            const dx = bj.x - bi.x;
            const dy = bj.y - bi.y;
            const distSq = dx * dx + dy * dy + SOFTENING;
            const invDist = 1 / Math.sqrt(distSq);
            const force = (G * invDist * invDist * invDist);
            ax[i] += force * bj.mass * dx;
            ay[i] += force * bj.mass * dy;
            ax[j] -= force * bi.mass * dx;
            ay[j] -= force * bi.mass * dy;
        }
    }

    for (let i = 0; i < n; i++) {
        const b = bodies[i];
        b.vx += ax[i] * dt;
        b.vy += ay[i] * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > MAX_TRAIL) b.trail.shift();
    }

    // Handle inelastic collisions & merging
    const removed = new Set();
    for (let i = 0; i < n; i++) {
        if (removed.has(i)) continue;
        for (let j = i + 1; j < n; j++) {
            if (removed.has(j)) continue;
            const bi = bodies[i];
            const bj = bodies[j];
            const d = Math.hypot(bj.x - bi.x, bj.y - bi.y);
            if (d < (bi.radius + bj.radius) * 0.85) {
                const winner = bi.mass >= bj.mass ? bi : bj;
                const loser = winner === bi ? bj : bi;
                const totalMass = winner.mass + loser.mass;
                winner.vx = (winner.vx * winner.mass + loser.vx * loser.mass) / totalMass;
                winner.vy = (winner.vy * winner.mass + loser.vy * loser.mass) / totalMass;
                winner.x = (winner.x * winner.mass + loser.x * loser.mass) / totalMass;
                winner.y = (winner.y * winner.mass + loser.y * loser.mass) / totalMass;
                winner.mass = totalMass;
                winner.radius = radiusFromMass(totalMass, winner.type);
                removed.add(winner === bi ? j : i);
            }
        }
    }

    if (removed.size > 0) {
        bodies = bodies.filter((_, idx) => !removed.has(idx));
        updateBodyCount();
    }
}

function updateBodyCount() {
    const el = document.getElementById('bodyCount');
    if (el) el.textContent = `${bodies.length} ${bodies.length === 1 ? 'body' : 'bodies'}`;
}

function resizeCanvas() {
    if (!canvas || !ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const prevW = width;
    const prevH = height;
    width = Math.max(280, rect.width);
    height = Math.max(260, rect.height);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (prevW > 0 && prevH > 0) {
        const dx = (width - prevW) / 2;
        const dy = (height - prevH) / 2;
        bodies.forEach(b => {
            b.x += dx;
            b.y += dy;
            b.trail.forEach(t => { t.x += dx; t.y += dy; });
        });
    }
}

function render() {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    // Subtle background stars
    starsBg.forEach(s => {
        ctx.fillStyle = `rgba(245, 240, 232, ${s.a})`;
        ctx.beginPath();
        ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
        ctx.fill();
    });

    // Orbital trails
    if (showTrails) {
        bodies.forEach(b => {
            if (b.trail.length < 2) return;
            ctx.strokeStyle = b.type === 'blackhole' ? 'rgba(245, 240, 232, 0.25)' : b.color;
            ctx.lineWidth = b.type === 'star' ? 1.8 : 1.25;
            ctx.globalAlpha = 0.42;
            ctx.beginPath();
            b.trail.forEach((pt, idx) => {
                if (idx === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
            });
            ctx.stroke();
            ctx.globalAlpha = 1;
        });
    }

    // Bodies
    bodies.forEach(b => {
        if (b.type === 'star') {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 9, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(230, 184, 92, 0.16)';
            ctx.fill();
        } else if (b.type === 'blackhole') {
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.radius + 5, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(196, 92, 58, 0.85)';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = b.color;
        ctx.fill();

        if (b.type === 'blackhole') {
            ctx.strokeStyle = '#F5F0E8';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    });

    // Live slingshot preview vector
    if (dragging && dragStart && dragCurrent) {
        const vx = (dragStart.x - dragCurrent.x) * 0.24;
        const vy = (dragStart.y - dragCurrent.y) * 0.24;
        const previewR = radiusFromMass(BODY_PRESETS[activeType].mass, activeType);

        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#E6B85C';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(dragStart.x, dragStart.y);
        ctx.lineTo(dragStart.x + vx * 3.5, dragStart.y + vy * 3.5);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(dragStart.x, dragStart.y, previewR, 0, Math.PI * 2);
        ctx.fillStyle = BODY_PRESETS[activeType].color;
        ctx.globalAlpha = 0.75;
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function loop() {
    if (!paused) {
        // Two sub-steps keep orbits noticeably cleaner
        stepPhysics(0.08);
        stepPhysics(0.08);
    }
    render();
    requestAnimationFrame(loop);
}

function init() {
    seedBgStars();
    resizeCanvas();
    loadPreset('solar');

    window.addEventListener('resize', resizeCanvas);

    canvas?.addEventListener('pointerdown', (e) => {
        dragging = true;
        const pos = getPointerPos(e);
        dragStart = pos;
        dragCurrent = pos;
        canvas.setPointerCapture?.(e.pointerId);
    });

    canvas?.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        dragCurrent = getPointerPos(e);
    });

    canvas?.addEventListener('pointerup', (e) => {
        if (!dragging || !dragStart || !dragCurrent) return;
        const vx = (dragStart.x - dragCurrent.x) * 0.24;
        const vy = (dragStart.y - dragCurrent.y) * 0.24;
        if (bodies.length >= MAX_BODIES) bodies.shift();
        bodies.push(makeBody(dragStart.x, dragStart.y, vx, vy, activeType));
        updateBodyCount();
        dragging = false;
        dragStart = null;
        dragCurrent = null;
        canvas.releasePointerCapture?.(e.pointerId);
    });

    document.querySelectorAll('#bodyTypeButtons [data-type]').forEach(btn => {
        btn.addEventListener('click', () => {
            activeType = btn.dataset.type;
            document.querySelectorAll('#bodyTypeButtons [data-type]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => loadPreset(btn.dataset.preset));
    });

    document.getElementById('pauseBtn')?.addEventListener('click', (e) => {
        paused = !paused;
        e.currentTarget.textContent = paused ? 'Play' : 'Pause';
    });

    document.getElementById('trailsBtn')?.addEventListener('click', (e) => {
        showTrails = !showTrails;
        e.currentTarget.textContent = `Trails: ${showTrails ? 'on' : 'off'}`;
    });

    document.getElementById('clearBtn')?.addEventListener('click', () => {
        bodies = [];
        updateBodyCount();
    });

    requestAnimationFrame(loop);
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
