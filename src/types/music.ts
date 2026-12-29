export type ScaleId =
  | 'minor'
  | 'phrygian'
  | 'harmonicMinor'
  | 'dorian'
  | 'pentatonicMinor'
  | 'lydian';

export type VisualMode = 'cards' | 'moire' | 'film' | 'tunnel';

export type PaletteId = 'synchromy' | 'acidPrint' | 'noir' | 'kinoCobalt';

export type AppView = 'canvas' | 'sequencer' | 'synth' | 'export';

export type TrackKey = 'bass' | 'lead' | 'arp' | 'pad' | 'drums';

export type DrumSubTrack = 'kick' | 'snare' | 'clap' | 'hat';

export interface Palette {
  id: PaletteId;
  name: string;
  bg: string;
  ink: string;
  stripe: [string, string, string, string, string];
  bass: string;
  lead: string;
  arp: string;
  pad: string;
  drums: string;
}

export interface AcidStep {
  active: boolean;
  /** Scale degree offset (0..14) relative to root */
  degree: number;
  octave: number;
  accent: boolean;
  slide: boolean;
}

export interface MelodicStep {
  active: boolean;
  degree: number;
  octave: number;
  velocity: number; // 0.3 .. 1.0
}

export interface PadStep {
  active: boolean;
  /** Chord root scale degree */
  degree: number;
  length: number; // steps (typically 4 or 8)
}

export interface DrumPattern {
  kick: boolean[];
  snare: boolean[];
  clap: boolean[];
  hat: boolean[];
  hatAccent: boolean[];
}

export interface BassParams {
  waveform: 'sawtooth' | 'square';
  cutoff: number; // 120 .. 6500 Hz
  resonance: number; // 1 .. 24
  envMod: number; // 0 .. 1
  decay: number; // 0.08 .. 0.7 s
  drive: number; // 0 .. 1
  level: number; // 0 .. 1
}

export interface LeadParams {
  waveform: 'sawtooth' | 'triangle' | 'square';
  cutoff: number; // 250 .. 8000 Hz
  resonance: number; // 0.5 .. 14
  detune: number; // 0 .. 35 cents
  decay: number; // 0.08 .. 0.9 s
  delaySend: number; // 0 .. 1
  level: number; // 0 .. 1
}

export interface ArpParams {
  cutoff: number; // 400 .. 9000 Hz
  decay: number; // 0.04 .. 0.45 s
  octaves: number; // 1 .. 3
  mode: 'up' | 'down' | 'pingpong' | 'random';
  delaySend: number; // 0 .. 1
  level: number; // 0 .. 1
}

export interface PadParams {
  cutoff: number; // 250 .. 4500 Hz
  attack: number; // 0.08 .. 1.5 s
  release: number; // 0.2 .. 2.2 s
  sidechain: number; // 0 .. 1
  reverbSend: number; // 0 .. 1
  level: number; // 0 .. 1
}

export interface DrumParams {
  kickPitch: number; // 42 .. 75 Hz
  kickDecay: number; // 0.14 .. 0.65 s
  hatDecay: number; // 0.025 .. 0.25 s
  snareTone: number; // 140 .. 320 Hz
  drive: number; // 0 .. 1
  level: number; // 0 .. 1
}

export interface MasterParams {
  volume: number; // 0 .. 1
  swing: number; // 0 .. 0.45
  delayTime: number; // 0.12 .. 0.65 s (or synced fraction later)
  delayFeedback: number; // 0 .. 0.78
  delayMix: number; // 0 .. 0.8
  reverbMix: number; // 0 .. 0.8
}

