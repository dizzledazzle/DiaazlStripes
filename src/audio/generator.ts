import type {
  AcidStep,
  DrumPattern,
  MelodicStep,
  PadStep,
  ScaleId,
  SynthPatch,
  TrackKey,
} from '../types/music.ts';
import { SCALE_DEFINITIONS } from '../types/music.ts';
import { euclidean } from './theory.ts';

const STEPS = 16;

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function generateBassPattern(scale: ScaleId, energy = 0.72): AcidStep[] {
  const scaleLen = SCALE_DEFINITIONS[scale].intervals.length;
  const weightedDegrees = [0, 0, 0, 0, 4, 4, 2, 3, 6, 1, 5];
  const steps: AcidStep[] = [];

  for (let i = 0; i < STEPS; i++) {
    const isDownbeat = i % 4 === 0;
    const isOffbeat = i % 2 === 1;
    const baseProb = isDownbeat ? 0.85 : isOffbeat ? energy * 0.72 : energy * 0.58;
    const active = Math.random() < baseProb;
    const rawDeg = isDownbeat && Math.random() < 0.65 ? 0 : pick(weightedDegrees);
    const degree = rawDeg % scaleLen;
    const octave = Math.random() < 0.24 ? 1 : Math.random() < 0.08 ? 2 : 0;
    const accent = active && (isDownbeat ? Math.random() < 0.35 : Math.random() < 0.32);
    const slide = active && Math.random() < (isOffbeat ? 0.34 : 0.14);
    steps.push({ active, degree, octave, accent, slide });
  }

  // Ensure groove anchor on step 0
  steps[0].active = true;
  steps[0].degree = 0;
  steps[0].octave = 0;
  return steps;
}

export function generateLeadPattern(scale: ScaleId, energy = 0.5): MelodicStep[] {
  const scaleLen = SCALE_DEFINITIONS[scale].intervals.length;
  const motif = [0, 2, 4, 5, 6, 3].map((d) => d % scaleLen);
  const steps: MelodicStep[] = [];

  for (let i = 0; i < STEPS; i++) {
    const sparse = i % 4 === 2 || i === 7 || i === 11 || i === 14 || i === 15;
    const active = Math.random() < (sparse ? energy * 0.75 : energy * 0.24);
    const degree = pick(motif);
    const octave = Math.random() < 0.45 ? 1 : 0;
    steps.push({
      active,
      degree,
      octave,
      velocity: randRange(0.55, 0.98),
    });
  }
  return steps;
}

export function generateArpPattern(scale: ScaleId, energy = 0.82): MelodicStep[] {
  const scaleLen = SCALE_DEFINITIONS[scale].intervals.length;
  const steps: MelodicStep[] = [];
  const chordPool = [0, 2, 4, 6].map((d) => d % scaleLen);
  const rhythm = euclidean(Math.round(8 + energy * 5), STEPS, Math.floor(Math.random() * 4));

  for (let i = 0; i < STEPS; i++) {
    const active = rhythm[i] || Math.random() < 0.12;
    const degree = chordPool[(i + Math.floor(i / 4)) % chordPool.length];
    const octave = (i % 3 === 2 ? 1 : 0) + (Math.random() < 0.18 ? 1 : 0);
    steps.push({
      active,
      degree,
      octave: Math.min(2, octave),
      velocity: i % 4 === 0 ? 0.92 : randRange(0.45, 0.85),
    });
  }
  return steps;
}

export function generatePadPattern(scale: ScaleId): PadStep[] {
  const scaleLen = SCALE_DEFINITIONS[scale].intervals.length;
  const progressions = [
    [0, 5, 3, 4],
    [0, 6, 5, 4],
    [0, 3, 5, 2],
    [0, 0, 5, 3],
  ];
  const prog = pick(progressions);
  const steps: PadStep[] = Array.from({ length: STEPS }, () => ({
    active: false,
    degree: 0,
    length: 4,
  }));

  const chordIdx = Math.random() < 0.5 ? 0 : 1;
  steps[0] = { active: true, degree: prog[0] % scaleLen, length: 8 };
  steps[8] = {
    active: true,
    degree: prog[(chordIdx + 1) % prog.length] % scaleLen,
    length: 8,
  };
  return steps;
}

