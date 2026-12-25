// ============================================
// Web Audio 16-Step Beat & Synth Sequencer
// 10 Voices + Loop-Cycle Auto-Mute + WAV Export
// ============================================
const STEPS = 16;

const TRACKS = [
    // Percussion
    { key: 'kick',    label: 'Kick',     group: 'perc',  color: '#C45C3A', vol: 0.90 },
    { key: 'snare',   label: 'Snare',    group: 'perc',  color: '#6BA5CB', vol: 0.72 },
    { key: 'clap',    label: 'Clap',     group: 'perc',  color: '#D87D5A', vol: 0.68 },
    { key: 'hat',     label: 'Hi-Hat',   group: 'perc',  color: '#E6B85C', vol: 0.65 },
    { key: 'openhat', label: 'Open Hat', group: 'perc',  color: '#F2C96B', vol: 0.52 },
    { key: 'rim',     label: 'Rim',      group: 'perc',  color: '#6BCB8A', vol: 0.68 },
    { key: 'conga',   label: 'Conga',    group: 'perc',  color: '#8FB996', vol: 0.66 },
    // Synth & Melodic
    { key: 'bass',    label: 'Bass',     group: 'synth', color: '#D88D68', vol: 0.78 },
    { key: 'pad',     label: 'Chord',    group: 'synth', color: '#9D88C4', vol: 0.48 },
    { key: 'arp',     label: 'Arp Lead', group: 'synth', color: '#7AC4C4', vol: 0.46 }
];

const SCALES = {
    a_minor: {
        bass: [55.00, 61.74, 65.41, 73.42, 82.41, 87.31, 98.00],
        chord: [
            [220.00, 261.63, 329.63, 392.00], // Am7
            [174.61, 220.00, 261.63, 329.63], // Fmaj7
            [196.00, 246.94, 293.66, 392.00], // G
            [164.81, 196.00, 246.94, 329.63]  // Em7
        ],
        lead: [440.00, 493.88, 523.25, 587.33, 659.25, 783.99, 880.00]
    },
    c_minor: {
        bass: [65.41, 73.42, 77.78, 87.31, 98.00, 103.83, 116.54],
        chord: [
            [261.63, 311.13, 392.00, 466.16], // Cm7
            [207.65, 261.63, 311.13, 392.00], // Abmaj7
            [233.08, 293.66, 349.23, 466.16], // Bb
            [196.00, 233.08, 293.66, 392.00]  // Gm7
        ],
        lead: [523.25, 587.33, 622.25, 698.46, 783.99, 932.33, 1046.50]
    },
    f_sharp_minor: {
        bass: [46.25, 51.91, 55.00, 61.74, 69.30, 73.42, 82.41],
        chord: [
            [185.00, 220.00, 277.18, 329.63], // F#m7
            [146.83, 185.00, 220.00, 277.18], // Dmaj7
            [164.81, 207.65, 246.94, 329.63], // E
            [138.59, 164.81, 207.65, 277.18]  // C#m7
        ],
        lead: [369.99, 415.30, 440.00, 493.88, 554.37, 659.25, 739.99]
    },
    d_dorian: {
        bass: [73.42, 82.41, 87.31, 98.00, 110.00, 123.47, 130.81],
        chord: [
            [293.66, 349.23, 440.00, 523.25], // Dm7
            [246.94, 293.66, 392.00, 493.88], // G/B
            [261.63, 329.63, 392.00, 493.88], // Cmaj7
            [220.00, 261.63, 329.63, 440.00]  // Am7
        ],
        lead: [587.33, 659.25, 698.46, 783.99, 880.00, 987.77, 1046.50]
    }
};

const BASS_DEGREES = [0, 0, 2, 3, 0, 0, 4, 3, 0, 2, 3, 0, 6, 0, 2, 3];
const ARP_DEGREES  = [0, 2, 4, 5, 4, 2, 6, 4, 0, 3, 4, 2, 5, 4, 2, 1];

