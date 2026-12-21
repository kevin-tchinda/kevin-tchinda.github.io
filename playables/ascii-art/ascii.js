// ============================================
// Live ASCII / Terminal Art Converter
// ============================================
const RAMPS = {
    classic: '@%#*+=-:. ',
    blocks: '█▓▒░ ',
    minimal: '#+-. ',
    binary: '10. '
};

let cols = 76;
let contrast = 1.15;
let rampKey = 'classic';
let tint = '#F5F0E8';
let inverted = false;
let sourceType = 'demo'; // 'demo' | 'image' | 'webcam'
let loadedImage = null;
let stream = null;
let rafId = null;
let lastAsciiText = '';

const outEl = document.getElementById('asciiOut');
const sampleCanvas = document.getElementById('sampleCanvas');
const sampleCtx = sampleCanvas ? sampleCanvas.getContext('2d', { willReadFrequently: true }) : null;
const video = document.getElementById('webcamVideo');

function renderDemoSource(targetCanvas, targetCtx) {
    targetCanvas.width = 240;
    targetCanvas.height = 160;
    const w = 240;
    const h = 160;
    targetCtx.fillStyle = '#050505';
    targetCtx.fillRect(0, 0, w, h);

    // Bold shaded sphere + rings for dramatic ASCII demo
    const grad = targetCtx.createRadialGradient(95, 62, 10, 120, 80, 68);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.55, '#8A8A8A');
    grad.addColorStop(1, '#101010');
    targetCtx.beginPath();
    targetCtx.arc(120, 80, 60, 0, Math.PI * 2);
    targetCtx.fillStyle = grad;
    targetCtx.fill();

    targetCtx.strokeStyle = '#E0E0E0';
    targetCtx.lineWidth = 5;
    targetCtx.beginPath();
    targetCtx.ellipse(120, 82, 98, 22, -0.22, 0, Math.PI * 2);
    targetCtx.stroke();

    targetCtx.fillStyle = '#FFFFFF';
    targetCtx.font = 'bold 26px monospace';
    targetCtx.fillText('>_', 18, 34);
}

function pixelsToAscii(imageData, w, h) {
    const ramp = RAMPS[rampKey] || RAMPS.classic;
    const lastIdx = ramp.length - 1;
    const data = imageData.data;
    const lines = [];

    for (let y = 0; y < h; y++) {
        let line = '';
        for (let x = 0; x < w; x++) {
            const off = (y * w + x) * 4;
            const r = data[off];
            const g = data[off + 1];
            const b = data[off + 2];
            let lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            lum = (lum - 0.5) * contrast + 0.5;
            lum = Math.max(0, Math.min(1, lum));
            if (inverted) lum = 1 - lum;
            const idx = Math.min(lastIdx, Math.floor((1 - lum) * lastIdx));
            line += ramp[idx];
        }
        lines.push(line);
    }
    return lines.join('\n');
}

function drawCurrentFrame() {
    if (!sampleCanvas || !sampleCtx || !outEl) return;

    let srcW = 240;
    let srcH = 160;
    let drawSource = null;

    if (sourceType === 'image' && loadedImage) {
        srcW = loadedImage.naturalWidth || loadedImage.width;
        srcH = loadedImage.naturalHeight || loadedImage.height;
        drawSource = loadedImage;
    } else if (sourceType === 'webcam' && video && video.readyState >= 2) {
        srcW = video.videoWidth || 320;
        srcH = video.videoHeight || 240;
        drawSource = video;
    } else {
        const tmp = document.createElement('canvas');
        const tCtx = tmp.getContext('2d');
        renderDemoSource(tmp, tCtx);
        drawSource = tmp;
    }

    // Account for monospace character aspect ratio (~2:1 tall)
    const rows = Math.max(12, Math.round((srcH / srcW) * cols * 0.5));
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;

    if (sourceType === 'webcam') {
        // Mirror webcam horizontally for natural feel
        sampleCtx.save();
        sampleCtx.translate(cols, 0);
        sampleCtx.scale(-1, 1);
        sampleCtx.drawImage(drawSource, 0, 0, cols, rows);
        sampleCtx.restore();
    } else {
        sampleCtx.drawImage(drawSource, 0, 0, cols, rows);
    }

    const frame = sampleCtx.getImageData(0, 0, cols, rows);
    lastAsciiText = pixelsToAscii(frame, cols, rows);
    outEl.style.color = tint;
    outEl.textContent = lastAsciiText;

    const dimEl = document.getElementById('dimInfo');
    if (dimEl) dimEl.textContent = `${cols} × ${rows} chars`;
}

