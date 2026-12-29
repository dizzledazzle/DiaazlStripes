import type { SynthPatch } from '../types/music.ts';
import { degreeToMidi, getChordMidi } from './theory.ts';

const PPQ = 480; // pulses per quarter note
const SIXTEENTH = PPQ / 4;

interface MidiEvent {
  tick: number;
  bytes: number[];
}

function writeVarLen(value: number): number[] {
  let buffer = value & 0x7f;
  const bytes: number[] = [];
  let v = value >> 7;
  while (v > 0) {
    buffer <<= 8;
    buffer |= (v & 0x7f) | 0x80;
    v >>= 7;
  }
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) {
      buffer >>= 8;
    } else {
      break;
    }
  }
  return bytes;
}

function writeUint32(val: number): number[] {
  return [(val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff];
}

function writeUint16(val: number): number[] {
  return [(val >>> 8) & 0xff, val & 0xff];
}

function encodeTrack(name: string, events: MidiEvent[]): Uint8Array {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.bytes[0] - b.bytes[0]);
  const bytes: number[] = [];

  // Track name meta event
  bytes.push(0x00, 0xff, 0x03, name.length);
  for (let i = 0; i < name.length; i++) {
    bytes.push(name.charCodeAt(i) & 0x7f);
  }

  let lastTick = 0;
  for (const ev of sorted) {
    const delta = Math.max(0, Math.round(ev.tick - lastTick));
    lastTick = Math.round(ev.tick);
    bytes.push(...writeVarLen(delta), ...ev.bytes);
  }

  // End of track
  bytes.push(0x00, 0xff, 0x2f, 0x00);

  return new Uint8Array([
    0x4d, 0x54, 0x72, 0x6b, // "MTrk"
    ...writeUint32(bytes.length),
    ...bytes,
  ]);
}

function addNote(
  events: MidiEvent[],
  channel: number,
  note: number,
  velocity: number,
  startTick: number,
  durationTick: number
): void {
  const n = Math.min(127, Math.max(0, Math.round(note)));
  const v = Math.min(127, Math.max(1, Math.round(velocity)));
  events.push({ tick: startTick, bytes: [0x90 | (channel & 0x0f), n, v] });
  events.push({ tick: startTick + durationTick, bytes: [0x80 | (channel & 0x0f), n, 0] });
}

/**
 * Generate a Type-1 Standard MIDI File containing Bass, Lead, Arp, Pad, and Drums.
 */
export function exportPatchToMidi(patch: SynthPatch, bars = 4): Blob {
  const usPerQuarter = Math.round(60_000_000 / Math.max(40, Math.min(240, patch.bpm)));
  const tempoTrack: MidiEvent[] = [
    {
      tick: 0,
      bytes: [
        0xff,
        0x51,
        0x03,
        (usPerQuarter >>> 16) & 0xff,
        (usPerQuarter >>> 8) & 0xff,
        usPerQuarter & 0xff,
      ],
    },
  ];

  const bassEvents: MidiEvent[] = [];
  const leadEvents: MidiEvent[] = [];
  const arpEvents: MidiEvent[] = [];
  const padEvents: MidiEvent[] = [];
  const drumEvents: MidiEvent[] = [];

  for (let bar = 0; bar < bars; bar++) {
    const barStart = bar * 16 * SIXTEENTH;
    for (let s = 0; s < 16; s++) {
      const swingOffset = s % 2 === 1 ? Math.round(patch.master.swing * SIXTEENTH * 0.5) : 0;
      const tick = barStart + s * SIXTEENTH + swingOffset;

      const b = patch.bassSteps[s];
      if (b.active && !patch.muted.bass) {
        const midi = degreeToMidi(patch.root, patch.scale, b.degree, b.octave, 2);
        addNote(bassEvents, 0, midi, b.accent ? 120 : 88, tick, b.slide ? SIXTEENTH * 1.15 : SIXTEENTH * 0.65);
      }

      const l = patch.leadSteps[s];
      if (l.active && !patch.muted.lead) {
        const midi = degreeToMidi(patch.root, patch.scale, l.degree, l.octave, 4);
        addNote(leadEvents, 1, midi, Math.round(l.velocity * 110), tick, SIXTEENTH * 0.85);
      }

      const a = patch.arpSteps[s];
      if (a.active && !patch.muted.arp) {
        const midi = degreeToMidi(patch.root, patch.scale, a.degree, a.octave, 4);
        addNote(arpEvents, 2, midi, Math.round(a.velocity * 96), tick, SIXTEENTH * 0.45);
      }

      const p = patch.padSteps[s];
      if (p.active && !patch.muted.pad) {
        const chord = getChordMidi(patch.root, patch.scale, p.degree, 3, true);
        chord.forEach((n) => addNote(padEvents, 3, n, 76, tick, p.length * SIXTEENTH * 0.96));
      }

      if (!patch.muted.drums) {
        if (patch.drums.kick[s]) addNote(drumEvents, 9, 36, 118, tick, SIXTEENTH * 0.5);
        if (patch.drums.snare[s]) addNote(drumEvents, 9, 38, 102, tick, SIXTEENTH * 0.4);
        if (patch.drums.clap[s]) addNote(drumEvents, 9, 39, 98, tick, SIXTEENTH * 0.35);
        if (patch.drums.hat[s]) {
          addNote(drumEvents, 9, patch.drums.hatAccent[s] ? 46 : 42, patch.drums.hatAccent[s] ? 105 : 72, tick, SIXTEENTH * 0.25);
        }
      }
    }
  }

  const tracks = [
    encodeTrack('Tempo', tempoTrack),
    encodeTrack('Acid Bass', bassEvents),
    encodeTrack('Lead', leadEvents),
    encodeTrack('Arpeggiator', arpEvents),
    encodeTrack('Pad', padEvents),
    encodeTrack('Drums', drumEvents),
  ];

  const header = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, // "MThd"
    ...writeUint32(6),
    ...writeUint16(1), // Format 1
    ...writeUint16(tracks.length),
    ...writeUint16(PPQ),
  ]);

  const totalLen = header.length + tracks.reduce((sum, t) => sum + t.length, 0);
  const out = new Uint8Array(totalLen);
  out.set(header, 0);
  let offset = header.length;
  for (const t of tracks) {
    out.set(t, offset);
    offset += t.length;
  }

  return new Blob([out], { type: 'audio/midi' });
}
