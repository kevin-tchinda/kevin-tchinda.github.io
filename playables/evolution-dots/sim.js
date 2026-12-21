// ============================================
// Evolution Dots; Genetic Algorithm Maze
// ============================================
const POP_SIZE = 70;
const GENOME_LEN = 260;
const MAX_SPEED = 4.2;
const DOT_RADIUS = 4;
const GOAL_RADIUS = 13;

let width = 820;
let height = 460;
let start = { x: 80, y: 230 };
let goal = { x: 740, y: 230 };
let walls = [];
let dots = [];
let championTrail = [];
let generation = 1;
let stepIdx = 0;
let bestSteps = GENOME_LEN;
let reachedCount = 0;
let running = true;
let drawMode = 'wall';
let simSpeed = 2;
let mutationRate = 0.06;

let dragging = false;
let dragStart = null;
let dragCurrent = null;

const canvas = document.getElementById('evoCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;

function randomAngleVec(mag = 0.72) {
    const a = Math.random() * Math.PI * 2;
    return { x: Math.cos(a) * mag, y: Math.sin(a) * mag };
}

function makeDot(genes = null, isChampion = false) {
    return {
        x: start.x,
        y: start.y,
        vx: 0,
        vy: 0,
        genes: genes || Array.from({ length: GENOME_LEN }, () => randomAngleVec()),
        alive: true,
        reached: false,
        steps: 0,
        fitness: 0,
        isChampion,
        trail: isChampion ? [{ x: start.x, y: start.y }] : null
    };
}

function defaultWalls() {
    walls = [
        { x: width * 0.34, y: height * 0.16, w: 18, h: height * 0.62 },
        { x: width * 0.62, y: height * 0.28, w: 18, h: height * 0.56 }
    ];
}

function initPopulation() {
    dots = Array.from({ length: POP_SIZE }, () => makeDot());
    generation = 1;
    stepIdx = 0;
    bestSteps = GENOME_LEN;
    reachedCount = 0;
    championTrail = [];
    updateStats();
}

function hitWall(x, y) {
    for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        if (x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h) return true;
    }
    return false;
}

function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
}

function stepSimulation() {
    let alive = 0;
    let reached = 0;

    for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        if (d.reached) {
            reached++;
            continue;
        }
        if (!d.alive) continue;

        if (stepIdx >= GENOME_LEN) {
            d.alive = false;
            continue;
        }

        const g = d.genes[stepIdx];
        d.vx += g.x;
        d.vy += g.y;
        const spd = Math.hypot(d.vx, d.vy);
        if (spd > MAX_SPEED) {
            d.vx = (d.vx / spd) * MAX_SPEED;
            d.vy = (d.vy / spd) * MAX_SPEED;
        }

        d.x += d.vx;
        d.y += d.vy;
        d.steps = stepIdx + 1;

        if (d.isChampion && d.trail && stepIdx % 2 === 0) {
            d.trail.push({ x: d.x, y: d.y });
        }

        if (dist(d.x, d.y, goal.x, goal.y) <= GOAL_RADIUS + DOT_RADIUS) {
            d.reached = true;
            d.alive = false;
            reached++;
            continue;
        }

        if (d.x < 6 || d.x > width - 6 || d.y < 6 || d.y > height - 6 || hitWall(d.x, d.y)) {
            d.alive = false;
            continue;
        }

        alive++;
    }

    stepIdx++;
    reachedCount = reached;

    if (alive === 0 || stepIdx >= GENOME_LEN) {
        evolveGeneration();
    }
}

function evaluateFitness() {
    let totalFit = 0;
    let best = null;

    for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        if (d.reached) {
            d.fitness = 1 / 12 + 12000 / (d.steps * d.steps);
        } else {
            const dg = Math.max(1, dist(d.x, d.y, goal.x, goal.y));
            // Reward closer dots and slightly penalize instant wall crashes
            d.fitness = 1 / (dg * dg) * (d.steps > 10 ? 1 : 0.45);
        }
        totalFit += d.fitness;
        if (!best || d.fitness > best.fitness) best = d;
    }

    if (best && best.reached && best.steps < bestSteps) {
        bestSteps = best.steps;
    }

    return { totalFit, best };
}