export function generateDrumPattern(energy = 0.75): DrumPattern {
  const fourFloor = [
    true, false, false, false,
    true, false, false, false,
    true, false, false, false,
    true, false, false, false,
  ];

  // Classic acid 4x4 kick with occasional syncopated pickup
  if (Math.random() < energy * 0.45) {
    fourFloor[14] = Math.random() < 0.5;
  }
  if (Math.random() < energy * 0.25) {
    fourFloor[11] = true;
  }

  const snare = [
    false, false, false, false,
    true, false, false, false,
    false, false, false, false,
    true, false, false, false,
  ];
  if (Math.random() < 0.35) {
    snare[15] = true;
  }

  const clap = [
    false, false, false, false,
    true, false, false, false,
    false, false, false, false,
    true, false, false, Math.random() < 0.22,
  ];

  const hat = euclidean(Math.round(9 + energy * 6), STEPS, Math.random() < 0.5 ? 2 : 0);
  // Guarantee classic offbeat open hats
  hat[2] = true;
  hat[6] = true;
  hat[10] = true;
  hat[14] = true;

  const hatAccent = hat.map((_, i) => i % 4 === 2 || (Math.random() < 0.2 && i % 2 === 1));

  return { kick: fourFloor, snare, clap, hat, hatAccent };
}

export function regenerateTrack(patch: SynthPatch, track: TrackKey): SynthPatch {
  switch (track) {
    case 'bass':
      return { ...patch, bassSteps: generateBassPattern(patch.scale, 0.74) };
    case 'lead':
      return { ...patch, leadSteps: generateLeadPattern(patch.scale, 0.52) };
    case 'arp':
      return { ...patch, arpSteps: generateArpPattern(patch.scale, 0.78) };
    case 'pad':
      return { ...patch, padSteps: generatePadPattern(patch.scale) };
    case 'drums':
      return { ...patch, drums: generateDrumPattern(0.75) };
  }
}

export function regenerateAllUnlocked(patch: SynthPatch): SynthPatch {
  let next = { ...patch };
  (['bass', 'lead', 'arp', 'pad', 'drums'] as TrackKey[]).forEach((t) => {
    if (!patch.locked[t]) {
      next = regenerateTrack(next, t);
    }
  });
  return next;
}

/**
 * Gentle evolutionary mutation used by Auto-Evolve mode.
 * Preserves groove identity while organically shifting notes, accents, slides, and hits.
 */
export function evolvePatch(patch: SynthPatch): SynthPatch {
  const drift = patch.drift;
  if (drift <= 0.01) return patch;

  const scaleLen = SCALE_DEFINITIONS[patch.scale].intervals.length;
  const next: SynthPatch = {
    ...patch,
    bassSteps: patch.bassSteps.map((s) => ({ ...s })),
    leadSteps: patch.leadSteps.map((s) => ({ ...s })),
    arpSteps: patch.arpSteps.map((s) => ({ ...s })),
    padSteps: patch.padSteps.map((s) => ({ ...s })),
    drums: {
      kick: [...patch.drums.kick],
      snare: [...patch.drums.snare],
      clap: [...patch.drums.clap],
      hat: [...patch.drums.hat],
      hatAccent: [...patch.drums.hatAccent],
    },
    bass: { ...patch.bass },
    lead: { ...patch.lead },
  };

  if (!patch.locked.bass) {
    const mutations = Math.max(1, Math.round(drift * 4));
    for (let m = 0; m < mutations; m++) {
      const i = Math.floor(Math.random() * STEPS);
      if (i === 0 && Math.random() < 0.75) continue;
      const step = next.bassSteps[i];
      const roll = Math.random();
      if (roll < 0.28) {
        step.active = !step.active;
      } else if (roll < 0.62) {
        step.degree = (step.degree + (Math.random() < 0.5 ? 1 : scaleLen - 1)) % scaleLen;
      } else if (roll < 0.8) {
        step.accent = !step.accent;
      } else {
        step.slide = !step.slide;
      }
    }
    // Subtle filter breath on evolve
    const cutoffDrift = (Math.random() - 0.5) * 480 * drift;
    next.bass.cutoff = Math.round(Math.min(4800, Math.max(220, next.bass.cutoff + cutoffDrift)));
  }

  if (!patch.locked.lead) {
    const mutations = Math.max(1, Math.round(drift * 3));
    for (let m = 0; m < mutations; m++) {
      const i = Math.floor(Math.random() * STEPS);
      const step = next.leadSteps[i];
      if (Math.random() < 0.45) {
        step.active = !step.active;
      } else {
        step.degree = Math.floor(Math.random() * scaleLen);
        step.octave = Math.random() < 0.4 ? 1 : 0;
      }
    }
  }

  if (!patch.locked.arp) {
    if (Math.random() < 0.45 + drift * 0.4) {
      const i = Math.floor(Math.random() * STEPS);
      next.arpSteps[i].degree = Math.floor(Math.random() * scaleLen);
      if (Math.random() < 0.4) {
        next.arpSteps[i].active = !next.arpSteps[i].active;
      }
    }
  }

  if (!patch.locked.pad && Math.random() < 0.3 + drift * 0.45) {
    const slot = Math.random() < 0.5 ? 0 : 8;
    const chords = [0, 3, 4, 5, 6];
    next.padSteps[slot].degree = pick(chords) % scaleLen;
  }

  if (!patch.locked.drums) {
    if (Math.random() < drift * 0.7) {
      const hatIdx = [1, 3, 5, 7, 9, 11, 13, 15][Math.floor(Math.random() * 8)];
      next.drums.hat[hatIdx] = !next.drums.hat[hatIdx];
    }
    if (Math.random() < drift * 0.45) {
      const kIdx = pick([10, 11, 14, 15]);
      next.drums.kick[kIdx] = !next.drums.kick[kIdx];
    }
    if (Math.random() < drift * 0.35) {
      next.drums.clap[15] = !next.drums.clap[15];
    }
  }

  return next;
}

