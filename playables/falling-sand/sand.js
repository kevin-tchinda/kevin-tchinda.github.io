// ============================================
// Falling-Sand Cellular Automata Sandbox
// ============================================
const COLS = 160;
const ROWS = 100;

const EMPTY = 0;
const SAND = 1;
const WATER = 2;
const WOOD = 3;
const FIRE = 4;
const STEAM = 5;
const ACID = 6;
const STONE = 7;

const grid = new Uint8Array(COLS * ROWS);
const tone = new Uint8Array(COLS * ROWS); // per-cell subtle shade jitter
const life = new Uint8Array(COLS * ROWS); // for fire & steam

let activeElem = SAND;
let brushSize = 3;
let paused = false;
let drawing = false;
let lastPos = null;
let frameTick = 0;

const canvas = document.getElementById('sandCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;
let imgData = null;
if (canvas && ctx) {
    canvas.width = COLS;
    canvas.height = ROWS;
    imgData = ctx.createImageData(COLS, ROWS);
}

function idx(x, y) {
    return y * COLS + x;
}

function inBounds(x, y) {
    return x >= 0 && x < COLS && y >= 0 && y < ROWS;
}

function setCell(x, y, elem) {
    if (!inBounds(x, y)) return;
    const i = idx(x, y);
    grid[i] = elem;
    tone[i] = Math.floor(Math.random() * 24);
    if (elem === FIRE) life[i] = 18 + Math.floor(Math.random() * 34);
    else if (elem === STEAM) life[i] = 45 + Math.floor(Math.random() * 75);
    else life[i] = 0;
}

function swapCells(iA, iB) {
    const tmpG = grid[iA]; grid[iA] = grid[iB]; grid[iB] = tmpG;
    const tmpT = tone[iA]; tone[iA] = tone[iB]; tone[iB] = tmpT;
    const tmpL = life[iA]; life[iA] = life[iB]; life[iB] = tmpL;
}

function paintCircle(cx, cy, elem) {
    const r = brushSize;
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r2) continue;
            const x = cx + dx;
            const y = cy + dy;
            if (!inBounds(x, y)) continue;
            const i = idx(x, y);
            if (elem === EMPTY) {
                setCell(x, y, EMPTY);
            } else if (elem === SAND || elem === WATER || elem === ACID || elem === FIRE) {
                if (grid[i] === EMPTY && Math.random() < 0.72) setCell(x, y, elem);
            } else {
                setCell(x, y, elem);
            }
        }
    }
}

function paintLine(x0, y0, x1, y1, elem) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        paintCircle(Math.round(x0 + (x1 - x0) * t), Math.round(y0 + (y1 - y0) * t), elem);
    }
}

function seedStarterScene() {
    grid.fill(EMPTY);
    life.fill(0);

    // Stone bowl
    for (let x = 36; x <= 124; x++) {
        setCell(x, 82, STONE);
        setCell(x, 83, STONE);
    }
    for (let y = 62; y <= 83; y++) {
        setCell(36, y, STONE);
        setCell(37, y, STONE);
        setCell(123, y, STONE);
        setCell(124, y, STONE);
    }

    // Wooden bridge across the bowl
    for (let x = 44; x <= 116; x++) {
        setCell(x, 54, WOOD);
        setCell(x, 55, WOOD);
    }

    // Water pool inside bowl
    for (let y = 72; y <= 81; y++) {
        for (let x = 40; x <= 120; x++) {
            setCell(x, y, WATER);
        }
    }

    // Sand pile falling on left side
    for (let y = 18; y <= 38; y++) {
        for (let x = 52; x <= 72; x++) {
            if (Math.random() < 0.65) setCell(x, y, SAND);
        }
    }

    // Small fire sparking on right side of wooden bridge
    for (let x = 96; x <= 104; x++) {
        setCell(x, 53, FIRE);
    }
}

