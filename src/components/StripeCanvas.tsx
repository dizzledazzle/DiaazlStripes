import { useEffect, useRef } from 'react';
import type { ChromaAudioEngine } from '../audio/engine.ts';
import { clamp, formatHz } from '../audio/theory.ts';
import {
  PALETTES,
  type AudioMetrics,
  type OpticalImpulse,
  type Palette,
  type SynthPatch,
} from '../types/music.ts';

interface StripeCanvasProps {
  engine: ChromaAudioEngine;
  patch: SynthPatch;
  compact?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  onXYChange?: (info: { active: boolean; cutoffHz: number; res: number; x: number; y: number }) => void;
  onDensityWheel?: (delta: number) => void;
}

interface FilmRow {
  kick: number;
  bass: number;
  bassPitch: number;
  bassAccent: number;
  lead: number;
  leadPitch: number;
  arp: number;
  arpPitch: number;
  pad: number;
  hat: number;
  rms: number;
  step: number;
  bar: number;
  inverted: boolean;
}

function mixHex(a: string, b: string, t: number): string {
  const c = clamp(t, 0, 1);
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - c) + ((pb >> 16) & 255) * c);
  const g = Math.round(((pa >> 8) & 255) * (1 - c) + ((pb >> 8) & 255) * c);
  const bl = Math.round((pa & 255) * (1 - c) + (pb & 255) * c);
  return `rgb(${r},${g},${bl})`;
}

