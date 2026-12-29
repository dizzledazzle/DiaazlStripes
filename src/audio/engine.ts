import type { AudioMetrics, SynthPatch, VoiceActivity } from '../types/music.ts';
import { clamp, degreeToMidi, getChordMidi, midiToFreq } from './theory.ts';

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = Math.max(0, amount) * 32;
  const samples = 512;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    if (k === 0) {
      curve[i] = x;
    } else {
      curve[i] = ((3 + k) * x * Math.PI * 0.45) / (Math.PI + k * Math.abs(x));
    }
  }
  return curve;
}

function createNoiseBuffer(ctx: BaseAudioContext, duration = 1.5): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createImpulseResponse(
  ctx: BaseAudioContext,
  duration = 2.6,
  decay = 2.7
): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      // Slight pre-delay warmth and gentle stereo decorrelation
      const pre = i < ctx.sampleRate * 0.012 ? (i / (ctx.sampleRate * 0.012)) * 0.35 : 1;
      data[i] = (Math.random() * 2 - 1) * env * pre * 0.55;
    }
  }
  return impulse;
}

function encodeWavStereo(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = clamp(left[i], -1, 1);
    const r = clamp(right[i], -1, 1);
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

interface ScheduledVoiceEvent {
  time: number;
  voice: keyof VoiceActivity;
  value: number;
  pitchNorm?: number;
  accent?: number;
  slide?: number;
  cutoff?: number;
}

interface BusNodes {
  masterGain: GainNode;
  compressor: DynamicsCompressorNode;
  dryBus: GainNode;
  delaySend: GainNode;
  delayNodeL: DelayNode;
  delayNodeR: DelayNode;
  delayFeedbackL: GainNode;
  delayFeedbackR: GainNode;
  delayWet: GainNode;
  reverbSend: GainNode;
  reverbConvolver: ConvolverNode;
  reverbWet: GainNode;
  padDuckGain: GainNode;
  bassDrive: WaveShaperNode;
  drumDrive: WaveShaperNode;
  noiseBuffer: AudioBuffer;
}

function buildAudioGraph(ctx: BaseAudioContext, patch: SynthPatch): BusNodes {
  const masterGain = ctx.createGain();
  masterGain.gain.value = patch.master.volume * 0.85;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -11;
  compressor.knee.value = 14;
  compressor.ratio.value = 4.2;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.14;

  const dryBus = ctx.createGain();
  dryBus.gain.value = 1;

  // Stereo ping-pong delay
  const delaySend = ctx.createGain();
  delaySend.gain.value = 1;
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.value = 3400;

  const delayNodeL = ctx.createDelay(1.2);
  const delayNodeR = ctx.createDelay(1.2);
  delayNodeL.delayTime.value = clamp(patch.master.delayTime, 0.08, 0.9);
  delayNodeR.delayTime.value = clamp(patch.master.delayTime * 0.75, 0.08, 0.9);

  const delayFeedbackL = ctx.createGain();
  const delayFeedbackR = ctx.createGain();
  delayFeedbackL.gain.value = clamp(patch.master.delayFeedback, 0, 0.76);
  delayFeedbackR.gain.value = clamp(patch.master.delayFeedback, 0, 0.76);

  const panL = ctx.createStereoPanner();
  const panR = ctx.createStereoPanner();
  panL.pan.value = -0.68;
  panR.pan.value = 0.68;

  const delayWet = ctx.createGain();
  delayWet.gain.value = patch.master.delayMix;

  delaySend.connect(delayFilter);
  delayFilter.connect(delayNodeL);
  delayNodeL.connect(delayFeedbackL);
  delayFeedbackL.connect(delayNodeR);
  delayNodeR.connect(delayFeedbackR);
  delayFeedbackR.connect(delayNodeL);
  delayNodeL.connect(panL);
  delayNodeR.connect(panR);
  panL.connect(delayWet);
  panR.connect(delayWet);

  // Algorithmic plate/hall reverb
  const reverbSend = ctx.createGain();
  reverbSend.gain.value = 1;
  const reverbConvolver = ctx.createConvolver();
  reverbConvolver.buffer = createImpulseResponse(ctx, 2.5, 2.6);
  const reverbFilter = ctx.createBiquadFilter();
  reverbFilter.type = 'highpass';
  reverbFilter.frequency.value = 180;
  const reverbWet = ctx.createGain();
  reverbWet.gain.value = patch.master.reverbMix;

  reverbSend.connect(reverbFilter);
  reverbFilter.connect(reverbConvolver);
  reverbConvolver.connect(reverbWet);

  // Sidechain-pumped pad bus
  const padDuckGain = ctx.createGain();
  padDuckGain.gain.value = 1;
  padDuckGain.connect(dryBus);

  const bassDrive = ctx.createWaveShaper();
  bassDrive.curve = makeDistortionCurve(patch.bass.drive);
  bassDrive.oversample = '2x';
  bassDrive.connect(dryBus);

  const drumDrive = ctx.createWaveShaper();
  drumDrive.curve = makeDistortionCurve(patch.drumParams.drive);
  drumDrive.oversample = '2x';
  drumDrive.connect(dryBus);

  dryBus.connect(compressor);
  delayWet.connect(compressor);
  reverbWet.connect(compressor);
  compressor.connect(masterGain);

  return {
    masterGain,
    compressor,
    dryBus,
    delaySend,
    delayNodeL,
    delayNodeR,
    delayFeedbackL,
    delayFeedbackR,
    delayWet,
    reverbSend,
    reverbConvolver,
    reverbWet,
    padDuckGain,
    bassDrive,
    drumDrive,
    noiseBuffer: createNoiseBuffer(ctx, 1.5),
  };
}

interface SchedulerState {
  lastBassFreq: number;
  arpCounter: number;
}

function scheduleStepVoices(
  ctx: BaseAudioContext,
  bus: BusNodes,
  patch: SynthPatch,
  step: number,
  time: number,
  stepDuration: number,
  state: SchedulerState,
  xyCutoffMul: number,
  xyResAdd: number,
  onEvent?: (ev: ScheduledVoiceEvent) => void
): void {
  const pushEv = (ev: ScheduledVoiceEvent) => {
    if (onEvent) onEvent(ev);
  };

  // --- DRUMS ---
  if (!patch.muted.drums) {
    const dLevel = patch.drumParams.level;

    if (patch.drums.kick[step]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();

      const basePitch = patch.drumParams.kickPitch;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(basePitch * 3.1, time);
      osc.frequency.exponentialRampToValueAtTime(basePitch, time + 0.055);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, basePitch * 0.78), time + patch.drumParams.kickDecay);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.95 * dLevel, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, time + patch.drumParams.kickDecay);

      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(1600, time);
      clickOsc.frequency.exponentialRampToValueAtTime(220, time + 0.014);
      clickGain.gain.setValueAtTime(0.28 * dLevel, time);
      clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.016);

      osc.connect(gain);
      gain.connect(bus.drumDrive);
      clickOsc.connect(clickGain);
      clickGain.connect(bus.drumDrive);

      osc.start(time);
      osc.stop(time + patch.drumParams.kickDecay + 0.03);
      clickOsc.start(time);
      clickOsc.stop(time + 0.025);

      // Sidechain duck on pad bus
      const duck = clamp(1 - patch.pad.sidechain * 0.85, 0.12, 1);
      bus.padDuckGain.gain.cancelScheduledValues(time);
      bus.padDuckGain.gain.setValueAtTime(duck, time + 0.005);
      bus.padDuckGain.gain.exponentialRampToValueAtTime(1.0, time + Math.min(0.45, stepDuration * 2.8));

      pushEv({ time, voice: 'kick', value: 1.0 });
    }

    if (patch.drums.snare[step]) {
      const noise = ctx.createBufferSource();
      noise.buffer = bus.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.85;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.42 * dLevel, time);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(patch.drumParams.snareTone * 1.45, time);
      body.frequency.exponentialRampToValueAtTime(patch.drumParams.snareTone * 0.72, time + 0.08);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.38 * dLevel, time);
      bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(bus.drumDrive);
      nGain.connect(bus.reverbSend);
      body.connect(bGain);
      bGain.connect(bus.drumDrive);

      noise.start(time);
      noise.stop(time + 0.19);
      body.start(time);
      body.stop(time + 0.13);

      pushEv({ time, voice: 'snare', value: 0.92 });
    }

    if (patch.drums.clap[step]) {
      const bursts = [0, 0.011, 0.023];
      bursts.forEach((offset, idx) => {
        const noise = ctx.createBufferSource();
        noise.buffer = bus.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1350;
        filter.Q.value = 1.4;
        const g = ctx.createGain();
        const peak = (idx === 2 ? 0.34 : 0.22) * dLevel;
        const dur = idx === 2 ? 0.17 : 0.032;
        g.gain.setValueAtTime(0.001, time + offset);
        g.gain.linearRampToValueAtTime(peak, time + offset + 0.002);
        g.gain.exponentialRampToValueAtTime(0.001, time + offset + dur);
        noise.connect(filter);
        filter.connect(g);
        g.connect(bus.drumDrive);
        g.connect(bus.reverbSend);
        noise.start(time + offset);
        noise.stop(time + offset + dur + 0.02);
      });
      pushEv({ time, voice: 'clap', value: 0.88 });
    }

    if (patch.drums.hat[step]) {
      const open = patch.drums.hatAccent[step];
      const dur = open ? Math.max(0.14, patch.drumParams.hatDecay * 2.1) : patch.drumParams.hatDecay;
      const noise = ctx.createBufferSource();
      noise.buffer = bus.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = open ? 6200 : 7800;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = open ? 9400 : 10800;
      bp.Q.value = 1.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime((open ? 0.22 : 0.14) * dLevel, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur);

      noise.connect(hp);
      hp.connect(bp);
      bp.connect(g);
      g.connect(bus.dryBus);

      noise.start(time);
      noise.stop(time + dur + 0.02);
      pushEv({ time, voice: 'hat', value: open ? 1.0 : 0.62 });
    }
  }

  // --- ACID BASS (TB-303 inspired cascaded 24dB ladder) ---
  const bStep = patch.bassSteps[step];
  if (bStep.active && !patch.muted.bass) {
    const midi = degreeToMidi(patch.root, patch.scale, bStep.degree, bStep.octave, 2);
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = patch.bass.waveform;

    if (bStep.slide && state.lastBassFreq > 0) {
      osc.frequency.setValueAtTime(state.lastBassFreq, time);
      osc.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.09, stepDuration * 0.65));
    } else {
      osc.frequency.setValueAtTime(freq, time);
    }
    state.lastBassFreq = freq;

    const cutoffBase = clamp(patch.bass.cutoff * xyCutoffMul, 90, 9500);
    const resonance = clamp(patch.bass.resonance + xyResAdd, 0.7, 26);
    const envBoost = bStep.accent ? 1.65 : 1.0;
    const peakCutoff = clamp(
      cutoffBase + patch.bass.envMod * 4200 * envBoost,
      140,
      13500
    );
    const decay = bStep.accent ? Math.max(0.09, patch.bass.decay * 0.78) : patch.bass.decay;
    const dur = bStep.slide ? stepDuration * 1.18 : Math.max(stepDuration * 0.72, decay);

    const f1 = ctx.createBiquadFilter();
    const f2 = ctx.createBiquadFilter();
    f1.type = 'lowpass';
    f2.type = 'lowpass';
    f1.Q.value = resonance * 0.65;
    f2.Q.value = resonance * 0.55;

    f1.frequency.setValueAtTime(peakCutoff, time);
    f1.frequency.exponentialRampToValueAtTime(Math.max(80, cutoffBase), time + decay);
    f2.frequency.setValueAtTime(peakCutoff * 1.08, time);
    f2.frequency.exponentialRampToValueAtTime(Math.max(90, cutoffBase * 1.1), time + decay);

    const gain = ctx.createGain();
    const amp = (bStep.accent ? 0.52 : 0.34) * patch.bass.level;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(amp, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.02);

    osc.connect(f1);
    f1.connect(f2);
    f2.connect(gain);
    gain.connect(bus.bassDrive);

    // Subtle delay send on accented acid chirps
    if (bStep.accent) {
      const sendG = ctx.createGain();
      sendG.gain.value = 0.22;
      gain.connect(sendG);
      sendG.connect(bus.delaySend);
    }

    osc.start(time);
    osc.stop(time + dur + 0.04);

    const pitchNorm = clamp((midi - 32) / 36, 0, 1);
    const cutoffNorm = clamp((Math.log2(peakCutoff / 120) / Math.log2(12000 / 120)), 0, 1);
    pushEv({
      time,
      voice: 'bass',
      value: bStep.accent ? 1.0 : 0.72,
      pitchNorm,
      accent: bStep.accent ? 1 : 0,
      slide: bStep.slide ? 1 : 0,
      cutoff: cutoffNorm,
    });
  }

  // --- LEAD ---
  const lStep = patch.leadSteps[step];
  if (lStep.active && !patch.muted.lead) {
    const midi = degreeToMidi(patch.root, patch.scale, lStep.degree, lStep.octave, 4);
    const freq = midiToFreq(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = patch.lead.waveform;
    osc2.type = patch.lead.waveform;
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc1.detune.value = -patch.lead.detune * 0.5;
    osc2.detune.value = patch.lead.detune * 0.5;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const leadCut = clamp(patch.lead.cutoff * Math.pow(xyCutoffMul, 0.5), 180, 11000);
    filter.Q.value = clamp(patch.lead.resonance + xyResAdd * 0.25, 0.5, 16);
    filter.frequency.setValueAtTime(clamp(leadCut * 2.2, 240, 12000), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, leadCut * 0.7), time + patch.lead.decay);

    const g = ctx.createGain();
    const amp = 0.2 * lStep.velocity * patch.lead.level;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, time + patch.lead.decay);

    const dSend = ctx.createGain();
    dSend.gain.value = patch.lead.delaySend * 0.6;
    const rSend = ctx.createGain();
    rSend.gain.value = 0.35;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(bus.dryBus);
    g.connect(dSend);
    dSend.connect(bus.delaySend);
    g.connect(rSend);
    rSend.connect(bus.reverbSend);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + patch.lead.decay + 0.04);
    osc2.stop(time + patch.lead.decay + 0.04);

    pushEv({
      time,
      voice: 'lead',
      value: lStep.velocity,
      pitchNorm: clamp((midi - 55) / 30, 0, 1),
    });
  }

  // --- ARPEGGIATOR ---
  const aStep = patch.arpSteps[step];
  if (aStep.active && !patch.muted.arp) {
    const octSpan = Math.max(1, patch.arp.octaves);
    let octAdd = 0;
    const c = state.arpCounter++;
    if (patch.arp.mode === 'up') {
      octAdd = c % octSpan;
    } else if (patch.arp.mode === 'down') {
      octAdd = octSpan - 1 - (c % octSpan);
    } else if (patch.arp.mode === 'pingpong') {
      const cycle = octSpan > 1 ? octSpan * 2 - 2 : 1;
      const pos = c % cycle;
      octAdd = pos < octSpan ? pos : cycle - pos;
    } else {
      octAdd = Math.floor(Math.random() * octSpan);
    }

    const midi = degreeToMidi(patch.root, patch.scale, aStep.degree, Math.min(2, aStep.octave + octAdd), 4);
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(clamp(patch.arp.cutoff * Math.pow(xyCutoffMul, 0.35), 400, 11000), time);
    filter.Q.value = 1.6;

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.sin(c * 1.15) * 0.58;

    const g = ctx.createGain();
    const amp = 0.16 * aStep.velocity * patch.arp.level;
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(amp, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.001, time + patch.arp.decay);

    const dSend = ctx.createGain();
    dSend.gain.value = patch.arp.delaySend * 0.65;

    osc.connect(filter);
    filter.connect(g);
    g.connect(panner);
    panner.connect(bus.dryBus);
    panner.connect(dSend);
    dSend.connect(bus.delaySend);

    osc.start(time);
    osc.stop(time + patch.arp.decay + 0.03);

    pushEv({
      time,
      voice: 'arp',
      value: aStep.velocity,
      pitchNorm: clamp((midi - 58) / 36, 0, 1),
    });
  }

  // --- PAD CHORD ---
  const pStep = patch.padSteps[step];
  if (pStep.active && !patch.muted.pad) {
    const chord = getChordMidi(patch.root, patch.scale, pStep.degree, 3, true);
    const holdDur = pStep.length * stepDuration;
    const totalDur = holdDur + patch.pad.release;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(clamp(patch.pad.cutoff * 0.72, 180, 6000), time);
    filter.frequency.linearRampToValueAtTime(clamp(patch.pad.cutoff * 1.25, 220, 7500), time + holdDur * 0.55);
    filter.frequency.exponentialRampToValueAtTime(clamp(patch.pad.cutoff * 0.6, 160, 5000), time + totalDur);
    filter.Q.value = 1.4;

    const env = ctx.createGain();
    const peak = 0.095 * patch.pad.level;
    env.gain.setValueAtTime(0.0008, time);
    env.gain.linearRampToValueAtTime(peak, time + Math.min(patch.pad.attack, holdDur * 0.7));
    env.gain.setValueAtTime(peak * 0.88, time + holdDur);
    env.gain.exponentialRampToValueAtTime(0.0008, time + totalDur);

    const rSend = ctx.createGain();
    rSend.gain.value = patch.pad.reverbSend;

    filter.connect(env);
    env.connect(bus.padDuckGain);
    env.connect(rSend);
    rSend.connect(bus.reverbSend);

    chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      osc.detune.value = (idx - 1.5) * 8;
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + totalDur + 0.05);
    });

    pushEv({
      time,
      voice: 'pad',
      value: 0.92,
      pitchNorm: clamp(pStep.degree / 7, 0, 1),
    });
  }
}