function pickParent(totalFit) {
    let r = Math.random() * totalFit;
    for (let i = 0; i < dots.length; i++) {
        r -= dots[i].fitness;
        if (r <= 0) return dots[i];
    }
    return dots[0];
}

function breedGenes(parentA, parentB) {
    const cut = Math.floor(Math.random() * GENOME_LEN);
    const child = new Array(GENOME_LEN);
    for (let i = 0; i < GENOME_LEN; i++) {
        if (Math.random() < mutationRate) {
            child[i] = randomAngleVec();
        } else {
            const src = i < cut ? parentA.genes[i] : parentB.genes[i];
            child[i] = { x: src.x, y: src.y };
        }
    }
    return child;
}

function evolveGeneration() {
    const { totalFit, best } = evaluateFitness();
    if (!best) return;

    if (best.trail && best.trail.length > 2) {
        championTrail = best.trail.slice();
    } else {
        // Record trail lazily by re-running the champion
        championTrail = [];
    }

    const nextPop = [];
    // Keep champion unaltered (elitism)
    const champGenes = best.genes.map(g => ({ x: g.x, y: g.y }));
    nextPop.push(makeDot(champGenes, true));

    while (nextPop.length < POP_SIZE) {
        const pA = pickParent(totalFit);
        const pB = pickParent(totalFit);
        nextPop.push(makeDot(breedGenes(pA, pB), false));
    }

    dots = nextPop;
    generation++;
    stepIdx = 0;
    reachedCount = 0;
    updateStats();
}

function updateStats() {
    const genEl = document.getElementById('genVal');
    const reachedEl = document.getElementById('reachedVal');
    const bestEl = document.getElementById('bestStepsVal');
    const aliveEl = document.getElementById('aliveVal');
    if (genEl) genEl.textContent = String(generation);
    if (reachedEl) reachedEl.textContent = String(reachedCount);
    if (bestEl) bestEl.textContent = bestSteps < GENOME_LEN ? String(bestSteps) : 'n/a';
    if (aliveEl) aliveEl.textContent = String(dots.filter(d => d.alive).length);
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

    // Rescale positions proportionally when viewport changes
    if (prevW > 0 && prevH > 0) {
        const sx = width / prevW;
        const sy = height / prevH;
        start.x *= sx;
        start.y *= sy;
        goal.x *= sx;
        goal.y *= sy;
        walls = walls.map(w => ({ x: w.x * sx, y: w.y * sy, w: Math.max(8, w.w * sx), h: Math.max(8, w.h * sy) }));
    }
}

function render() {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    // Subtle terminal grid
    ctx.strokeStyle = 'rgba(74, 66, 60, 0.28)';
    ctx.lineWidth = 1;
    for (let x = 40; x < width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }
    for (let y = 40; y < height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }

    // Previous champion path
    if (championTrail.length > 1) {
        ctx.strokeStyle = 'rgba(230, 184, 92, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        championTrail.forEach((p, i) => {
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
    }

    // Walls
    ctx.fillStyle = '#3A342E';
    ctx.strokeStyle = '#6E6257';
    ctx.lineWidth = 1.2;
    walls.forEach(w => {
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeRect(w.x, w.y, w.w, w.h);
    });

    // Live wall preview while dragging
    if (dragging && drawMode === 'wall' && dragStart && dragCurrent) {
        const rx = Math.min(dragStart.x, dragCurrent.x);
        const ry = Math.min(dragStart.y, dragCurrent.y);
        const rw = Math.max(10, Math.abs(dragCurrent.x - dragStart.x));
        const rh = Math.max(10, Math.abs(dragCurrent.y - dragStart.y));
        ctx.fillStyle = 'rgba(196, 92, 58, 0.25)';
        ctx.strokeStyle = '#C45C3A';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
    }

    // Start marker
    ctx.beginPath();
    ctx.arc(start.x, start.y, 9, 0, Math.PI * 2);
    ctx.strokeStyle = '#6BA5CB';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Goal marker
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, GOAL_RADIUS + 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230, 184, 92, 0.16)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, GOAL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = '#E6B85C';
    ctx.fill();

    // Dots
    dots.forEach(d => {
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.isChampion ? 5.2 : DOT_RADIUS, 0, Math.PI * 2);
        if (d.reached) ctx.fillStyle = '#6BCB8A';
        else if (d.isChampion) ctx.fillStyle = '#E6B85C';
        else if (!d.alive) ctx.fillStyle = 'rgba(196, 92, 58, 0.35)';
        else ctx.fillStyle = '#C45C3A';
        ctx.fill();
    });
}