function stopWebcam() {
    if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
    if (stream) {
        stream.getTracks().forEach(t => t.stop());
        stream = null;
    }
    const camBtn = document.getElementById('camBtn');
    camBtn?.classList.remove('active');
    const span = camBtn?.querySelector('span');
    if (span) span.textContent = 'Webcam';
}

function setStatus(msg) {
    const el = document.getElementById('statusMsg');
    if (el) el.textContent = msg;
}

function exportAsciiPng() {
    if (!lastAsciiText) return;
    const lines = lastAsciiText.split('\n');
    const fontSize = 12;
    const lineH = 12.5;
    const charW = 7.4;
    const pad = 20;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((lines[0]?.length || cols) * charW + pad * 2);
    canvas.height = Math.ceil(lines.length * lineH + pad * 2);
    const c = canvas.getContext('2d');
    c.fillStyle = '#141210';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = tint;
    c.font = `${fontSize}px "JetBrains Mono", monospace`;
    lines.forEach((line, i) => {
        c.fillText(line, pad, pad + (i + 1) * lineH);
    });
    const link = document.createElement('a');
    link.download = 'ascii-art.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
}

function init() {
    drawCurrentFrame();

    document.getElementById('imageInput')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        stopWebcam();
        const reader = new FileReader();
        reader.onload = () => {
            const img = new Image();
            img.onload = () => {
                loadedImage = img;
                sourceType = 'image';
                drawCurrentFrame();
                setStatus(`Loaded ${file.name}`);
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });

    document.getElementById('sampleBtn')?.addEventListener('click', () => {
        stopWebcam();
        sourceType = 'demo';
        drawCurrentFrame();
        setStatus('Showing demo graphic.');
    });

    document.getElementById('camBtn')?.addEventListener('click', async () => {
        if (sourceType === 'webcam') {
            stopWebcam();
            sourceType = loadedImage ? 'image' : 'demo';
            drawCurrentFrame();
            setStatus('Webcam stopped.');
            return;
        }
        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            video.srcObject = stream;
            await video.play();
            sourceType = 'webcam';
            const camBtn = document.getElementById('camBtn');
            camBtn?.classList.add('active');
            const span = camBtn?.querySelector('span');
            if (span) span.textContent = 'Stop cam';
            setStatus('Webcam active; running live locally.');
            const tick = () => {
                if (sourceType !== 'webcam') return;
                drawCurrentFrame();
                rafId = requestAnimationFrame(tick);
            };
            tick();
        } catch (err) {
            setStatus(`Camera unavailable: ${err.message}`);
        }
    });

    document.getElementById('widthRange')?.addEventListener('input', (e) => {
        cols = Number(e.target.value);
        const lbl = document.getElementById('widthVal');
        if (lbl) lbl.textContent = String(cols);
        drawCurrentFrame();
    });

    document.getElementById('contrastRange')?.addEventListener('input', (e) => {
        contrast = Number(e.target.value) / 100;
        const lbl = document.getElementById('contrastVal');
        if (lbl) lbl.textContent = contrast.toFixed(2);
        drawCurrentFrame();
    });

    document.getElementById('rampSelect')?.addEventListener('change', (e) => {
        rampKey = e.target.value;
        drawCurrentFrame();
    });

    document.getElementById('colorSelect')?.addEventListener('change', (e) => {
        tint = e.target.value;
        outEl.style.color = tint;
    });

    document.getElementById('invertBtn')?.addEventListener('click', (e) => {
        inverted = !inverted;
        e.currentTarget.classList.toggle('active', inverted);
        drawCurrentFrame();
    });

    document.getElementById('copyBtn')?.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(lastAsciiText);
            setStatus('Copied ASCII art to clipboard!');
        } catch {
            setStatus('Could not copy automatically; select text directly.');
        }
    });

    document.getElementById('pngBtn')?.addEventListener('click', () => {
        exportAsciiPng();
        setStatus('Exported ascii-art.png');
    });

    window.addEventListener('beforeunload', stopWebcam);
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