export class ChromaAudioEngine {
  private ctx: AudioContext | null = null;
  private bus: BusNodes | null = null;
  private analyser: AnalyserNode | null = null;
  private fftData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(256));
  private timeData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(512));
  private normSpectrum: Float32Array = new Float32Array(128);
  private normWaveform: Float32Array = new Float32Array(128);

  private patch: SynthPatch;
  private isPlaying = false;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private currentBar = 0;
  private lastStepAudioTime = 0;

  // Live XY performance modulation from canvas drag
  private xyCutoffMul = 1.0;
  private xyResAdd = 0;

  // Scheduled visual events queue for zero-latency visual alignment
  private eventQueue: ScheduledVoiceEvent[] = [];
  private schedulerState: SchedulerState = { lastBassFreq: 0, arpCounter: 0 };

  // Smoothed audio metrics
  private voices: VoiceActivity = {
    bass: 0,
    bassCutoff: 0.35,
    bassAccent: 0,
    bassSlide: 0,
    bassPitchNorm: 0.3,
    lead: 0,
    leadPitchNorm: 0.5,
    arp: 0,
    arpPitchNorm: 0.5,
    pad: 0.15,
    padChordNorm: 0,
    kick: 0,
    snare: 0,
    clap: 0,
    hat: 0,
  };
  private smoothSub = 0;
  private smoothBass = 0;
  private smoothLowMid = 0;
  private smoothMid = 0;
  private smoothHighMid = 0;
  private smoothAir = 0;
  private smoothRms = 0;
  private smoothTransient = 0;
  private prevEnergy = 0;
  private lastFrameTime = performance.now();

  // Live session WAV recorder
  private recorderNode: ScriptProcessorNode | null = null;
  private recordLeft: Float32Array[] = [];
  private recordRight: Float32Array[] = [];
  private isRecording = false;

  private onStepCallback?: (step: number, bar: number) => void;
  private onEvolveRequest?: () => void;

  constructor(initialPatch: SynthPatch) {
    this.patch = initialPatch;
  }

  public setCallbacks(
    onStep: (step: number, bar: number) => void,
    onEvolveRequest: () => void
  ): void {
    this.onStepCallback = onStep;
    this.onEvolveRequest = onEvolveRequest;
  }

  public updatePatch(patch: SynthPatch): void {
    this.patch = patch;
    if (this.ctx && this.bus) {
      const now = this.ctx.currentTime;
      this.bus.masterGain.gain.setTargetAtTime(patch.master.volume * 0.85, now, 0.03);
      this.bus.delayWet.gain.setTargetAtTime(patch.master.delayMix, now, 0.04);
      this.bus.reverbWet.gain.setTargetAtTime(patch.master.reverbMix, now, 0.04);
      this.bus.delayNodeL.delayTime.setTargetAtTime(clamp(patch.master.delayTime, 0.08, 0.9), now, 0.08);
      this.bus.delayNodeR.delayTime.setTargetAtTime(clamp(patch.master.delayTime * 0.75, 0.08, 0.9), now, 0.08);
      this.bus.delayFeedbackL.gain.setTargetAtTime(clamp(patch.master.delayFeedback, 0, 0.76), now, 0.05);
      this.bus.delayFeedbackR.gain.setTargetAtTime(clamp(patch.master.delayFeedback, 0, 0.76), now, 0.05);
      this.bus.bassDrive.curve = makeDistortionCurve(patch.bass.drive);
      this.bus.drumDrive.curve = makeDistortionCurve(patch.drumParams.drive);
    }
  }

  public setXYMod(xNorm: number, yNorm: number): void {
    // xNorm: 0..1 -> cutoff multiplier 0.35x .. 3.4x
    // yNorm: 0..1 -> resonance boost -2 .. +11
    this.xyCutoffMul = Math.pow(3.4 / 0.35, clamp(xNorm, 0, 1)) * 0.35;
    this.xyResAdd = (clamp(yNorm, 0, 1) - 0.35) * 14;
  }

  public resetXYMod(): void {
    this.xyCutoffMul = 1.0;
    this.xyResAdd = 0;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.bus = buildAudioGraph(this.ctx, this.patch);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;
      this.fftData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeData = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
      this.bus.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public async start(): Promise<void> {
    const ctx = this.ensureContext();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.currentStep = 0;
    this.currentBar = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;
    this.lastStepAudioTime = this.nextNoteTime;
    this.schedulerState.lastBassFreq = 0;
    this.eventQueue = [];

    this.schedulerId = window.setInterval(() => this.schedulerTick(), 24);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.eventQueue = [];
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.bus || !this.isPlaying) return;
    const lookahead = 0.11;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      const baseStepDur = 60 / Math.max(40, this.patch.bpm) / 4;
      const swingAmt = this.currentStep % 2 === 1 ? baseStepDur * this.patch.master.swing * 0.45 : 0;
      const scheduledTime = this.nextNoteTime + swingAmt;

      scheduleStepVoices(
        this.ctx,
        this.bus,
        this.patch,
        this.currentStep,
        scheduledTime,
        baseStepDur,
        this.schedulerState,
        this.xyCutoffMul,
        this.xyResAdd,
        (ev) => this.eventQueue.push(ev)
      );

      this.lastStepAudioTime = scheduledTime;
      const stepSnap = this.currentStep;
      const barSnap = this.currentBar;

      // Sync UI playhead close to actual audio time
      const delayMs = Math.max(0, (scheduledTime - this.ctx.currentTime) * 1000);
      window.setTimeout(() => {
        if (this.isPlaying && this.onStepCallback) {
          this.onStepCallback(stepSnap, barSnap);
        }
      }, delayMs);

      this.nextNoteTime += baseStepDur;
      this.currentStep = (this.currentStep + 1) % 16;
      if (this.currentStep === 0) {
        this.currentBar += 1;
        if (
          this.patch.autoEvolve &&
          this.currentBar > 0 &&
          this.currentBar % this.patch.evolveBars === 0 &&
          this.onEvolveRequest
        ) {
          this.onEvolveRequest();
        }
      }
    }
  }

  /**
   * Direct interactive canvas click/tap sound burst — fires a lush scale-locked
   * optical glass/acid ping even when transport is paused!
   */
  public triggerInteractivePing(xNorm: number, yNorm: number): void {
    const ctx = this.ensureContext();
    if (!this.bus) return;
    const now = ctx.currentTime;
    const degree = Math.floor(clamp(xNorm, 0, 0.999) * 7);
    const octave = yNorm < 0.35 ? 1 : 0;
    const midi = degreeToMidi(this.patch.root, this.patch.scale, degree, octave, 4);
    const freq = midiToFreq(midi);

    const osc = ctx.createOscillator();
    osc.type = yNorm > 0.6 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * (yNorm > 0.7 ? 0.992 : 1.0), now + 0.32);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peak = clamp(900 + (1 - yNorm) * 5800, 500, 9000);
    filter.frequency.setValueAtTime(peak, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.36);
    filter.Q.value = clamp(3 + yNorm * 14, 2, 18);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    const dSend = ctx.createGain();
    dSend.gain.value = 0.55;
    const rSend = ctx.createGain();
    rSend.gain.value = 0.65;

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.bus.dryBus);
    g.connect(dSend);
    dSend.connect(this.bus.delaySend);
    g.connect(rSend);
    rSend.connect(this.bus.reverbSend);

    osc.start(now);
    osc.stop(now + 0.42);

    this.voices.lead = Math.max(this.voices.lead, 0.92);
    this.voices.leadPitchNorm = clamp(xNorm, 0, 1);
    this.smoothTransient = Math.max(this.smoothTransient, 0.72);
  }

  public getMetrics(): AudioMetrics {
    const nowPerf = performance.now();
    const dt = clamp((nowPerf - this.lastFrameTime) / 1000, 0.001, 0.06);
    this.lastFrameTime = nowPerf;

    const audioNow = this.ctx ? this.ctx.currentTime : 0;

    // Drain scheduled voice trigger events precisely when their audio time arrives
    if (this.ctx) {
      let i = 0;
      while (i < this.eventQueue.length) {
        const ev = this.eventQueue[i];
        if (ev.time <= audioNow + 0.015) {
          switch (ev.voice) {
            case 'kick':
              this.voices.kick = Math.max(this.voices.kick, ev.value);
              this.smoothTransient = Math.max(this.smoothTransient, 0.95);
              break;
            case 'snare':
              this.voices.snare = Math.max(this.voices.snare, ev.value);
              break;
            case 'clap':
              this.voices.clap = Math.max(this.voices.clap, ev.value);
              break;
            case 'hat':
              this.voices.hat = Math.max(this.voices.hat, ev.value);
              break;
            case 'bass':
              this.voices.bass = Math.max(this.voices.bass, ev.value);
              if (ev.pitchNorm !== undefined) this.voices.bassPitchNorm = ev.pitchNorm;
              if (ev.accent !== undefined) this.voices.bassAccent = Math.max(this.voices.bassAccent, ev.accent);
              if (ev.slide !== undefined) this.voices.bassSlide = Math.max(this.voices.bassSlide, ev.slide);
              if (ev.cutoff !== undefined) this.voices.bassCutoff = ev.cutoff;
              break;
            case 'lead':
              this.voices.lead = Math.max(this.voices.lead, ev.value);
              if (ev.pitchNorm !== undefined) this.voices.leadPitchNorm = ev.pitchNorm;
              break;
            case 'arp':
              this.voices.arp = Math.max(this.voices.arp, ev.value);
              if (ev.pitchNorm !== undefined) this.voices.arpPitchNorm = ev.pitchNorm;
              break;
            case 'pad':
              this.voices.pad = Math.max(this.voices.pad, ev.value);
              if (ev.pitchNorm !== undefined) this.voices.padChordNorm = ev.pitchNorm;
              break;
          }
          this.eventQueue.splice(i, 1);
        } else {
          i++;
        }
      }
    }

    // Exponential decay smoothing for silky organic reactivity
    const decayFast = Math.exp(-dt * 11.5);
    const decayMed = Math.exp(-dt * 6.5);
    const decaySlow = Math.exp(-dt * 2.2);

    this.voices.kick *= Math.exp(-dt * 9.5);
    this.voices.snare *= Math.exp(-dt * 10.5);
    this.voices.clap *= Math.exp(-dt * 11);
    this.voices.hat *= Math.exp(-dt * 16);
    this.voices.bass *= decayMed;
    this.voices.bassAccent *= Math.exp(-dt * 7.5);
    this.voices.bassSlide *= Math.exp(-dt * 6.0);
    this.voices.lead *= Math.exp(-dt * 5.2);
    this.voices.arp *= Math.exp(-dt * 12.0);
    this.voices.pad = Math.max(0.08, this.voices.pad * decaySlow);
    this.smoothTransient *= decayFast;

    let rawSub = 0;
    let rawBass = 0;
    let rawLowMid = 0;
    let rawMid = 0;
    let rawHighMid = 0;
    let rawAir = 0;
    let rawRms = 0;

    if (this.analyser && this.ctx && this.ctx.state === 'running') {
      this.analyser.getByteFrequencyData(this.fftData);
      this.analyser.getFloatTimeDomainData(this.timeData);

      const bins = this.fftData.length;
      const avg = (a: number, b: number) => {
        let sum = 0;
        const start = Math.max(0, a);
        const end = Math.min(bins, b);
        for (let i = start; i < end; i++) sum += this.fftData[i] / 255;
        return end > start ? sum / (end - start) : 0;
      };

      rawSub = avg(0, 4);
      rawBass = avg(3, 10);
      rawLowMid = avg(10, 26);
      rawMid = avg(26, 60);
      rawHighMid = avg(60, 115);
      rawAir = avg(115, 210);

      let sq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        sq += this.timeData[i] * this.timeData[i];
      }
      rawRms = Math.min(1, Math.sqrt(sq / this.timeData.length) * 2.2);

      for (let i = 0; i < 128; i++) {
        this.normSpectrum[i] = this.fftData[i] / 255;
        this.normWaveform[i] = this.timeData[i * 4] ?? 0;
      }
    } else {
      // Gentle living baseline when paused
      const t = nowPerf * 0.001;
      for (let i = 0; i < 128; i++) {
        this.normSpectrum[i] *= 0.92;
        this.normWaveform[i] = Math.sin(t * 1.4 + i * 0.14) * 0.04;
      }
    }

    const alphaUp = 1 - Math.exp(-dt * 24);
    const alphaDown = 1 - Math.exp(-dt * 8.5);
    const smoothBand = (cur: number, target: number) =>
      cur + (target - cur) * (target > cur ? alphaUp : alphaDown);

    this.smoothSub = smoothBand(this.smoothSub, rawSub);
    this.smoothBass = smoothBand(this.smoothBass, rawBass);
    this.smoothLowMid = smoothBand(this.smoothLowMid, rawLowMid);
    this.smoothMid = smoothBand(this.smoothMid, rawMid);
    this.smoothHighMid = smoothBand(this.smoothHighMid, rawHighMid);
    this.smoothAir = smoothBand(this.smoothAir, rawAir);
    this.smoothRms = smoothBand(this.smoothRms, rawRms);

    const energy = rawSub * 0.45 + rawBass * 0.35 + rawMid * 0.2;
    const delta = energy - this.prevEnergy;
    if (delta > 0.08) {
      this.smoothTransient = Math.max(this.smoothTransient, clamp(delta * 3.8, 0, 1));
    }
    this.prevEnergy = energy;

    const baseStepDur = 60 / Math.max(40, this.patch.bpm) / 4;
    const stepProgress = this.isPlaying
      ? clamp((audioNow - this.lastStepAudioTime) / baseStepDur, 0, 1)
      : 0;

    return {
      rms: this.smoothRms,
      sub: this.smoothSub,
      bass: this.smoothBass,
      lowMid: this.smoothLowMid,
      mid: this.smoothMid,
      highMid: this.smoothHighMid,
      air: this.smoothAir,
      transient: this.smoothTransient,
      step: this.currentStep,
      bar: this.currentBar,
      stepProgress,
      playing: this.isPlaying,
      voices: { ...this.voices },
      waveform: this.normWaveform,
      spectrum: this.normSpectrum,
    };
  }

  public startLiveRecording(): void {
    const ctx = this.ensureContext();
    if (!this.bus || this.isRecording) return;
    this.recordLeft = [];
    this.recordRight = [];
    const node = ctx.createScriptProcessor(4096, 2, 2);
    node.onaudioprocess = (ev) => {
      if (!this.isRecording) return;
      this.recordLeft.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
      this.recordRight.push(new Float32Array(ev.inputBuffer.getChannelData(1)));
    };
    this.bus.masterGain.connect(node);
    // Keep ScriptProcessor alive without doubling output volume
    const silent = ctx.createGain();
    silent.gain.value = 0;
    node.connect(silent);
    silent.connect(ctx.destination);
    this.recorderNode = node;
    this.isRecording = true;
  }

  public stopLiveRecording(): Blob | null {
    if (!this.isRecording || !this.ctx) return null;
    this.isRecording = false;
    if (this.recorderNode) {
      try {
        this.recorderNode.disconnect();
      } catch {
        // ignore disconnect race
      }
      this.recorderNode = null;
    }

    const totalLen = this.recordLeft.reduce((sum, a) => sum + a.length, 0);
    if (totalLen === 0) return null;
    const left = new Float32Array(totalLen);
    const right = new Float32Array(totalLen);
    let offset = 0;
    for (let i = 0; i < this.recordLeft.length; i++) {
      left.set(this.recordLeft[i], offset);
      right.set(this.recordRight[i], offset);
      offset += this.recordLeft[i].length;
    }
    this.recordLeft = [];
    this.recordRight = [];
    return encodeWavStereo(left, right, this.ctx.sampleRate);
  }

  /**
   * True lossless OfflineAudioContext bounce — renders N bars of the current patch
   * directly to a crystal-clear 16-bit stereo WAV file with full reverb/delay tail.
   */
  public async renderOfflineWav(bars = 4): Promise<Blob> {
    const sampleRate = 44100;
    const stepDur = 60 / Math.max(40, this.patch.bpm) / 4;
    const loopDuration = bars * 16 * stepDur;
    const tail = 1.6;
    const totalFrames = Math.ceil((loopDuration + tail) * sampleRate);

    const offline = new OfflineAudioContext(2, totalFrames, sampleRate);
    const bus = buildAudioGraph(offline, this.patch);
    bus.masterGain.connect(offline.destination);

    const state: SchedulerState = { lastBassFreq: 0, arpCounter: 0 };
    for (let bar = 0; bar < bars; bar++) {
      for (let step = 0; step < 16; step++) {
        const swingAmt = step % 2 === 1 ? stepDur * this.patch.master.swing * 0.45 : 0;
        const time = 0.02 + (bar * 16 + step) * stepDur + swingAmt;
        scheduleStepVoices(offline, bus, this.patch, step, time, stepDur, state, 1.0, 0);
      }
    }

    const rendered = await offline.startRendering();
    return encodeWavStereo(
      rendered.getChannelData(0),
      rendered.getChannelData(1),
      sampleRate
    );
  }

  public dispose(): void {
    this.stop();
    if (this.isRecording) {
      this.stopLiveRecording();
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.bus = null;
      this.analyser = null;
    }
  }
}
