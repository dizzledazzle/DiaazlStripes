import { NOTE_NAMES, SCALE_DEFINITIONS, type ScaleId } from '../types/music.ts';

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Resolve a scale degree + octave offset into a MIDI note number.
 * baseOctave: e.g., 2 for acid bass (C2 = 36), 4 for lead/arp.
 */
export function degreeToMidi(
  root: number,
  scale: ScaleId,
  degree: number,
  octaveOffset: number,
  baseOctave: number
): number {
  const intervals = SCALE_DEFINITIONS[scale].intervals;
  const len = intervals.length;
  const wrappedDegree = ((degree % len) + len) % len;
  const extraOctaves = Math.floor(degree / len);
  return (baseOctave + octaveOffset + extraOctaves) * 12 + root + intervals[wrappedDegree];
}

export function midiToNoteName(midi: number): string {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

/**
 * Build a lush diatonic triad or 7th chord from a scale degree.
 */
export function getChordMidi(
  root: number,
  scale: ScaleId,
  degree: number,
  baseOctave = 3,
  includeSeventh = true
): number[] {
  const voices = [
    degreeToMidi(root, scale, degree, 0, baseOctave),
    degreeToMidi(root, scale, degree + 2, 0, baseOctave),
    degreeToMidi(root, scale, degree + 4, 0, baseOctave),
  ];
  if (includeSeventh) {
    voices.push(degreeToMidi(root, scale, degree + 6, 0, baseOctave));
  }
  return voices;
}

/**
 * Bjorklund-inspired even Euclidean rhythm distribution across `steps` slots.
 */
export function euclidean(pulses: number, steps: number, rotation = 0): boolean[] {
  const pattern = new Array<boolean>(steps).fill(false);
  if (pulses <= 0) return pattern;
  if (pulses >= steps) return pattern.fill(true);

  let bucket = 0;
  for (let i = 0; i < steps; i++) {
    bucket += pulses;
    if (bucket >= steps) {
      bucket -= steps;
      const idx = (i + rotation + steps) % steps;
      pattern[idx] = true;
    }
  }
  return pattern;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function formatHz(hz: number): string {
  if (hz >= 1000) {
    return `${(hz / 1000).toFixed(2)} kHz`;
  }
  return `${Math.round(hz)} Hz`;
}