function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function loop() {
    if (running) {
        for (let s = 0; s < simSpeed; s++) stepSimulation();
        if (stepIdx % 4 === 0) updateStats();
    }
    render();
    requestAnimationFrame(loop);
}

function init() {
    resizeCanvas();
    start = { x: width * 0.09, y: height * 0.5 };
    goal = { x: width * 0.9, y: height * 0.5 };
    defaultWalls();
    initPopulation();

    window.addEventListener('resize', resizeCanvas);

    canvas?.addEventListener('pointerdown', (e) => {
        const pos = getPointerPos(e);
        if (drawMode === 'goal') {
            goal = { x: Math.max(20, Math.min(width - 20, pos.x)), y: Math.max(20, Math.min(height - 20, pos.y)) };
            bestSteps = GENOME_LEN;
            return;
        }
        dragging = true;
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
        const rx = Math.min(dragStart.x, dragCurrent.x);
        const ry = Math.min(dragStart.y, dragCurrent.y);
        const rw = Math.max(12, Math.abs(dragCurrent.x - dragStart.x));
        const rh = Math.max(12, Math.abs(dragCurrent.y - dragStart.y));
        walls.push({ x: rx, y: ry, w: rw, h: rh });
        dragging = false;
        dragStart = null;
        dragCurrent = null;
        canvas.releasePointerCapture?.(e.pointerId);
    });

    document.getElementById('toggleRunBtn')?.addEventListener('click', () => {
        running = !running;
        const btn = document.getElementById('toggleRunBtn');
        btn?.querySelector('ion-icon')?.setAttribute('name', running ? 'pause-outline' : 'play-outline');
        const span = btn?.querySelector('span');
        if (span) span.textContent = running ? 'Pause' : 'Play';
    });

    document.getElementById('nextGenBtn')?.addEventListener('click', () => {
        let guard = 0;
        const currentGen = generation;
        while (generation === currentGen && guard < GENOME_LEN + 5) {
            stepSimulation();
            guard++;
        }
        updateStats();
    });

    document.getElementById('resetPopBtn')?.addEventListener('click', initPopulation);
    document.getElementById('clearWallsBtn')?.addEventListener('click', () => {
        walls = [];
        bestSteps = GENOME_LEN;
    });

    document.querySelectorAll('[data-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
            drawMode = btn.dataset.mode;
            document.querySelectorAll('[data-mode]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    document.getElementById('speedRange')?.addEventListener('input', (e) => {
        simSpeed = Number(e.target.value);
        const el = document.getElementById('speedVal');
        if (el) el.textContent = `${simSpeed}x`;
    });

    document.getElementById('mutationRange')?.addEventListener('input', (e) => {
        mutationRate = Number(e.target.value) / 100;
        const el = document.getElementById('mutationVal');
        if (el) el.textContent = `${e.target.value}%`;
    });

    requestAnimationFrame(loop);
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