const PRESETS = {
    lofi: {
        bpm: 88, swing: 22, scale: 'a_minor', cycleLen: 4,
        kick:    [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
        snare:   [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        clap:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
        hat:     [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
        openhat: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
        rim:     [0,0,0,0, 0,0,1,0, 0,0,0,0, 0,1,0,0],
        conga:   [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,0,0],
        bass:    [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,1],
        pad:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        arp:     [0,0,1,0, 0,1,0,0, 0,0,1,0, 0,1,0,1],
        bars: {
            kick:    [1,1,1,1],
            snare:   [1,1,1,1],
            clap:    [0,1,0,1],
            hat:     [1,1,1,0],
            openhat: [0,1,0,1],
            rim:     [1,0,1,1],
            conga:   [0,1,1,1],
            bass:    [1,1,1,1],
            pad:     [1,0,1,0],
            arp:     [0,0,1,1]
        }
    },
    afro: {
        bpm: 108, swing: 12, scale: 'd_dorian', cycleLen: 4,
        kick:    [1,0,0,0, 1,0,0,0, 1,0,0,1, 0,0,1,0],
        snare:   [0,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,0],
        clap:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hat:     [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,1,0],
        openhat: [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,1],
        rim:     [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
        conga:   [0,1,0,0, 0,1,0,1, 0,1,0,0, 0,1,0,1],
        bass:    [1,0,0,1, 0,0,0,0, 1,0,0,0, 0,0,1,0],
        pad:     [1,0,0,0, 0,0,1,0, 0,0,0,0, 1,0,0,0],
        arp:     [0,0,1,0, 1,0,0,1, 0,0,1,0, 0,1,0,0],
        bars: {
            kick:    [1,1,1,1],
            snare:   [0,1,1,1],
            clap:    [0,0,1,1],
            hat:     [1,1,1,1],
            openhat: [0,1,0,1],
            rim:     [1,1,1,1],
            conga:   [1,1,1,0],
            bass:    [1,1,1,1],
            pad:     [1,0,1,1],
            arp:     [0,1,0,1]
        }
    },
    synth: {
        bpm: 118, swing: 4, scale: 'c_minor', cycleLen: 4,
        kick:    [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
        snare:   [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        clap:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hat:     [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
        openhat: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
        rim:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1],
        conga:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        bass:    [1,1,0,1, 1,1,0,1, 1,1,0,1, 1,1,0,1],
        pad:     [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        arp:     [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
        bars: {
            kick:    [1,1,1,1],
            snare:   [0,1,1,1],
            clap:    [0,1,1,1],
            hat:     [1,1,1,1],
            openhat: [0,0,1,1],
            rim:     [0,0,0,1],
            conga:   [0,0,0,0],
            bass:    [1,1,1,1],
            pad:     [1,1,1,1],
            arp:     [0,1,1,0]
        }
    },
    trap: {
        bpm: 136, swing: 8, scale: 'f_sharp_minor', cycleLen: 4,
        kick:    [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
        snare:   [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        clap:    [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        hat:     [1,0,1,1, 1,1,1,0, 1,0,1,1, 1,1,1,1],
        openhat: [0,0,0,0, 1,0,0,0, 0,0,0,0, 0,0,1,0],
        rim:     [0,0,0,1, 0,0,0,0, 0,0,0,0, 0,1,0,0],
        conga:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        bass:    [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
        pad:     [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        arp:     [0,0,1,0, 0,0,1,0, 0,1,0,0, 0,0,1,0],
        bars: {
            kick:    [1,1,1,1],
            snare:   [1,1,1,1],
            clap:    [0,1,1,1],
            hat:     [1,1,1,1],
            openhat: [0,1,0,1],
            rim:     [0,0,1,1],
            conga:   [0,0,0,0],
            bass:    [1,1,0,1],
            pad:     [1,1,1,1],
            arp:     [0,1,1,0]
        }
    },
    minimal: {
        bpm: 122, swing: 6, scale: 'a_minor', cycleLen: 2,
        kick:    [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
        snare:   [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        clap:    [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        hat:     [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,1],
        openhat: [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,0,0,0],
        rim:     [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,1,0,0],
        conga:   [0,0,0,0, 0,1,0,0, 0,0,0,0, 0,0,1,0],
        bass:    [0,0,1,0, 0,0,0,0, 1,0,0,0, 0,1,0,0],
        pad:     [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        arp:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
        bars: {
            kick:    [1,1],
            snare:   [1,1],
            clap:    [0,0],
            hat:     [1,1],
            openhat: [0,1],
            rim:     [1,0],
            conga:   [0,1],
            bass:    [1,1],
            pad:     [1,0],
            arp:     [0,0]
        }
    },
    rush: {
        bpm: 112, swing: 0, scale: 'a_minor', cycleLen: 4,
        // Per-bar BPM escalation (bar 1 -> bar 4 chaos) + 32nd-note arp bursts on bar 4
        barBpms: [112, 136, 160, 188],
        burstBar: 3,
        pianoArp: true,
        // Iconic repeated E5 (659.25 Hz) spiraling through an A harmonic-minor run
        arpNotes: [
            659.25, 659.25, 659.25, 659.25, 659.25, 659.25, 659.25, 659.25,
            698.46, 659.25, 622.25, 659.25, 523.25, 493.88, 440.00, 415.30
        ],
        kick:    [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,1,0],
        snare:   [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,1],
        clap:    [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
        hat:     [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
        openhat: [0,0,0,1, 0,0,0,1, 0,0,0,1, 0,0,0,1],
        rim:     [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0],
        conga:   [0,1,0,1, 0,1,0,1, 0,1,0,1, 1,1,1,1],
        bass:    [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,1,1,1],
        pad:     [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
        arp:     [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
        bars: {
            kick:    [1,1,1,1],
            snare:   [0,1,1,1],
            clap:    [0,0,1,1],
            hat:     [0,1,1,1],
            openhat: [0,0,1,1],
            rim:     [1,1,1,1],
            conga:   [0,0,1,1],
            bass:    [0,1,1,1],
            pad:     [0,0,1,1],
            arp:     [1,1,1,1]
        }
    }
};

let pattern = {};
let barGates = {};
let trackVols = {};
let manualMuted = {};
let soloTrack = null;
let activePresetKey = 'lofi';
let activeArpNotes = null;
let activeBarBpms = null;
let activeBurstBar = -1;
let usePianoArp = false;
let bpm = 88;
let swing = 22;
let scaleKey = 'a_minor';
let cycleLen = 4;
let currentBar = 0;
let currentStep = 0;
let playing = false;
let stepTimer = null;
let audioCtx = null;
let noiseBufShort = null;
let noiseBufMed = null;
let tapTimes = [];

// ============================================
// Web Audio Engine (Shared by Live & Offline Export)
// ============================================
function ensureAudio() {
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
            audioCtx = new AC();
            noiseBufShort = makeNoiseBuffer(audioCtx, 0.25);
            noiseBufMed = makeNoiseBuffer(audioCtx, 0.45);
        }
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

function triggerTrackOnContext(ctx, dest, when, key, step, barIdx, nShort, nMed) {
    const vol = trackVols[key] ?? 0.7;
    if (vol <= 0.005) return;

    const scale = SCALES[scaleKey] || SCALES.a_minor;

    if (key === 'kick') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(148, when);
        osc.frequency.exponentialRampToValueAtTime(36, when + 0.14);
        gain.gain.setValueAtTime(0.9 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.25);
        osc.connect(gain).connect(dest);
        osc.start(when);
        osc.stop(when + 0.26);
    } else if (key === 'snare') {
        const noise = ctx.createBufferSource();
        noise.buffer = nShort || makeNoiseBuffer(ctx, 0.18);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 950;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.45 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.17);
        noise.connect(filter).connect(gain).connect(dest);
        noise.start(when);
        noise.stop(when + 0.18);

        const body = ctx.createOscillator();
        const bGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(190, when);
        body.frequency.exponentialRampToValueAtTime(110, when + 0.07);
        bGain.gain.setValueAtTime(0.28 * vol, when);
        bGain.gain.exponentialRampToValueAtTime(0.001, when + 0.08);
        body.connect(bGain).connect(dest);
        body.start(when);
        body.stop(when + 0.09);
    } else if (key === 'clap') {
        [0, 0.014, 0.028].forEach((offset, i) => {
            const noise = ctx.createBufferSource();
            noise.buffer = nShort || makeNoiseBuffer(ctx, 0.2);
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 1400;
            filter.Q.value = 1.2;
            const gain = ctx.createGain();
            const dur = i === 2 ? 0.18 : 0.04;
            gain.gain.setValueAtTime((i === 2 ? 0.36 : 0.26) * vol, when + offset);
            gain.gain.exponentialRampToValueAtTime(0.001, when + offset + dur);
            noise.connect(filter).connect(gain).connect(dest);
            noise.start(when + offset);
            noise.stop(when + offset + dur + 0.01);
        });
    } else if (key === 'hat') {
        const noise = ctx.createBufferSource();
        noise.buffer = nShort || makeNoiseBuffer(ctx, 0.08);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 5600;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.28 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
        noise.connect(filter).connect(gain).connect(dest);
        noise.start(when);
        noise.stop(when + 0.06);
    } else if (key === 'openhat') {
        const noise = ctx.createBufferSource();
        noise.buffer = nMed || makeNoiseBuffer(ctx, 0.4);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 4800;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.24 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.32);
        noise.connect(filter).connect(gain).connect(dest);
        noise.start(when);
        noise.stop(when + 0.34);
    } else if (key === 'rim') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(790, when);
        osc.frequency.exponentialRampToValueAtTime(420, when + 0.04);
        gain.gain.setValueAtTime(0.38 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);
        osc.connect(gain).connect(dest);
        osc.start(when);
        osc.stop(when + 0.055);
    } else if (key === 'conga') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const baseFreq = (step % 4 === 3) ? 260 : 205;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * 1.35, when);
        osc.frequency.exponentialRampToValueAtTime(baseFreq, when + 0.06);
        gain.gain.setValueAtTime(0.45 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.17);
        osc.connect(gain).connect(dest);
        osc.start(when);
        osc.stop(when + 0.18);
    } else if (key === 'bass') {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const deg = BASS_DEGREES[step % BASS_DEGREES.length];
        osc.frequency.setValueAtTime(scale.bass[deg % scale.bass.length], when);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(360, when);
        filter.frequency.exponentialRampToValueAtTime(160, when + 0.2);
        gain.gain.setValueAtTime(0.34 * vol, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.23);
        osc.connect(filter).connect(gain).connect(dest);
        osc.start(when);
        osc.stop(when + 0.25);
    } else if (key === 'pad') {
        const chord = scale.chord[barIdx % scale.chord.length];
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, when);
        filter.frequency.exponentialRampToValueAtTime(480, when + 0.55);
        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.001, when);
        masterGain.gain.linearRampToValueAtTime(0.16 * vol, when + 0.04);
        masterGain.gain.exponentialRampToValueAtTime(0.001, when + 0.62);
        filter.connect(masterGain).connect(dest);

        chord.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, when);
            osc.detune.value = (i - 1.5) * 6;
            osc.connect(filter);
            osc.start(when);
            osc.stop(when + 0.65);
        });
    } else if (key === 'arp') {
        const freq = Array.isArray(activeArpNotes) && activeArpNotes.length
            ? activeArpNotes[step % activeArpNotes.length]
            : scale.lead[ARP_DEGREES[(step + barIdx) % ARP_DEGREES.length] % scale.lead.length];

        const playPluck = (startAt, gainScale = 1) => {
            const osc = ctx.createOscillator();
            const filter = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            osc.type = usePianoArp ? 'sawtooth' : 'triangle';
            osc.frequency.setValueAtTime(freq, startAt);
            filter.type = 'lowpass';
            filter.frequency.value = usePianoArp ? 2900 : 2400;
            gain.gain.setValueAtTime((usePianoArp ? 0.22 : 0.24) * vol * gainScale, startAt);
            gain.gain.exponentialRampToValueAtTime(0.001, startAt + (usePianoArp ? 0.11 : 0.17));
            osc.connect(filter).connect(gain).connect(dest);
            osc.start(startAt);
            osc.stop(startAt + 0.19);

            if (usePianoArp) {
                const over = ctx.createOscillator();
                const oGain = ctx.createGain();
                over.type = 'triangle';
                over.frequency.setValueAtTime(freq * 2, startAt);
                oGain.gain.setValueAtTime(0.08 * vol * gainScale, startAt);
                oGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.06);
                over.connect(oGain).connect(dest);
                over.start(startAt);
                over.stop(startAt + 0.07);
            }
        };

        playPluck(when, 1);

        // Classic Rush-style 32nd-note double burst on the climactic bar
        if (barIdx === activeBurstBar) {
            const stepBpm = getEffectiveBpm(barIdx);
            const halfStepSec = (60 / stepBpm / 4) * 0.5;
            playPluck(when + halfStepSec, 0.72);
        }
    }
}

function getEffectiveBpm(barIdx) {
    if (Array.isArray(activeBarBpms) && activeBarBpms.length) {
        return activeBarBpms[barIdx % activeBarBpms.length];
    }
    return bpm;
}

function triggerTrack(key, step, barIdx = currentBar) {
    const ctx = ensureAudio();
    if (!ctx) return;
    triggerTrackOnContext(ctx, ctx.destination, ctx.currentTime, key, step, barIdx, noiseBufShort, noiseBufMed);
}

// ============================================
// Offline 16-bit PCM WAV Export (Full Loop Cycle)
// ============================================
function encodeWavBuffer(audioBuffer) {
    const numChannels = audioBuffer.numberOfChannels;
    const sampleRate = audioBuffer.sampleRate;
    const numFrames = audioBuffer.length;
    const bytesPerSample = 2;
    const blockAlign = numChannels * bytesPerSample;
    const dataSize = numFrames * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
        for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    const channels = [];
    for (let ch = 0; ch < numChannels; ch++) channels.push(audioBuffer.getChannelData(ch));

    let offset = 44;
    for (let i = 0; i < numFrames; i++) {
        for (let ch = 0; ch < numChannels; ch++) {
            const sample = Math.max(-1, Math.min(1, channels[ch][i]));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
            offset += 2;
        }
    }

    return buffer;
}

async function exportBeatToWav() {
    const btn = document.getElementById('exportWavBtn');
    const span = btn?.querySelector('span');
    const OfflineAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineAC) {
        if (span) span.textContent = 'Unsupported';
        return;
    }

    if (btn) btn.disabled = true;
    if (span) span.textContent = 'Rendering...';

    try {
        const sampleRate = 44100;
        const totalSteps = cycleLen * STEPS;

        const stepTimes = [];
        let cursor = 0;
        for (let i = 0; i < totalSteps; i++) {
            stepTimes.push(cursor);
            const barIdx = Math.floor(i / STEPS);
            const stepInBar = i % STEPS;
            const sixteenthSec = 60 / getEffectiveBpm(barIdx) / 4;
            const swingOffset = (stepInBar % 2 === 0 ? 1 : -1) * (swing / 100) * (sixteenthSec * 0.5);
            cursor += Math.max(0.032, sixteenthSec + swingOffset);
        }

        const tailSec = 0.75;
        const totalFrames = Math.ceil((cursor + tailSec) * sampleRate);
        const offline = new OfflineAC(2, totalFrames, sampleRate);

        const compressor = offline.createDynamicsCompressor();
        compressor.threshold.value = -8;
        compressor.ratio.value = 6;
        compressor.connect(offline.destination);

        const nShort = makeNoiseBuffer(offline, 0.25);
        const nMed = makeNoiseBuffer(offline, 0.45);

        for (let i = 0; i < totalSteps; i++) {
            const barIdx = Math.floor(i / STEPS);
            const stepInBar = i % STEPS;
            const when = stepTimes[i];
            TRACKS.forEach(t => {
                if (pattern[t.key]?.[stepInBar] && isTrackAudibleOnBar(t.key, barIdx)) {
                    triggerTrackOnContext(offline, compressor, when, t.key, stepInBar, barIdx, nShort, nMed);
                }
            });
        }

        const rendered = await offline.startRendering();
        const wavBytes = encodeWavBuffer(rendered);
        const blob = new Blob([wavBytes], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `beat-${bpm}bpm-${cycleLen}bars-${scaleKey}.wav`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);

        if (span) span.textContent = 'Saved!';
        setTimeout(() => { if (span) span.textContent = 'Export WAV'; }, 1600);
    } catch (err) {
        console.error('WAV export failed:', err);
        if (span) span.textContent = 'Export failed';
        setTimeout(() => { if (span) span.textContent = 'Export WAV'; }, 2000);
    } finally {
        if (btn) btn.disabled = false;
    }
}

// ============================================
// Audibility Helper (Manual Mute / Solo + Loop-Cycle Auto-Mute)
// ============================================
function isTrackAudibleOnBar(trackKey, barIdx) {
    if (soloTrack && soloTrack !== trackKey) return false;
    if (manualMuted[trackKey]) return false;
    const gates = barGates[trackKey];
    if (!gates) return true;
    return Boolean(gates[barIdx % cycleLen]);
}

function initDefaultState() {
    TRACKS.forEach(t => {
        if (!pattern[t.key]) pattern[t.key] = new Array(STEPS).fill(0);
        if (!barGates[t.key]) barGates[t.key] = new Array(8).fill(1);
        if (trackVols[t.key] === undefined) trackVols[t.key] = t.vol;
        if (manualMuted[t.key] === undefined) manualMuted[t.key] = false;
    });
}

function loadPreset(name) {
    const p = PRESETS[name] || PRESETS.lofi;
    activePresetKey = PRESETS[name] ? name : 'lofi';
    activeArpNotes = Array.isArray(p.arpNotes) ? p.arpNotes.slice() : null;
    activeBarBpms = Array.isArray(p.barBpms) ? p.barBpms.slice() : null;
    activeBurstBar = typeof p.burstBar === 'number' ? p.burstBar : -1;
    usePianoArp = Boolean(p.pianoArp);
    bpm = p.bpm;
    swing = p.swing;
    scaleKey = p.scale || 'a_minor';
    cycleLen = p.cycleLen || 4;
    soloTrack = null;

    TRACKS.forEach(t => {
        pattern[t.key] = (p[t.key] || new Array(STEPS).fill(0)).slice();
        trackVols[t.key] = t.vol;
        manualMuted[t.key] = false;
        const srcBars = p.bars?.[t.key] || [];
        const gates = new Array(8).fill(1);
        for (let b = 0; b < 8; b++) {
            gates[b] = srcBars.length ? srcBars[b % srcBars.length] : 1;
        }
        barGates[t.key] = gates;
    });

    const bpmRange = document.getElementById('bpmRange');
    const bpmVal = document.getElementById('bpmVal');
    const swingRange = document.getElementById('swingRange');
    const swingVal = document.getElementById('swingVal');
    const scaleSelect = document.getElementById('scaleSelect');
    const cycleSelect = document.getElementById('cycleLenSelect');

    if (bpmRange) bpmRange.value = String(bpm);
    if (bpmVal) bpmVal.textContent = String(bpm);
    if (swingRange) swingRange.value = String(swing);
    if (swingVal) swingVal.textContent = `${swing}%`;
    if (scaleSelect) scaleSelect.value = scaleKey;
    if (cycleSelect) cycleSelect.value = String(cycleLen);

    currentBar = 0;
    renderBarPills();
    renderGrid();
}

function randomizePattern() {
    TRACKS.forEach(t => {
        const row = new Array(STEPS).fill(0);
        for (let s = 0; s < STEPS; s++) {
            if (t.key === 'kick') row[s] = (s % 4 === 0 && Math.random() < 0.75) || (Math.random() < 0.14) ? 1 : 0;
            else if (t.key === 'snare') row[s] = (s === 4 || s === 12) ? 1 : (Math.random() < 0.08 ? 1 : 0);
            else if (t.key === 'clap') row[s] = (s === 4 || s === 12) && Math.random() < 0.65 ? 1 : 0;
            else if (t.key === 'hat') row[s] = Math.random() < (s % 2 === 0 ? 0.68 : 0.3) ? 1 : 0;
            else if (t.key === 'openhat') row[s] = (s % 4 === 2 && Math.random() < 0.35) ? 1 : 0;
            else if (t.key === 'pad') row[s] = (s === 0 || (s === 8 && Math.random() < 0.5)) ? 1 : 0;
            else row[s] = Math.random() < 0.22 ? 1 : 0;
        }
        pattern[t.key] = row;

        const gates = new Array(8).fill(1);
        if (['clap', 'openhat', 'arp', 'pad', 'conga'].includes(t.key)) {
            for (let b = 0; b < 8; b++) gates[b] = Math.random() < 0.6 ? 1 : 0;
            if (!gates.slice(0, cycleLen).includes(1)) gates[0] = 1;
        }
        barGates[t.key] = gates;
    });
    renderGrid();
}

// ============================================
// Rendering
// ============================================
function getBarsColWidth() {
    if (cycleLen === 1) return '28px';
    if (cycleLen === 2) return '46px';
    if (cycleLen === 4) return '86px';
    return '168px';
}

function renderBarPills() {
    const wrap = document.getElementById('barPills');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (let b = 0; b < cycleLen; b++) {
        const pill = document.createElement('span');
        pill.className = 'bar-pill' + (b === currentBar && playing ? ' current' : '');
        pill.dataset.bar = String(b);
        pill.textContent = String(b + 1);
        wrap.appendChild(pill);
    }
}

function updateActiveBarUI() {
    document.querySelectorAll('#barPills .bar-pill').forEach(p => {
        p.classList.toggle('current', Number(p.dataset.bar) === currentBar && playing);
    });
    document.querySelectorAll('.bar-gate').forEach(g => {
        g.classList.toggle('is-current-bar', Number(g.dataset.bar) === currentBar && playing);
    });
    TRACKS.forEach(t => {
        const row = document.querySelector(`.seq-row[data-track="${t.key}"]`);
        if (!row) return;
        const isManual = manualMuted[t.key] || (soloTrack && soloTrack !== t.key);
        const isAuto = !isManual && playing && !barGates[t.key]?.[currentBar % cycleLen];
        row.classList.toggle('manual-muted', Boolean(isManual));
        row.classList.toggle('auto-muted', Boolean(isAuto));
    });
}

function renderGrid() {
    const host = document.getElementById('seqGrid');
    if (!host) return;
    host.innerHTML = '';
    host.style.setProperty('--bars-col-w', getBarsColWidth());

    const head = document.createElement('div');
    head.className = 'seq-header-row';
    const lblHead = document.createElement('div');
    lblHead.className = 'seq-header-label';
    lblHead.textContent = 'voice · M · S · vol';
    head.appendChild(lblHead);

    const barsHead = document.createElement('div');
    barsHead.className = 'seq-header-bars';
    barsHead.textContent = cycleLen === 1 ? 'bar' : `bars 1 to ${cycleLen}`;
    head.appendChild(barsHead);

    for (let s = 0; s < STEPS; s++) {
        const cell = document.createElement('div');
        cell.className = 'seq-header-step';
        cell.textContent = s % 4 === 0 ? String(s / 4 + 1) : '·';
        head.appendChild(cell);
    }
    host.appendChild(head);

    let lastGroup = null;
    TRACKS.forEach(track => {
        if (track.group !== lastGroup) {
            lastGroup = track.group;
            const div = document.createElement('div');
            div.className = 'seq-group-divider';
            div.textContent = track.group === 'perc' ? '>_ percussion' : '>_ synth & melodic';
            host.appendChild(div);
        }

        const row = document.createElement('div');
        row.className = 'seq-row';
        row.dataset.track = track.key;
        row.style.setProperty('--track-color', track.color);

        const ctrls = document.createElement('div');
        ctrls.className = 'track-controls';

        const lbl = document.createElement('span');
        lbl.className = 'track-label';
        lbl.title = `Click to audition ${track.label}`;
        const dot = document.createElement('span');
        dot.className = 'track-dot';
        dot.style.background = track.color;
        lbl.appendChild(dot);
        lbl.appendChild(document.createTextNode(track.label));
        lbl.addEventListener('click', () => triggerTrack(track.key, 0, currentBar));

        const muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'ms-btn' + (manualMuted[track.key] ? ' muted' : '');
        muteBtn.textContent = 'M';
        muteBtn.title = `Mute ${track.label}`;
        muteBtn.addEventListener('click', () => {
            manualMuted[track.key] = !manualMuted[track.key];
            muteBtn.classList.toggle('muted', manualMuted[track.key]);
            updateActiveBarUI();
        });

        const soloBtn = document.createElement('button');
        soloBtn.type = 'button';
        soloBtn.className = 'ms-btn' + (soloTrack === track.key ? ' solo' : '');
        soloBtn.textContent = 'S';
        soloBtn.title = `Solo ${track.label}`;
        soloBtn.addEventListener('click', () => {
            soloTrack = soloTrack === track.key ? null : track.key;
            renderGrid();
        });

        const vol = document.createElement('input');
        vol.type = 'range';
        vol.className = 'vol-slider';
        vol.min = '0';
        vol.max = '1';
        vol.step = '0.05';
        vol.value = String(trackVols[track.key] ?? track.vol);
        vol.title = `${track.label} volume`;
        vol.addEventListener('input', (e) => {
            trackVols[track.key] = Number(e.target.value);
        });

        ctrls.appendChild(lbl);
        ctrls.appendChild(muteBtn);
        ctrls.appendChild(soloBtn);
        ctrls.appendChild(vol);
        row.appendChild(ctrls);

        const gatesWrap = document.createElement('div');
        gatesWrap.className = 'bar-gates';
        for (let b = 0; b < cycleLen; b++) {
            const gBtn = document.createElement('button');
            gBtn.type = 'button';
            gBtn.className = 'bar-gate' + (barGates[track.key][b] ? ' active' : '');
            gBtn.style.setProperty('--gate-color', track.color);
            gBtn.dataset.bar = String(b);
            gBtn.textContent = String(b + 1);
            gBtn.title = `${track.label} on loop ${b + 1} (click to toggle play/mute)`;
            gBtn.addEventListener('click', () => {
                barGates[track.key][b] = barGates[track.key][b] ? 0 : 1;
                gBtn.classList.toggle('active', Boolean(barGates[track.key][b]));
                updateActiveBarUI();
            });
            gatesWrap.appendChild(gBtn);
        }
        row.appendChild(gatesWrap);

        for (let s = 0; s < STEPS; s++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'step-cell';
            if (Math.floor(s / 4) % 2 === 1) btn.classList.add('beat-group');
            if (pattern[track.key]?.[s]) btn.classList.add('on');
            btn.dataset.track = track.key;
            btn.dataset.step = String(s);
            btn.setAttribute('aria-label', `${track.label} step ${s + 1}`);
            btn.addEventListener('click', () => {
                pattern[track.key][s] = pattern[track.key][s] ? 0 : 1;
                btn.classList.toggle('on', Boolean(pattern[track.key][s]));
                if (pattern[track.key][s]) triggerTrack(track.key, s, currentBar);
            });
            row.appendChild(btn);
        }

        host.appendChild(row);
    });

    updateActiveBarUI();
}

function highlightStep(step) {
    document.querySelectorAll('.step-cell.playing').forEach(el => el.classList.remove('playing'));
    if (step < 0) return;
    document.querySelectorAll(`.step-cell[data-step="${step}"]`).forEach(el => el.classList.add('playing'));
}

function scheduleNext() {
    if (!playing) return;
    const step = currentStep;
    const bar = currentBar;

    highlightStep(step);
    updateActiveBarUI();

    TRACKS.forEach(t => {
        if (pattern[t.key]?.[step] && isTrackAudibleOnBar(t.key, bar)) {
            triggerTrack(t.key, step, bar);
        }
    });

    const effectiveBpm = getEffectiveBpm(bar);
    if (activeBarBpms && step === 0) {
        const bpmRange = document.getElementById('bpmRange');
        const bpmVal = document.getElementById('bpmVal');
        if (bpmRange) bpmRange.value = String(effectiveBpm);
        if (bpmVal) bpmVal.textContent = String(effectiveBpm);
    }

    const sixteenthMs = (60 / effectiveBpm / 4) * 1000;
    const swingOffset = (step % 2 === 0 ? 1 : -1) * (swing / 100) * (sixteenthMs * 0.5);
    const delay = Math.max(32, sixteenthMs + swingOffset);

    currentStep = (currentStep + 1) % STEPS;
    if (currentStep === 0) {
        currentBar = (currentBar + 1) % cycleLen;
    }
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
        currentBar = 0;
        renderBarPills();
        scheduleNext();
    } else {
        if (stepTimer) clearTimeout(stepTimer);
        highlightStep(-1);
        updateActiveBarUI();
    }
}

function init() {
    initDefaultState();
    loadPreset('lofi');

    document.getElementById('playBtn')?.addEventListener('click', togglePlay);
    document.getElementById('randBtn')?.addEventListener('click', randomizePattern);
    document.getElementById('exportWavBtn')?.addEventListener('click', exportBeatToWav);
    document.getElementById('clearBtn')?.addEventListener('click', () => {
        TRACKS.forEach(t => {
            pattern[t.key].fill(0);
            barGates[t.key].fill(1);
        });
        soloTrack = null;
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

    document.querySelectorAll('#presetButtons [data-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#presetButtons [data-preset]').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadPreset(btn.dataset.preset);
        });
    });

    document.getElementById('bpmRange')?.addEventListener('input', (e) => {
        bpm = Number(e.target.value);
        activeBarBpms = null; // manual drag overrides preset escalation
        document.getElementById('bpmVal').textContent = String(bpm);
    });

    document.getElementById('swingRange')?.addEventListener('input', (e) => {
        swing = Number(e.target.value);
        document.getElementById('swingVal').textContent = `${swing}%`;
    });

    document.getElementById('scaleSelect')?.addEventListener('change', (e) => {
        scaleKey = e.target.value;
    });

    document.getElementById('cycleLenSelect')?.addEventListener('change', (e) => {
        cycleLen = Number(e.target.value);
        currentBar = currentBar % cycleLen;
        renderBarPills();
        renderGrid();
    });

    document.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && !['INPUT', 'BUTTON', 'SELECT'].includes(document.activeElement?.tagName)) {
            e.preventDefault();
            togglePlay();
        }
    });
}

if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', init);
}