function stepPhysics() {
    frameTick++;
    const leftToRight = (frameTick & 1) === 0;

    // Bottom-up scan for gravity-driven elements
    for (let y = ROWS - 1; y >= 0; y--) {
        for (let step = 0; step < COLS; step++) {
            const x = leftToRight ? step : COLS - 1 - step;
            const i = idx(x, y);
            const elem = grid[i];
            if (elem === EMPTY || elem === STONE || elem === WOOD || elem === STEAM) continue;

            if (elem === SAND) {
                if (y + 1 < ROWS) {
                    const below = idx(x, y + 1);
                    if (grid[below] === EMPTY || grid[below] === WATER || grid[below] === ACID) {
                        swapCells(i, below);
                        continue;
                    }
                    const dir = Math.random() < 0.5 ? -1 : 1;
                    for (const d of [dir, -dir]) {
                        const nx = x + d;
                        if (inBounds(nx, y + 1)) {
                            const diag = idx(nx, y + 1);
                            if (grid[diag] === EMPTY || grid[diag] === WATER || grid[diag] === ACID) {
                                swapCells(i, diag);
                                break;
                            }
                        }
                    }
                }
            } else if (elem === WATER) {
                if (y + 1 < ROWS) {
                    const below = idx(x, y + 1);
                    if (grid[below] === EMPTY) {
                        swapCells(i, below);
                        continue;
                    }
                    const dir = Math.random() < 0.5 ? -1 : 1;
                    let moved = false;
                    for (const d of [dir, -dir]) {
                        const nx = x + d;
                        if (inBounds(nx, y + 1) && grid[idx(nx, y + 1)] === EMPTY) {
                            swapCells(i, idx(nx, y + 1));
                            moved = true;
                            break;
                        }
                    }
                    if (!moved) {
                        for (const d of [dir, -dir]) {
                            const nx = x + d;
                            if (inBounds(nx, y) && grid[idx(nx, y)] === EMPTY) {
                                swapCells(i, idx(nx, y));
                                break;
                            }
                        }
                    }
                }
            } else if (elem === ACID) {
                // Dissolve adjacent wood, sand, or stone slowly
                const dirs = [[0, 1], [-1, 0], [1, 0], [0, -1]];
                let dissolved = false;
                for (const [dx, dy] of dirs) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (!inBounds(nx, ny)) continue;
                    const ni = idx(nx, ny);
                    const target = grid[ni];
                    if ((target === SAND || target === WOOD || target === STONE) && Math.random() < 0.08) {
                        setCell(nx, ny, Math.random() < 0.25 ? STEAM : EMPTY);
                        if (Math.random() < 0.45) setCell(x, y, EMPTY);
                        dissolved = true;
                        break;
                    }
                }
                if (dissolved) continue;

                // Otherwise flow like water
                if (y + 1 < ROWS) {
                    const below = idx(x, y + 1);
                    if (grid[below] === EMPTY) {
                        swapCells(i, below);
                        continue;
                    }
                    const dir = Math.random() < 0.5 ? -1 : 1;
                    if (inBounds(x + dir, y + 1) && grid[idx(x + dir, y + 1)] === EMPTY) {
                        swapCells(i, idx(x + dir, y + 1));
                    } else if (inBounds(x + dir, y) && grid[idx(x + dir, y)] === EMPTY) {
                        swapCells(i, idx(x + dir, y));
                    }
                }
            } else if (elem === FIRE) {
                if (life[i] > 0) life[i]--;
                if (life[i] === 0) {
                    setCell(x, y, Math.random() < 0.35 ? STEAM : EMPTY);
                    continue;
                }
                // Interact with neighbors
                const dirs = [[0, 1], [0, -1], [-1, 0], [1, 0]];
                let extinguished = false;
                for (const [dx, dy] of dirs) {
                    const nx = x + dx;
                    const ny = y + dy;
                    if (!inBounds(nx, ny)) continue;
                    const ni = idx(nx, ny);
                    if (grid[ni] === WATER) {
                        setCell(x, y, STEAM);
                        setCell(nx, ny, STEAM);
                        extinguished = true;
                        break;
                    }
                    if (grid[ni] === WOOD && Math.random() < 0.045) {
                        setCell(nx, ny, FIRE);
                    }
                }
                if (extinguished) continue;
            }
        }
    }

    // Top-down scan for rising elements (steam + flickering fire)
    for (let y = 0; y < ROWS; y++) {
        for (let step = 0; step < COLS; step++) {
            const x = leftToRight ? step : COLS - 1 - step;
            const i = idx(x, y);
            const elem = grid[i];
            if (elem === STEAM) {
                if (life[i] > 0) life[i]--;
                if (life[i] === 0) {
                    setCell(x, y, EMPTY);
                    continue;
                }
                if (y > 0 && Math.random() < 0.65) {
                    const drift = Math.floor(Math.random() * 3) - 1;
                    const nx = x + drift;
                    if (inBounds(nx, y - 1) && grid[idx(nx, y - 1)] === EMPTY) {
                        swapCells(i, idx(nx, y - 1));
                    }
                }
            } else if (elem === FIRE && y > 0 && Math.random() < 0.32) {
                const drift = Math.floor(Math.random() * 3) - 1;
                const nx = x + drift;
                if (inBounds(nx, y - 1) && grid[idx(nx, y - 1)] === EMPTY) {
                    swapCells(i, idx(nx, y - 1));
                }
            }
        }
    }
}