export function StripeCanvas({
  engine,
  patch,
  compact = false,
  onCanvasReady,
  onXYChange,
  onDensityWheel,
}: StripeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const patchRef = useRef<SynthPatch>(patch);
  patchRef.current = patch;

  const interactionRef = useRef({
    hoverX: 0.5,
    hoverY: 0.5,
    smoothX: 0.5,
    smoothY: 0.5,
    inside: false,
    dragging: false,
    downTime: 0,
    downX: 0,
    downY: 0,
    inverted: false,
  });

  const impulsesRef = useRef<OpticalImpulse[]>([]);
  const filmHistoryRef = useRef<FilmRow[]>([]);
  const scrollPhaseRef = useRef(0);
  const lastSampledStepRef = useRef(-1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (onCanvasReady) onCanvasReady(canvas);
    return () => {
      if (onCanvasReady) onCanvasReady(null);
    };
  }, [onCanvasReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const drawSynchromyCards = (
      w: number,
      h: number,
      t: number,
      m: AudioMetrics,
      p: SynthPatch,
      pal: Palette,
      ix: number,
      iy: number,
      inverted: boolean
    ) => {
      const v = m.voices;
      const density = p.density;
      const bg = inverted ? pal.ink : pal.bg;
      const ink = inverted ? pal.bg : pal.ink;

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 5 literal McLaren optical soundtrack cards side by side
      const colWeights = [
        0.18 + v.pad * 0.03, // Pad
        0.24 + v.bass * 0.05 + v.bassAccent * 0.03, // Bass
        0.16 + v.kick * 0.05 + v.snare * 0.025, // Drums
        0.22 + v.lead * 0.04, // Lead
        0.2 + v.arp * 0.03, // Arp
      ];
      const weightSum = colWeights.reduce((a, b) => a + b, 0);

      let cursorX = 0;
      const colRects: { x: number; w: number; name: string; color: string; energy: number }[] = [];
      const meta = [
        { name: 'Pad', color: pal.pad, energy: v.pad },
        { name: 'Bass', color: pal.bass, energy: v.bass },
        { name: 'Drums', color: pal.drums, energy: Math.max(v.kick, v.snare * 0.85, v.hat * 0.5) },
        { name: 'Lead', color: pal.lead, energy: v.lead },
        { name: 'Arp', color: pal.arp, energy: v.arp },
      ];

      const gap = Math.max(2, Math.round(w * 0.0028));

      for (let c = 0; c < 5; c++) {
        const cw = c === 4 ? w - cursorX : (colWeights[c] / weightSum) * w;
        const rx = cursorX + (c === 0 ? 0 : gap * 0.5);
        const rw = cw - (c === 0 || c === 4 ? gap * 0.5 : gap);
        colRects.push({ x: rx, w: rw, ...meta[c] });
        cursorX += cw;
      }

      // 0: PAD — flat layered atmospheric optical bars breathing with sidechain & chord
      {
        const col = colRects[0];
        ctx.save();
        ctx.beginPath();
        ctx.rect(col.x, 0, col.w, h);
        ctx.clip();

        const barCount = Math.max(6, Math.round(14 * density + 4));
        const bh = h / barCount;
        const shift = (t * 28 + v.padChordNorm * h * 0.35) % (bh * 2);
        const sidechainExpand = 1 - v.kick * 0.24;

        ctx.fillStyle = pal.pad;
        ctx.fillRect(col.x, 0, col.w, h);

        for (let i = -2; i < barCount + 2; i++) {
          const y = i * bh + shift;
          const duty = clamp(0.28 + v.pad * 0.34 * sidechainExpand + Math.sin(t * 1.1 + i * 0.5) * 0.14, 0.12, 0.86);
          ctx.fillStyle = i % 2 === 0 ? bg : mixHex(pal.pad, pal.ink, 0.16 + v.pad * 0.22);
          ctx.fillRect(col.x, y, col.w, bh * duty);
        }

        // Subtle chord index vertical tick band
        const chordY = (1 - v.padChordNorm) * (h * 0.7) + h * 0.15;
        ctx.fillStyle = pal.stripe[1];
        ctx.fillRect(col.x, chordY - 3, col.w, 6 + v.pad * 14);
        ctx.restore();
      }

      // 1: BASS — iconic bold acid striations pinching, bending & skewing with 303 cutoff + slide!
      {
        const col = colRects[1];
        ctx.save();
        ctx.beginPath();
        ctx.rect(col.x, 0, col.w, h);
        ctx.clip();

        const accentFlash = v.bassAccent > 0.52;
        ctx.fillStyle = accentFlash ? pal.bass : bg;
        ctx.fillRect(col.x, 0, col.w, h);

        const stripes = Math.max(10, Math.round((16 + v.bassCutoff * 36) * (0.55 + density * 0.65)));
        const sh = h / stripes;
        const speed = m.playing ? (p.bpm / 120) * (1.2 + v.bassCutoff * 1.6) : 0.35;
        const scroll = (t * sh * speed * 1.8) % (sh * 2);
        const skew = (v.bassSlide * 0.42 + (iy - 0.5) * 0.28) * col.w;

        for (let i = -2; i < stripes + 2; i++) {
          const y = i * sh + scroll;
          const wave = Math.sin(i * 0.42 + t * 3.4 + v.bassPitchNorm * 6) * 0.5 + 0.5;
          const thick = sh * clamp(0.24 + v.bass * 0.48 * wave + v.bassAccent * 0.14, 0.14, 0.88);
          ctx.fillStyle = accentFlash
            ? i % 3 === 0
              ? bg
              : pal.ink
            : i % 4 === 0
              ? pal.ink
              : pal.bass;

          ctx.beginPath();
          ctx.moveTo(col.x - 20, y);
          ctx.lineTo(col.x + col.w + 20, y + skew * (wave - 0.5) * 0.65);
          ctx.lineTo(col.x + col.w + 20, y + thick + skew * (wave - 0.5) * 0.65);
          ctx.lineTo(col.x - 20, y + thick);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // 2: DRUMS — crisp high-contrast McLaren shutter cards snapping on Kick / Snare / Clap / Hat
      {
        const col = colRects[2];
        ctx.save();
        ctx.beginPath();
        ctx.rect(col.x, 0, col.w, h);
        ctx.clip();

        const kickInvert = v.kick > 0.58;
        ctx.fillStyle = kickInvert ? ink : bg;
        ctx.fillRect(col.x, 0, col.w, h);

        // 4 rhythmic shutter quarters
        const qh = h / 4;
        const activeStep = m.step;
        for (let q = 0; q < 4; q++) {
          const y0 = q * qh;
          const isCurrentQuarter = Math.floor(activeStep / 4) === q;
          if (isCurrentQuarter && m.playing) {
            ctx.fillStyle = kickInvert ? bg : pal.bass;
            ctx.fillRect(col.x, y0 + 2, col.w, qh - 4);
          }

          // Snare / Clap horizontal Venetian blind bars
          if (v.snare > 0.08 || v.clap > 0.08) {
            const snap = Math.max(v.snare, v.clap);
            const slatCount = 6;
            const slh = qh / slatCount;
            ctx.fillStyle = pal.lead;
            for (let s = 0; s < slatCount; s++) {
              ctx.fillRect(col.x, y0 + s * slh, col.w * clamp(snap * 1.15, 0, 1), slh * 0.52);
            }
          }

          // Hat crisp vertical micro-ticks
          if (v.hat > 0.05) {
            const tickCount = 12;
            const tw = col.w / tickCount;
            ctx.fillStyle = kickInvert ? pal.bass : ink;
            for (let k = 0; k < tickCount; k++) {
              if ((k + q) % 2 === 0) {
                ctx.fillRect(col.x + k * tw, y0 + qh * 0.35, tw * 0.42, qh * 0.3 * v.hat);
              }
            }
          }

          // Quarter frame line
          ctx.fillStyle = kickInvert ? bg : ink;
          ctx.fillRect(col.x, y0, col.w, 2);
        }

        // Bold central kick iris bar
        if (v.kick > 0.06) {
          const barW = col.w * clamp(0.18 + v.kick * 0.82, 0, 1);
          const barX = col.x + (col.w - barW) * 0.5;
          ctx.fillStyle = kickInvert ? pal.stripe[0] : ink;
          ctx.fillRect(barX, 0, barW, h);
        }
        ctx.restore();
      }

      // 3: LEAD — crisp angled harmonic optical striations shifting with melody pitch
      {
        const col = colRects[3];
        ctx.save();
        ctx.beginPath();
        ctx.rect(col.x, 0, col.w, h);
        ctx.clip();

        ctx.fillStyle = bg;
        ctx.fillRect(col.x, 0, col.w, h);

        const count = Math.max(8, Math.round((12 + density * 24)));
        const spacing = (w + h) / count;
        const diag = h * 0.42;
        const angleShift = (v.leadPitchNorm - 0.5) * 2.2 + (ix - 0.5) * 0.8;
        const offset = (t * 60 + v.lead * 95) % spacing;

        for (let i = -count; i < count * 2; i++) {
          const x0 = col.x + i * spacing * 0.4 + offset;
          const isAccent = i % 3 === 0;
          const thickness = spacing * (isAccent ? 0.12 + v.lead * 0.16 : 0.08 + v.lead * 0.11);
          ctx.fillStyle = isAccent ? ink : pal.lead;
          ctx.beginPath();
          ctx.moveTo(x0, -10);
          ctx.lineTo(x0 + thickness, -10);
          ctx.lineTo(x0 + thickness - diag * angleShift * 0.25, h + 10);
          ctx.lineTo(x0 - diag * angleShift * 0.25, h + 10);
          ctx.closePath();
          ctx.fill();
        }

        // Pitch-tracking horizontal aperture bar
        const pitchY = (1 - v.leadPitchNorm) * (h * 0.8) + h * 0.1;
        const apertureH = 10 + v.lead * 54;
        ctx.fillStyle = pal.bass;
        ctx.fillRect(col.x, pitchY - apertureH * 0.5, col.w, apertureH);
        ctx.restore();
      }

      // 4: ARP — crisp high-frequency stepped staircase striations cycling with arpeggiator
      {
        const col = colRects[4];
        ctx.save();
        ctx.beginPath();
        ctx.rect(col.x, 0, col.w, h);
        ctx.clip();

        ctx.fillStyle = bg;
        ctx.fillRect(col.x, 0, col.w, h);

        const cells = 16;
        const cellH = h / cells;
        for (let r = 0; r < cells; r++) {
          const arpStep = p.arpSteps[r];
          const isNow = m.step === r && m.playing;
          const y = r * cellH;
          const active = arpStep.active;
          const barCount = active ? Math.max(3, Math.round(4 + arpStep.octave * 4 + density * 6)) : 2;
          const bw = col.w / barCount;

          if (isNow) {
            ctx.fillStyle = pal.lead;
            ctx.fillRect(col.x, y, col.w, cellH - 1);
          }

          for (let b = 0; b < barCount; b++) {
            const duty = active ? 0.55 + v.arp * 0.25 : 0.16;
            ctx.fillStyle = isNow
              ? bg
              : active
                ? b % 2 === 0
                  ? pal.arp
                  : ink
                : mixHex(bg, pal.arp, 0.25);
            ctx.fillRect(col.x + b * bw, y + 1, bw * duty, cellH - 2);
          }
        }
        ctx.restore();
      }

      // Central live optical soundtrack ribbon (literal variable-width analog film waveform!)
      if (!compact) {
        const ribbonH = Math.min(72, h * 0.12);
        const ry = h * 0.5 - ribbonH * 0.5;
        ctx.fillStyle = bg;
        ctx.fillRect(0, ry, w, ribbonH);
        ctx.fillStyle = ink;
        ctx.fillRect(0, ry, w, 1.5);
        ctx.fillRect(0, ry + ribbonH - 1.5, w, 1.5);

        const samples = m.waveform.length;
        const sw = w / samples;
        const midY = h * 0.5;
        for (let i = 0; i < samples; i++) {
          const amp = Math.min(1, Math.abs(m.waveform[i]) * 2.6 + m.spectrum[i] * 0.45);
          const barH = Math.max(2, amp * (ribbonH - 10));
          ctx.fillStyle = i % 8 === 0 ? pal.lead : ink;
          ctx.fillRect(i * sw, midY - barH * 0.5, Math.max(1.2, sw * 0.62), barH);
        }
      }

      // Crisp 16-step film playhead bar along very bottom edge of canvas
      const stepW = w / 16;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, h - 5, w, 5);
      for (let s = 0; s < 16; s++) {
        const isCurrent = s === m.step && m.playing;
        const hit = p.bassSteps[s].active || p.drums.kick[s];
        ctx.fillStyle = isCurrent ? pal.lead : hit ? ink : 'rgba(255,255,255,0.18)';
        ctx.globalAlpha = isCurrent ? 1 : hit ? 0.42 : 0.22;
        ctx.fillRect(s * stepW + 1, h - 4, stepW - 2, 3);
      }
      ctx.globalAlpha = 1;

      // Subtle hairline hover highlight around hovered voice column
      if (interactionRef.current.inside && !compact) {
        const px = ix * w;
        for (const col of colRects) {
          if (px >= col.x && px <= col.x + col.w) {
            ctx.strokeStyle = 'rgba(255,255,255,0.32)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(col.x + 1, 1, col.w - 2, h - 7);
            break;
          }
        }
      }
    };

    const drawMoire = (
      w: number,
      h: number,
      t: number,
      m: AudioMetrics,
      p: SynthPatch,
      pal: Palette,
      ix: number,
      iy: number,
      inverted: boolean
    ) => {
      const v = m.voices;
      const bg = inverted ? pal.ink : pal.bg;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const diag = Math.hypot(w, h) * 1.15;
      const baseSpacing = Math.max(9, Math.round(28 - p.density * 16));

      const layers = [
        {
          color: pal.pad,
          angle: Math.sin(t * 0.22) * 0.14 + (ix - 0.5) * 0.25,
          spacing: baseSpacing * 1.45,
          duty: 0.46 + v.pad * 0.16,
          shift: t * 24 + v.padChordNorm * 80,
          alpha: 0.72,
        },
        {
          color: pal.bass,
          angle: -0.18 + Math.sin(t * 0.35 + v.bassPitchNorm * 2) * 0.16 + v.bassSlide * 0.22,
          spacing: baseSpacing * (1.05 - v.bassCutoff * 0.3),
          duty: 0.36 + v.bass * 0.28 + v.bassAccent * 0.14,
          shift: -t * 48 - v.bass * 36,
          alpha: 0.85,
        },
        {
          color: pal.lead,
          angle: 0.32 + (iy - 0.5) * 0.45 + v.leadPitchNorm * 0.35,
          spacing: baseSpacing * 1.18,
          duty: 0.28 + v.lead * 0.32,
          shift: t * 38,
          alpha: 0.82,
        },
        {
          color: pal.arp,
          angle: -0.58 + Math.cos(t * 0.5) * 0.12 + v.arp * 0.16,
          spacing: baseSpacing * 0.82,
          duty: 0.22 + v.arp * 0.3,
          shift: t * 68,
          alpha: 0.76,
        },
      ];

      ctx.globalCompositeOperation = inverted ? 'multiply' : 'screen';
      for (const layer of layers) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(layer.angle);
        ctx.fillStyle = layer.color;
        ctx.globalAlpha = layer.alpha;

        const sp = Math.max(6, layer.spacing);
        const bw = sp * clamp(layer.duty, 0.12, 0.78);
        const offset = ((layer.shift % sp) + sp) % sp;
        for (let x = -diag * 0.5 - sp; x < diag * 0.5 + sp; x += sp) {
          ctx.fillRect(x + offset, -diag * 0.5, bw, diag);
        }
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // Crisp geometric center shutter pulsing with Kick
      const shutterSize = Math.min(w, h) * (0.14 + v.kick * 0.24 + m.transient * 0.08);
      ctx.fillStyle = bg;
      ctx.fillRect(cx - shutterSize * 0.5, cy - shutterSize * 0.5, shutterSize, shutterSize);
      ctx.strokeStyle = v.bassAccent > 0.5 ? pal.bass : inverted ? pal.bg : pal.ink;
      ctx.lineWidth = Math.max(2, 2 + v.kick * 6);
      ctx.strokeRect(cx - shutterSize * 0.5, cy - shutterSize * 0.5, shutterSize, shutterSize);

      // Inner optical waveform lines inside the center aperture
      const n = 36;
      const barW = (shutterSize - 16) / n;
      for (let i = 0; i < n; i++) {
        const idx = Math.floor((i / n) * m.waveform.length);
        const amp = Math.abs(m.waveform[idx]) * 2.2 + m.spectrum[idx] * 0.5;
        const bh = clamp(amp, 0.08, 1) * (shutterSize - 20);
        ctx.fillStyle = i % 4 === 0 ? pal.lead : inverted ? pal.bg : pal.ink;
        ctx.fillRect(cx - (shutterSize - 16) * 0.5 + i * barW, cy - bh * 0.5, Math.max(1.5, barW * 0.58), bh);
      }
    };

    const drawFilmStrip = (
      w: number,
      h: number,
      dt: number,
      m: AudioMetrics,
      p: SynthPatch,
      pal: Palette,
      inverted: boolean
    ) => {
      const bg = inverted ? pal.ink : pal.bg;
      const ink = inverted ? pal.bg : pal.ink;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const history = filmHistoryRef.current;
      const rowH = Math.max(10, Math.round(28 - p.density * 14));
      const speedPx = m.playing ? (p.bpm / 60) * 4 * rowH : rowH * 0.45;
      scrollPhaseRef.current += dt * speedPx;

      while (scrollPhaseRef.current >= rowH) {
        scrollPhaseRef.current -= rowH;
        const isStepBoundary = m.step !== lastSampledStepRef.current;
        if (isStepBoundary) lastSampledStepRef.current = m.step;
        history.unshift({
          kick: m.voices.kick,
          bass: m.voices.bass,
          bassPitch: m.voices.bassPitchNorm,
          bassAccent: m.voices.bassAccent,
          lead: m.voices.lead,
          leadPitch: m.voices.leadPitchNorm,
          arp: m.voices.arp,
          arpPitch: m.voices.arpPitchNorm,
          pad: m.voices.pad,
          hat: m.voices.hat,
          rms: m.rms,
          step: m.step,
          bar: m.bar,
          inverted: m.voices.kick > 0.65 || m.voices.bassAccent > 0.65,
        });
        const maxRows = Math.ceil(h / rowH) + 6;
        if (history.length > maxRows) history.length = maxRows;
      }

      // Film sprocket gutters on left & right
      const sprocketMargin = Math.max(26, Math.min(54, w * 0.05));
      const innerX = sprocketMargin;
      const innerW = w - sprocketMargin * 2;

      // Side film rails
      ctx.fillStyle = '#070708';
      ctx.fillRect(0, 0, sprocketMargin, h);
      ctx.fillRect(w - sprocketMargin, 0, sprocketMargin, h);

      const holePitch = 42;
      const holeOffset = (scrollPhaseRef.current + (history.length % 10) * rowH) % holePitch;
      ctx.fillStyle = inverted ? '#d8d2c6' : '#1b1b20';
      for (let y = -holePitch; y < h + holePitch; y += holePitch) {
        const py = y + holeOffset;
        ctx.fillRect(sprocketMargin * 0.25, py, sprocketMargin * 0.5, 16);
        ctx.fillRect(w - sprocketMargin * 0.75, py, sprocketMargin * 0.5, 16);
      }

      // Scrolling optical soundtrack cards (5 vertical lanes recorded frame by frame)
      const laneColors = [pal.pad, pal.bass, pal.drums, pal.lead, pal.arp];
      const laneW = innerW / 5;

      for (let i = 0; i < history.length; i++) {
        const row = history[i];
        const y = i * rowH + scrollPhaseRef.current - rowH;
        if (y > h) break;

        if (row.step % 4 === 0 && i % 1 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(innerX, y, innerW, 1);
        }

        const values = [row.pad, row.bass, row.kick, row.lead, row.arp];
        const pitches = [0.5, row.bassPitch, 0.5, row.leadPitch, row.arpPitch];

        for (let l = 0; l < 5; l++) {
          const lx = innerX + l * laneW;
          const val = clamp(values[l], 0, 1);
          const color = laneColors[l];

          if (l === 2) {
            // Drums shutter flash
            if (row.kick > 0.25) {
              ctx.fillStyle = row.inverted ? ink : pal.bass;
              ctx.fillRect(lx + 4, y + 1, (laneW - 8) * val, rowH - 2);
            }
            if (row.hat > 0.2) {
              ctx.fillStyle = ink;
              ctx.fillRect(lx + laneW * 0.85, y + 2, 4, rowH - 4);
            }
          } else {
            // Pitch-positioned variable-width optical stripe
            const span = Math.max(4, (laneW - 10) * (0.15 + val * 0.85));
            const center = lx + laneW * 0.5 + (pitches[l] - 0.5) * (laneW * 0.35);
            const sx = clamp(center - span * 0.5, lx + 2, lx + laneW - span - 2);

            ctx.fillStyle = row.bassAccent > 0.55 && l === 1 ? ink : color;
            ctx.fillRect(sx, y + 1, span, rowH - (row.step % 2 === 0 ? 2 : 4));
          }
        }
      }

      // Crisp fixed projector reading slit across upper third
      const slitY = Math.round(h * 0.22);
      ctx.fillStyle = pal.lead;
      ctx.fillRect(innerX - 6, slitY, innerW + 12, 2);
    };

    const drawTunnel = (
      w: number,
      h: number,
      t: number,
      m: AudioMetrics,
      p: SynthPatch,
      pal: Palette,
      ix: number,
      iy: number,
      inverted: boolean
    ) => {
      const v = m.voices;
      const bg = inverted ? pal.ink : pal.bg;
      const ink = inverted ? pal.bg : pal.ink;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const vpX = w * (0.5 + (ix - 0.5) * 0.28 + (v.leadPitchNorm - 0.5) * 0.08);
      const vpY = h * (0.5 + (iy - 0.5) * 0.26);

      const rings = Math.max(10, Math.round(14 + p.density * 16));
      const speed = m.playing ? (p.bpm / 120) * (0.8 + v.bassCutoff * 0.6) : 0.22;
      const phase = (t * speed * 0.65) % 1;

      for (let i = rings - 1; i >= 0; i--) {
        const raw = (i + phase) / rings;
        // Exponential perspective spacing for authentic kinetic depth
        const depth = Math.pow(raw, 2.15);
        const rw = w * (0.04 + depth * 1.45) * (1 + v.kick * 0.08 * depth);
        const rh = h * (0.04 + depth * 1.45) * (1 + v.kick * 0.08 * depth);
        const rx = vpX - rw * 0.5;
        const ry = vpY - rh * 0.5;

        const colorIdx = (i + m.bar) % 5;
        const frameColor =
          colorIdx === 0
            ? pal.bass
            : colorIdx === 1
              ? pal.lead
              : colorIdx === 2
                ? pal.pad
                : colorIdx === 3
                  ? pal.arp
                  : ink;

        const lineW = Math.max(2, (depth * 42) * (0.38 + m.rms * 0.8 + v.bassAccent * 0.35));
        ctx.save();
        ctx.translate(vpX, vpY);
        const rot =
          Math.sin(t * 0.4 + i * 0.25) * 0.03 * (1 + v.bassSlide * 3) +
          (v.kick > 0.6 && i % 2 === 0 ? 0.035 : 0);
        ctx.rotate(rot);
        ctx.strokeStyle = i % 3 === 0 ? bg : frameColor;
        ctx.lineWidth = lineW;
        ctx.strokeRect(-rw * 0.5, -rh * 0.5, rw, rh);
        ctx.restore();
      }

      // Crisp inner aperture pulse
      const innerSize = Math.min(w, h) * (0.09 + v.kick * 0.09);
      ctx.fillStyle = v.bassAccent > 0.52 ? pal.bass : bg;
      ctx.fillRect(vpX - innerSize * 0.5, vpY - innerSize * 0.5, innerSize, innerSize);
    };

    const drawImpulses = (w: number, h: number, now: number) => {
      const impulses = impulsesRef.current;
      let i = 0;
      while (i < impulses.length) {
        const imp = impulses[i];
        const age = (now - imp.bornAt) / 1000;
        if (age > 0.85) {
          impulses.splice(i, 1);
          continue;
        }
        const prog = age / 0.85;
        const ease = 1 - Math.pow(1 - prog, 3);
        const cx = imp.x * w;
        const cy = imp.y * h;
        const rw = ease * Math.max(w, h) * 0.42;
        const rh = ease * Math.max(w, h) * 0.28;

        ctx.save();
        ctx.strokeStyle = imp.color;
        ctx.globalAlpha = (1 - prog) * 0.88;
        ctx.lineWidth = Math.max(1.5, (1 - prog) * 9);
        ctx.strokeRect(cx - rw * 0.5, cy - rh * 0.5, rw, rh);
        ctx.fillStyle = imp.color;
        ctx.fillRect(cx - 2, 0, 4 * (1 - prog), h);
        ctx.restore();
        i++;
      }
    };

    const drawXYReticle = (w: number, h: number, p: SynthPatch, ix: number, iy: number) => {
      const x = ix * w;
      const y = iy * h;
      const pal = PALETTES[p.palette];

      ctx.save();
      ctx.strokeStyle = 'rgba(242,238,230,0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      ctx.strokeStyle = pal.lead;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 10, y - 10, 20, 20);

      const cutoffMul = Math.pow(3.4 / 0.35, clamp(ix, 0, 1)) * 0.35;
      const effHz = clamp(p.bass.cutoff * cutoffMul, 90, 9500);
      const effRes = clamp(p.bass.resonance + (clamp(iy, 0, 1) - 0.35) * 14, 0.7, 26);

      ctx.font = '500 11px "IBM Plex Mono", monospace';
      const label = `CUT ${formatHz(effHz)} · RES ${effRes.toFixed(1)}`;
      const tx = x + 16 + 170 > w ? x - 180 : x + 16;
      const ty = y - 16 < 20 ? y + 26 : y - 16;
      ctx.fillStyle = 'rgba(11,11,13,0.82)';
      ctx.fillRect(tx - 6, ty - 12, ctx.measureText(label).width + 12, 18);
      ctx.fillStyle = '#f2eee6';
      ctx.fillText(label, tx, ty + 1);
      ctx.restore();
    };

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      const dt = clamp((now - lastTs) / 1000, 0.001, 0.05);
      lastTs = now;

      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w < 2 || h < 2) return;

      const p = patchRef.current;
      const pal = PALETTES[p.palette];
      const metrics = engine.getMetrics();
      const inter = interactionRef.current;

      // Smooth cursor inertia
      const lerp = 1 - Math.exp(-dt * 12);
      inter.smoothX += (inter.hoverX - inter.smoothX) * lerp;
      inter.smoothY += (inter.hoverY - inter.smoothY) * lerp;

      const t = prefersReduced ? 0 : now * 0.001;

      if (p.visualMode === 'cards') {
        drawSynchromyCards(w, h, t, metrics, p, pal, inter.smoothX, inter.smoothY, inter.inverted);
      } else if (p.visualMode === 'moire') {
        drawMoire(w, h, t, metrics, p, pal, inter.smoothX, inter.smoothY, inter.inverted);
      } else if (p.visualMode === 'film') {
        drawFilmStrip(w, h, dt, metrics, p, pal, inter.inverted);
      } else {
        drawTunnel(w, h, t, metrics, p, pal, inter.smoothX, inter.smoothY, inter.inverted);
      }

      drawImpulses(w, h, now);

      if (inter.dragging && !compact) {
        drawXYReticle(w, h, p, inter.smoothX, inter.smoothY);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [compact, engine]);

  const getNormCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1),
    };
  };

  const emitXY = (active: boolean, x: number, y: number) => {
    if (!onXYChange) return;
    const p = patchRef.current;
    const cutoffMul = Math.pow(3.4 / 0.35, clamp(x, 0, 1)) * 0.35;
    const cutoffHz = clamp(p.bass.cutoff * cutoffMul, 90, 9500);
    const res = clamp(p.bass.resonance + (clamp(y, 0, 1) - 0.35) * 14, 0.7, 26);
    onXYChange({ active, cutoffHz, res, x, y });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getNormCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const inter = interactionRef.current;
    inter.dragging = true;
    inter.hoverX = x;
    inter.hoverY = y;
    inter.downTime = performance.now();
    inter.downX = x;
    inter.downY = y;

    engine.triggerInteractivePing(x, y);
    const pal = PALETTES[patchRef.current.palette];
    impulsesRef.current.push({
      x,
      y,
      bornAt: performance.now(),
      color: pal.stripe[Math.floor(x * pal.stripe.length) % pal.stripe.length],
      strength: 1,
    });
    engine.setXYMod(x, 1 - y);
    emitXY(true, x, 1 - y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getNormCoords(e);
    const inter = interactionRef.current;
    inter.inside = true;
    inter.hoverX = x;
    inter.hoverY = y;
    if (inter.dragging) {
      engine.setXYMod(x, 1 - y);
      emitXY(true, x, 1 - y);
    }
  };

  const handlePointerUp = () => {
    const inter = interactionRef.current;
    inter.dragging = false;
    engine.resetXYMod();
    emitXY(false, 0.5, 0.5);
  };

  const handlePointerLeave = () => {
    const inter = interactionRef.current;
    inter.inside = false;
    if (inter.dragging) {
      inter.dragging = false;
      engine.resetXYMod();
      emitXY(false, 0.5, 0.5);
    }
  };

  const handleDoubleClick = () => {
    interactionRef.current.inverted = !interactionRef.current.inverted;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!onDensityWheel) return;
    onDensityWheel(e.deltaY < 0 ? 0.05 : -0.05);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      onDoubleClick={handleDoubleClick}
      onWheel={handleWheel}
      className="block w-full h-full cursor-crosshair touch-none select-none"
      aria-label="Interactive optical stripe synthesizer canvas. Click to trigger a harmonic pulse, drag to sweep filter cutoff and resonance, double-click to invert colors."
    />
  );
}