export interface SynthPatch {
  id: string;
  name: string;
  bpm: number;
  root: number; // MIDI pitch class 0..11 (C=0)
  scale: ScaleId;
  palette: PaletteId;
  visualMode: VisualMode;
  autoEvolve: boolean;
  drift: number; // 0 .. 1 mutation intensity
  evolveBars: number; // 2 | 4 | 8
  density: number; // 0.2 .. 1.0 visual stripe density multiplier
  muted: Record<TrackKey, boolean>;
  locked: Record<TrackKey, boolean>;
  bassSteps: AcidStep[];
  leadSteps: MelodicStep[];
  arpSteps: MelodicStep[];
  padSteps: PadStep[];
  drums: DrumPattern;
  bass: BassParams;
  lead: LeadParams;
  arp: ArpParams;
  pad: PadParams;
  drumParams: DrumParams;
  master: MasterParams;
}

export interface VoiceActivity {
  bass: number;
  bassCutoff: number;
  bassAccent: number;
  bassSlide: number;
  bassPitchNorm: number;
  lead: number;
  leadPitchNorm: number;
  arp: number;
  arpPitchNorm: number;
  pad: number;
  padChordNorm: number;
  kick: number;
  snare: number;
  clap: number;
  hat: number;
}

export interface AudioMetrics {
  rms: number;
  sub: number;
  bass: number;
  lowMid: number;
  mid: number;
  highMid: number;
  air: number;
  transient: number;
  step: number;
  bar: number;
  stepProgress: number; // 0..1 inside current 16th note
  playing: boolean;
  voices: VoiceActivity;
  waveform: Float32Array;
  spectrum: Float32Array;
}

export interface OpticalImpulse {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  bornAt: number; // performance.now()
  color: string;
  strength: number;
}

export const NOTE_NAMES = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const;

export const SCALE_DEFINITIONS: Record<ScaleId, { label: string; intervals: number[] }> = {
  minor: { label: 'Natural Minor', intervals: [0, 2, 3, 5, 7, 8, 10] },
  phrygian: { label: 'Phrygian', intervals: [0, 1, 3, 5, 7, 8, 10] },
  harmonicMinor: { label: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11] },
  dorian: { label: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
  pentatonicMinor: { label: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10] },
  lydian: { label: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11] },
};

export const PALETTES: Record<PaletteId, Palette> = {
  synchromy: {
    id: 'synchromy',
    name: "Synchromy '71",
    bg: '#0b0b0d',
    ink: '#f2ede2',
    stripe: ['#e6392e', '#f4c430', '#1f5fa8', '#1d9a6c', '#f2ede2'],
    bass: '#e6392e',
    lead: '#f4c430',
    arp: '#1d9a6c',
    pad: '#1f5fa8',
    drums: '#f2ede2',
  },
  acidPrint: {
    id: 'acidPrint',
    name: 'Acid Print',
    bg: '#09090b',
    ink: '#f4f1ea',
    stripe: ['#c8ff2e', '#ff5d22', '#2b329b', '#12b5a6', '#f4f1ea'],
    bass: '#c8ff2e',
    lead: '#ff5d22',
    arp: '#12b5a6',
    pad: '#2b329b',
    drums: '#f4f1ea',
  },
  noir: {
    id: 'noir',
    name: 'Celluloid Noir',
    bg: '#0c0b0a',
    ink: '#eae6dc',
    stripe: ['#e09f3e', '#9e2a2b', '#4a6b82', '#eae6dc', '#6b655c'],
    bass: '#9e2a2b',
    lead: '#e09f3e',
    arp: '#eae6dc',
    pad: '#4a6b82',
    drums: '#f0e9db',
  },
  kinoCobalt: {
    id: 'kinoCobalt',
    name: 'Kino Cobalt',
    bg: '#080b10',
    ink: '#faf6ee',
    stripe: ['#2c9ce0', '#f05a4f', '#e9b949', '#2a7f62', '#faf6ee'],
    bass: '#f05a4f',
    lead: '#e9b949',
    arp: '#2c9ce0',
    pad: '#2a7f62',
    drums: '#faf6ee',
  },
};

export const VISUAL_MODE_LABELS: Record<VisualMode, string> = {
  cards: 'Cards',
  moire: 'Moiré',
  film: 'Film Strip',
  tunnel: 'Tunnel',
};