function renderGrid() {
    if (!ctx || !imgData) return;
    const data = imgData.data;
    let count = 0;

    for (let i = 0; i < grid.length; i++) {
        const elem = grid[i];
        const t = tone[i];
        const off = i * 4;
        let r = 22, g = 20, b = 18;

        if (elem !== EMPTY) count++;

        if (elem === SAND) {
            r = 216 + (t >> 1);
            g = 172 + (t >> 1);
            b = 80 + (t >> 1);
        } else if (elem === WATER) {
            r = 62 + (t >> 2);
            g = 132 + (t >> 1);
            b = 192 + t;
        } else if (elem === WOOD) {
            r = 108 + t;
            g = 70 + (t >> 1);
            b = 40 + (t >> 2);
        } else if (elem === FIRE) {
            const hot = Math.min(255, 195 + (life[i] * 2));
            r = hot;
            g = 68 + Math.min(140, life[i] * 3);
            b = 28 + (t >> 1);
        } else if (elem === STEAM) {
            r = 160 + (t >> 1);
            g = 152 + (t >> 1);
            b = 144 + (t >> 1);
        } else if (elem === ACID) {
            r = 104 + t;
            g = 196 + (t >> 1);
            b = 78 + (t >> 1);
        } else if (elem === STONE) {
            r = 102 + t;
            g = 94 + t;
            b = 86 + t;
        }

        data[off] = r;
        data[off + 1] = g;
        data[off + 2] = b;
        data[off + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);

    if (frameTick % 10 === 0) {
        const el = document.getElementById('particleCount');
        if (el) el.textContent = `${count.toLocaleString()} particles`;
    }
}

function pointerToGrid(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: Math.floor(((e.clientX - rect.left) / rect.width) * COLS),
        y: Math.floor(((e.clientY - rect.top) / rect.height) * ROWS)
    };
}

function loop() {
    if (drawing && lastPos) {
        paintCircle(lastPos.x, lastPos.y, activeElem);
    }
    if (!paused) {
        stepPhysics();
    }
    renderGrid();
    requestAnimationFrame(loop);
}

function init() {
    seedStarterScene();

    canvas?.addEventListener('pointerdown', (e) => {
        drawing = true;
        const pos = pointerToGrid(e);
        lastPos = pos;
        paintCircle(pos.x, pos.y, activeElem);
        canvas.setPointerCapture?.(e.pointerId);
    });

    canvas?.addEventListener('pointermove', (e) => {
        if (!drawing) return;
        const pos = pointerToGrid(e);
        if (lastPos) paintLine(lastPos.x, lastPos.y, pos.x, pos.y, activeElem);
        lastPos = pos;
    });

    const stopDraw = (e) => {
        drawing = false;
        lastPos = null;
        if (e?.pointerId !== undefined) canvas?.releasePointerCapture?.(e.pointerId);
    };
    canvas?.addEventListener('pointerup', stopDraw);
    canvas?.addEventListener('pointercancel', stopDraw);

    document.querySelectorAll('#elementButtons [data-elem]').forEach(btn => {
        btn.addEventListener('click', () => {
            activeElem = Number(btn.dataset.elem);
            document.querySelectorAll('#elementButtons [data-elem]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    document.getElementById('brushRange')?.addEventListener('input', (e) => {
        brushSize = Number(e.target.value);
        const val = document.getElementById('brushVal');
        if (val) val.textContent = String(brushSize);
    });

    document.getElementById('seedSceneBtn')?.addEventListener('click', seedStarterScene);
    document.getElementById('clearBtn')?.addEventListener('click', () => {
        grid.fill(EMPTY);
        life.fill(0);
    });
    document.getElementById('pauseBtn')?.addEventListener('click', (e) => {
        paused = !paused;
        e.currentTarget.textContent = paused ? 'Play' : 'Pause';
    });

    requestAnimationFrame(loop);
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