export const FACTORY_PRESETS: SynthPatch[] = [
  {
    id: 'preset-synchromy-71',
    name: "Synchromy '71",
    bpm: 126,
    root: 9, // A
    scale: 'minor',
    palette: 'synchromy',
    visualMode: 'cards',
    autoEvolve: true,
    drift: 0.38,
    evolveBars: 4,
    density: 0.65,
    muted: { bass: false, lead: false, arp: false, pad: false, drums: false },
    locked: { bass: false, lead: false, arp: false, pad: false, drums: false },
    bassSteps: [
      { active: true, degree: 0, octave: 0, accent: true, slide: false },
      { active: true, degree: 0, octave: 1, accent: false, slide: true },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 2, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 0, accent: true, slide: true },
      { active: false, degree: 4, octave: 0, accent: false, slide: false },
      { active: true, degree: 6, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 1, accent: true, slide: false },
      { active: true, degree: 0, octave: 0, accent: false, slide: false },
      { active: false, degree: 3, octave: 0, accent: false, slide: false },
      { active: true, degree: 4, octave: 0, accent: true, slide: true },
      { active: true, degree: 2, octave: 1, accent: false, slide: false },
      { active: true, degree: 0, octave: 0, accent: true, slide: false },
      { active: false, degree: 5, octave: 0, accent: false, slide: false },
      { active: true, degree: 6, octave: 0, accent: false, slide: true },
      { active: true, degree: 4, octave: 0, accent: true, slide: false },
    ],
    leadSteps: [
      { active: false, degree: 0, octave: 1, velocity: 0.8 },
      { active: false, degree: 2, octave: 1, velocity: 0.7 },
      { active: true, degree: 4, octave: 1, velocity: 0.85 },
      { active: false, degree: 2, octave: 1, velocity: 0.6 },
      { active: false, degree: 0, octave: 1, velocity: 0.7 },
      { active: true, degree: 2, octave: 1, velocity: 0.72 },
      { active: false, degree: 3, octave: 1, velocity: 0.8 },
      { active: true, degree: 5, octave: 0, velocity: 0.9 },
      { active: false, degree: 4, octave: 1, velocity: 0.75 },
      { active: false, degree: 2, octave: 1, velocity: 0.7 },
      { active: true, degree: 0, octave: 1, velocity: 0.82 },
      { active: false, degree: 6, octave: 0, velocity: 0.7 },
      { active: false, degree: 4, octave: 0, velocity: 0.8 },
      { active: true, degree: 2, octave: 1, velocity: 0.78 },
      { active: true, degree: 3, octave: 1, velocity: 0.88 },
      { active: false, degree: 0, octave: 1, velocity: 0.75 },
    ],
    arpSteps: [
      { active: true, degree: 0, octave: 0, velocity: 0.85 },
      { active: true, degree: 2, octave: 0, velocity: 0.65 },
      { active: false, degree: 4, octave: 0, velocity: 0.7 },
      { active: true, degree: 6, octave: 0, velocity: 0.75 },
      { active: true, degree: 0, octave: 1, velocity: 0.8 },
      { active: false, degree: 4, octave: 0, velocity: 0.6 },
      { active: true, degree: 2, octave: 1, velocity: 0.78 },
      { active: true, degree: 4, octave: 0, velocity: 0.68 },
      { active: true, degree: 0, octave: 0, velocity: 0.88 },
      { active: true, degree: 2, octave: 1, velocity: 0.7 },
      { active: false, degree: 4, octave: 1, velocity: 0.7 },
      { active: true, degree: 6, octave: 0, velocity: 0.82 },
      { active: true, degree: 4, octave: 1, velocity: 0.75 },
      { active: false, degree: 2, octave: 0, velocity: 0.6 },
      { active: true, degree: 0, octave: 1, velocity: 0.84 },
      { active: true, degree: 6, octave: 1, velocity: 0.66 },
    ],
    padSteps: [
      { active: true, degree: 0, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 0, length: 4 })),
      { active: true, degree: 5, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 5, length: 4 })),
    ],
    drums: {
      kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
      snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      hat: [true, false, true, true, true, false, true, false, true, true, true, false, true, false, true, true],
      hatAccent: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
    },
    bass: {
      waveform: 'sawtooth',
      cutoff: 780,
      resonance: 12.5,
      envMod: 0.78,
      decay: 0.24,
      drive: 0.36,
      level: 0.86,
    },
    lead: {
      waveform: 'triangle',
      cutoff: 2400,
      resonance: 4.5,
      detune: 12,
      decay: 0.28,
      delaySend: 0.52,
      level: 0.52,
    },
    arp: {
      cutoff: 3200,
      decay: 0.14,
      octaves: 2,
      mode: 'up',
      delaySend: 0.48,
      level: 0.44,
    },
    pad: {
      cutoff: 1150,
      attack: 0.35,
      release: 0.9,
      sidechain: 0.65,
      reverbSend: 0.78,
      level: 0.42,
    },
    drumParams: {
      kickPitch: 52,
      kickDecay: 0.36,
      hatDecay: 0.09,
      snareTone: 190,
      drive: 0.24,
      level: 0.88,
    },
    master: {
      volume: 0.78,
      swing: 0.08,
      delayTime: 0.357, // dotted 8th at 126 BPM
      delayFeedback: 0.44,
      delayMix: 0.32,
      reverbMix: 0.34,
    },
  },
  {
    id: 'preset-acid-warehouse',
    name: 'Acid Warehouse',
    bpm: 134,
    root: 2, // D
    scale: 'phrygian',
    palette: 'acidPrint',
    visualMode: 'tunnel',
    autoEvolve: true,
    drift: 0.52,
    evolveBars: 4,
    density: 0.8,
    muted: { bass: false, lead: false, arp: false, pad: false, drums: false },
    locked: { bass: false, lead: false, arp: false, pad: false, drums: false },
    bassSteps: [
      { active: true, degree: 0, octave: 0, accent: true, slide: false },
      { active: true, degree: 1, octave: 0, accent: false, slide: true },
      { active: true, degree: 0, octave: 1, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 0, accent: true, slide: true },
      { active: true, degree: 4, octave: 0, accent: false, slide: true },
      { active: true, degree: 1, octave: 1, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 0, accent: true, slide: false },
      { active: true, degree: 3, octave: 0, accent: false, slide: true },
      { active: true, degree: 0, octave: 1, accent: false, slide: false },
      { active: true, degree: 1, octave: 0, accent: true, slide: true },
      { active: true, degree: 0, octave: 0, accent: true, slide: false },
      { active: true, degree: 6, octave: 0, accent: false, slide: true },
      { active: true, degree: 4, octave: 1, accent: true, slide: false },
      { active: true, degree: 1, octave: 1, accent: false, slide: true },
    ],
    leadSteps: [
      { active: true, degree: 1, octave: 1, velocity: 0.72 },
      { active: false, degree: 0, octave: 1, velocity: 0.6 },
      { active: false, degree: 4, octave: 1, velocity: 0.8 },
      { active: true, degree: 0, octave: 1, velocity: 0.85 },
      { active: false, degree: 1, octave: 1, velocity: 0.7 },
      { active: false, degree: 3, octave: 1, velocity: 0.7 },
      { active: true, degree: 4, octave: 1, velocity: 0.88 },
      { active: false, degree: 1, octave: 1, velocity: 0.7 },
      { active: false, degree: 0, octave: 1, velocity: 0.8 },
      { active: true, degree: 6, octave: 0, velocity: 0.74 },
      { active: false, degree: 1, octave: 1, velocity: 0.6 },
      { active: true, degree: 3, octave: 1, velocity: 0.9 },
      { active: false, degree: 4, octave: 1, velocity: 0.75 },
      { active: false, degree: 0, octave: 1, velocity: 0.7 },
      { active: true, degree: 1, octave: 1, velocity: 0.86 },
      { active: false, degree: 0, octave: 1, velocity: 0.6 },
    ],
    arpSteps: generateArpPattern('phrygian', 0.85),
    padSteps: [
      { active: true, degree: 0, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 0, length: 4 })),
      { active: true, degree: 1, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 1, length: 4 })),
    ],
    drums: {
      kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, true, false],
      snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, true],
      hat: [true, true, true, true, true, false, true, true, true, true, true, true, true, false, true, true],
      hatAccent: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
    },
    bass: {
      waveform: 'square',
      cutoff: 620,
      resonance: 16.5,
      envMod: 0.9,
      decay: 0.21,
      drive: 0.62,
      level: 0.9,
    },
    lead: {
      waveform: 'sawtooth',
      cutoff: 1900,
      resonance: 8,
      detune: 18,
      decay: 0.22,
      delaySend: 0.56,
      level: 0.48,
    },
    arp: {
      cutoff: 3800,
      decay: 0.1,
      octaves: 2,
      mode: 'pingpong',
      delaySend: 0.42,
      level: 0.36,
    },
    pad: {
      cutoff: 820,
      attack: 0.45,
      release: 1.0,
      sidechain: 0.85,
      reverbSend: 0.72,
      level: 0.35,
    },
    drumParams: {
      kickPitch: 49,
      kickDecay: 0.42,
      hatDecay: 0.08,
      snareTone: 175,
      drive: 0.42,
      level: 0.92,
    },
    master: {
      volume: 0.78,
      swing: 0.04,
      delayTime: 0.336,
      delayFeedback: 0.48,
      delayMix: 0.34,
      reverbMix: 0.28,
    },
  },
  {
    id: 'preset-moire-glass',
    name: 'Moiré Glass',
    bpm: 114,
    root: 5, // F
    scale: 'lydian',
    palette: 'kinoCobalt',
    visualMode: 'moire',
    autoEvolve: true,
    drift: 0.28,
    evolveBars: 8,
    density: 0.55,
    muted: { bass: false, lead: false, arp: false, pad: false, drums: false },
    locked: { bass: false, lead: false, arp: false, pad: false, drums: false },
    bassSteps: [
      { active: true, degree: 0, octave: 0, accent: false, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 4, octave: 0, accent: false, slide: true },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 2, octave: 0, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 1, accent: false, slide: true },
      { active: true, degree: 6, octave: 0, accent: false, slide: false },
      { active: true, degree: 3, octave: 0, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 4, octave: 0, accent: false, slide: true },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 5, octave: 0, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 4, octave: 0, accent: false, slide: true },
      { active: false, degree: 2, octave: 0, accent: false, slide: false },
    ],
    leadSteps: generateLeadPattern('lydian', 0.5),
    arpSteps: generateArpPattern('lydian', 0.88),
    padSteps: [
      { active: true, degree: 0, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 0, length: 4 })),
      { active: true, degree: 3, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 3, length: 4 })),
    ],
    drums: {
      kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
      snare: [false, false, false, false, false, false, false, false, false, false, false, false, true, false, false, false],
      clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
      hat: [true, false, true, false, true, false, true, true, true, false, true, false, true, false, true, false],
      hatAccent: [false, false, true, false, false, false, true, false, false, false, true, false, false, false, true, false],
    },
    bass: {
      waveform: 'sawtooth',
      cutoff: 520,
      resonance: 7.5,
      envMod: 0.55,
      decay: 0.34,
      drive: 0.14,
      level: 0.78,
    },
    lead: {
      waveform: 'triangle',
      cutoff: 3200,
      resonance: 3.2,
      detune: 16,
      decay: 0.42,
      delaySend: 0.68,
      level: 0.58,
    },
    arp: {
      cutoff: 4400,
      decay: 0.19,
      octaves: 3,
      mode: 'pingpong',
      delaySend: 0.65,
      level: 0.58,
    },
    pad: {
      cutoff: 1600,
      attack: 0.6,
      release: 1.4,
      sidechain: 0.48,
      reverbSend: 0.88,
      level: 0.56,
    },
    drumParams: {
      kickPitch: 56,
      kickDecay: 0.32,
      hatDecay: 0.06,
      snareTone: 220,
      drive: 0.1,
      level: 0.74,
    },
    master: {
      volume: 0.78,
      swing: 0.14,
      delayTime: 0.395,
      delayFeedback: 0.56,
      delayMix: 0.44,
      reverbMix: 0.48,
    },
  },
  {
    id: 'preset-celluloid-noir',
    name: 'Celluloid Noir',
    bpm: 118,
    root: 0, // C
    scale: 'harmonicMinor',
    palette: 'noir',
    visualMode: 'film',
    autoEvolve: true,
    drift: 0.34,
    evolveBars: 4,
    density: 0.72,
    muted: { bass: false, lead: false, arp: false, pad: false, drums: false },
    locked: { bass: false, lead: false, arp: false, pad: false, drums: false },
    bassSteps: [
      { active: true, degree: 0, octave: 0, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 6, octave: 0, accent: false, slide: true },
      { active: true, degree: 0, octave: 1, accent: true, slide: false },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 2, octave: 0, accent: false, slide: false },
      { active: true, degree: 4, octave: 0, accent: true, slide: true },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 5, octave: 0, accent: true, slide: true },
      { active: false, degree: 4, octave: 0, accent: false, slide: false },
      { active: true, degree: 6, octave: 0, accent: false, slide: false },
      { active: true, degree: 0, octave: 1, accent: true, slide: true },
      { active: false, degree: 0, octave: 0, accent: false, slide: false },
      { active: true, degree: 4, octave: 0, accent: false, slide: false },
      { active: true, degree: 6, octave: 0, accent: true, slide: false },
    ],
    leadSteps: generateLeadPattern('harmonicMinor', 0.48),
    arpSteps: generateArpPattern('harmonicMinor', 0.68),
    padSteps: [
      { active: true, degree: 0, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 0, length: 4 })),
      { active: true, degree: 4, length: 8 },
      ...Array.from({ length: 7 }, () => ({ active: false, degree: 4, length: 4 })),
    ],
    drums: generateDrumPattern(0.65),
    bass: {
      waveform: 'sawtooth',
      cutoff: 680,
      resonance: 10.5,
      envMod: 0.72,
      decay: 0.28,
      drive: 0.44,
      level: 0.84,
    },
    lead: {
      waveform: 'sawtooth',
      cutoff: 1650,
      resonance: 5.5,
      detune: 14,
      decay: 0.34,
      delaySend: 0.6,
      level: 0.46,
    },
    arp: {
      cutoff: 2800,
      decay: 0.14,
      octaves: 2,
      mode: 'down',
      delaySend: 0.52,
      level: 0.4,
    },
    pad: {
      cutoff: 920,
      attack: 0.5,
      release: 1.2,
      sidechain: 0.55,
      reverbSend: 0.82,
      level: 0.5,
    },
    drumParams: {
      kickPitch: 46,
      kickDecay: 0.4,
      hatDecay: 0.11,
      snareTone: 165,
      drive: 0.32,
      level: 0.82,
    },
    master: {
      volume: 0.78,
      swing: 0.18,
      delayTime: 0.38,
      delayFeedback: 0.5,
      delayMix: 0.36,
      reverbMix: 0.42,
    },
  },
];

export function clonePatch(patch: SynthPatch): SynthPatch {
  return JSON.parse(JSON.stringify(patch)) as SynthPatch;
}
