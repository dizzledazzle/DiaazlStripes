import { formatHz } from '../audio/theory.ts';
import { PALETTES, type SynthPatch } from '../types/music.ts';
import { Knob } from './Knob.tsx';

interface SynthViewProps {
  patch: SynthPatch;
  onPatchChange: (next: SynthPatch) => void;
}

export function SynthView({ patch, onPatchChange }: SynthViewProps) {
  const pal = PALETTES[patch.palette];

  const updateBass = <K extends keyof SynthPatch['bass']>(key: K, val: SynthPatch['bass'][K]) =>
    onPatchChange({ ...patch, bass: { ...patch.bass, [key]: val } });
  const updateLead = <K extends keyof SynthPatch['lead']>(key: K, val: SynthPatch['lead'][K]) =>
    onPatchChange({ ...patch, lead: { ...patch.lead, [key]: val } });
  const updateArp = <K extends keyof SynthPatch['arp']>(key: K, val: SynthPatch['arp'][K]) =>
    onPatchChange({ ...patch, arp: { ...patch.arp, [key]: val } });
  const updatePad = <K extends keyof SynthPatch['pad']>(key: K, val: SynthPatch['pad'][K]) =>
    onPatchChange({ ...patch, pad: { ...patch.pad, [key]: val } });
  const updateDrums = <K extends keyof SynthPatch['drumParams']>(
    key: K,
    val: SynthPatch['drumParams'][K]
  ) => onPatchChange({ ...patch, drumParams: { ...patch.drumParams, [key]: val } });
  const updateMaster = <K extends keyof SynthPatch['master']>(
    key: K,
    val: SynthPatch['master'][K]
  ) => onPatchChange({ ...patch, master: { ...patch.master, [key]: val } });

  return (
    <div className="flex-1 overflow-auto thin-scroll px-5 py-6">
      <div className="max-w-[1360px] mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* 1. ACID BASS */}
        <section className="bg-[#121216] border border-white/8 p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Acid Bass</h2>
            <div className="flex items-center gap-1">
              {(['sawtooth', 'square'] as const).map((wf) => (
                <button
                  key={wf}
                  type="button"
                  onClick={() => updateBass('waveform', wf)}
                  className={`px-2.5 py-1 text-xs cursor-pointer transition-colors ${
                    patch.bass.waveform === wf
                      ? 'bg-[#f2eee6] text-[#0b0b0d] font-medium'
                      : 'text-[#f2eee6]/55 hover:text-[#f2eee6]'
                  }`}
                >
                  {wf === 'sawtooth' ? 'Saw' : 'Square'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-y-5 gap-x-2">
            <Knob
              label="Cutoff"
              value={patch.bass.cutoff}
              min={120}
              max={6000}
              step={10}
              defaultValue={780}
              accentColor={pal.bass}
              format={formatHz}
              onChange={(v) => updateBass('cutoff', v)}
            />
            <Knob
              label="Resonance"
              value={patch.bass.resonance}
              min={1}
              max={24}
              step={0.1}
              defaultValue={12.5}
              accentColor={pal.bass}
              format={(v) => v.toFixed(1)}
              onChange={(v) => updateBass('resonance', v)}
            />
            <Knob
              label="Env Mod"
              value={patch.bass.envMod}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.78}
              accentColor={pal.bass}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateBass('envMod', v)}
            />
            <Knob
              label="Decay"
              value={patch.bass.decay}
              min={0.08}
              max={0.7}
              step={0.01}
              defaultValue={0.24}
              accentColor={pal.bass}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updateBass('decay', v)}
            />
            <Knob
              label="Drive"
              value={patch.bass.drive}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.36}
              accentColor={pal.bass}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateBass('drive', v)}
            />
            <Knob
              label="Level"
              value={patch.bass.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.86}
              accentColor={pal.bass}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateBass('level', v)}
            />
          </div>
        </section>

        {/* 2. LEAD */}
        <section className="bg-[#121216] border border-white/8 p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Lead</h2>
            <div className="flex items-center gap-1">
              {(['triangle', 'sawtooth', 'square'] as const).map((wf) => (
                <button
                  key={wf}
                  type="button"
                  onClick={() => updateLead('waveform', wf)}
                  className={`px-2 py-1 text-xs cursor-pointer transition-colors ${
                    patch.lead.waveform === wf
                      ? 'bg-[#f2eee6] text-[#0b0b0d] font-medium'
                      : 'text-[#f2eee6]/55 hover:text-[#f2eee6]'
                  }`}
                >
                  {wf === 'triangle' ? 'Tri' : wf === 'sawtooth' ? 'Saw' : 'Sq'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-y-5 gap-x-2">
            <Knob
              label="Cutoff"
              value={patch.lead.cutoff}
              min={250}
              max={8000}
              step={10}
              defaultValue={2400}
              accentColor={pal.lead}
              format={formatHz}
              onChange={(v) => updateLead('cutoff', v)}
            />
            <Knob
              label="Resonance"
              value={patch.lead.resonance}
              min={0.5}
              max={14}
              step={0.1}
              defaultValue={4.5}
              accentColor={pal.lead}
              format={(v) => v.toFixed(1)}
              onChange={(v) => updateLead('resonance', v)}
            />
            <Knob
              label="Detune"
              value={patch.lead.detune}
              min={0}
              max={35}
              step={0.5}
              defaultValue={12}
              accentColor={pal.lead}
              format={(v) => `${v.toFixed(0)} ct`}
              onChange={(v) => updateLead('detune', v)}
            />
            <Knob
              label="Decay"
              value={patch.lead.decay}
              min={0.08}
              max={0.9}
              step={0.01}
              defaultValue={0.28}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updateLead('decay', v)}
            />
            <Knob
              label="Delay Send"
              value={patch.lead.delaySend}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.52}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateLead('delaySend', v)}
            />
            <Knob
              label="Level"
              value={patch.lead.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.52}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateLead('level', v)}
            />
          </div>
        </section>

        {/* 3. ARPEGGIATOR */}
        <section className="bg-[#121216] border border-white/8 p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Arpeggiator</h2>
            <div className="flex items-center gap-1">
              {(['up', 'down', 'pingpong', 'random'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateArp('mode', mode)}
                  className={`px-2 py-1 text-xs cursor-pointer transition-colors ${
                    patch.arp.mode === mode
                      ? 'bg-[#f2eee6] text-[#0b0b0d] font-medium'
                      : 'text-[#f2eee6]/55 hover:text-[#f2eee6]'
                  }`}
                >
                  {mode === 'pingpong' ? 'Ping' : mode[0].toUpperCase() + mode.slice(1)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-y-5 gap-x-2">
            <Knob
              label="Cutoff"
              value={patch.arp.cutoff}
              min={400}
              max={9000}
              step={20}
              defaultValue={3200}
              accentColor={pal.arp}
              format={formatHz}
              onChange={(v) => updateArp('cutoff', v)}
            />
            <Knob
              label="Decay"
              value={patch.arp.decay}
              min={0.04}
              max={0.45}
              step={0.01}
              defaultValue={0.14}
              accentColor={pal.arp}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updateArp('decay', v)}
            />
            <Knob
              label="Octaves"
              value={patch.arp.octaves}
              min={1}
              max={3}
              step={1}
              defaultValue={2}
              accentColor={pal.arp}
              format={(v) => `${v} oct`}
              onChange={(v) => updateArp('octaves', Math.round(v))}
            />
            <Knob
              label="Delay Send"
              value={patch.arp.delaySend}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.48}
              accentColor={pal.arp}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateArp('delaySend', v)}
            />
            <Knob
              label="Level"
              value={patch.arp.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.44}
              accentColor={pal.arp}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateArp('level', v)}
            />
          </div>
        </section>

        {/* 4. PAD */}
        <section className="bg-[#121216] border border-white/8 p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Pad &amp; Sidechain</h2>
            <span className="text-xs text-[#f2eee6]/45">7th Chords</span>
          </div>
          <div className="grid grid-cols-3 gap-y-5 gap-x-2">
            <Knob
              label="Cutoff"
              value={patch.pad.cutoff}
              min={250}
              max={4500}
              step={10}
              defaultValue={1150}
              accentColor={pal.pad}
              format={formatHz}
              onChange={(v) => updatePad('cutoff', v)}
            />
            <Knob
              label="Attack"
              value={patch.pad.attack}
              min={0.08}
              max={1.5}
              step={0.01}
              defaultValue={0.35}
              accentColor={pal.pad}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updatePad('attack', v)}
            />
            <Knob
              label="Release"
              value={patch.pad.release}
              min={0.2}
              max={2.2}
              step={0.02}
              defaultValue={0.9}
              accentColor={pal.pad}
              format={(v) => `${v.toFixed(2)} s`}
              onChange={(v) => updatePad('release', v)}
            />
            <Knob
              label="Sidechain"
              value={patch.pad.sidechain}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.65}
              accentColor={pal.pad}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updatePad('sidechain', v)}
            />
            <Knob
              label="Reverb"
              value={patch.pad.reverbSend}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.78}
              accentColor={pal.pad}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updatePad('reverbSend', v)}
            />
            <Knob
              label="Level"
              value={patch.pad.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.42}
              accentColor={pal.pad}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updatePad('level', v)}
            />
          </div>
        </section>

        {/* 5. DRUMS */}
        <section className="bg-[#121216] border border-white/8 p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Drums</h2>
            <span className="text-xs text-[#f2eee6]/45">Analog Synthesis</span>
          </div>
          <div className="grid grid-cols-3 gap-y-5 gap-x-2">
            <Knob
              label="Kick Pitch"
              value={patch.drumParams.kickPitch}
              min={42}
              max={75}
              step={0.5}
              defaultValue={52}
              accentColor={pal.drums}
              format={(v) => `${v.toFixed(0)} Hz`}
              onChange={(v) => updateDrums('kickPitch', v)}
            />
            <Knob
              label="Kick Decay"
              value={patch.drumParams.kickDecay}
              min={0.14}
              max={0.65}
              step={0.01}
              defaultValue={0.36}
              accentColor={pal.drums}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updateDrums('kickDecay', v)}
            />
            <Knob
              label="Hat Decay"
              value={patch.drumParams.hatDecay}
              min={0.025}
              max={0.25}
              step={0.005}
              defaultValue={0.09}
              accentColor={pal.drums}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updateDrums('hatDecay', v)}
            />
            <Knob
              label="Snare Tone"
              value={patch.drumParams.snareTone}
              min={140}
              max={320}
              step={2}
              defaultValue={190}
              accentColor={pal.drums}
              format={(v) => `${v.toFixed(0)} Hz`}
              onChange={(v) => updateDrums('snareTone', v)}
            />
            <Knob
              label="Drive"
              value={patch.drumParams.drive}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.24}
              accentColor={pal.drums}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateDrums('drive', v)}
            />
            <Knob
              label="Level"
              value={patch.drumParams.level}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.88}
              accentColor={pal.drums}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateDrums('level', v)}
            />
          </div>
        </section>

        {/* 6. MASTER & SPACE */}
        <section className="bg-[#121216] border border-white/8 p-5 flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h2 className="font-display text-base font-semibold tracking-tight">Space &amp; Master</h2>
            <span className="text-xs text-[#f2eee6]/45">Glue Bus</span>
          </div>
          <div className="grid grid-cols-3 gap-y-5 gap-x-2">
            <Knob
              label="Swing"
              value={patch.master.swing}
              min={0}
              max={0.45}
              step={0.01}
              defaultValue={0.08}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateMaster('swing', v)}
            />
            <Knob
              label="Delay Time"
              value={patch.master.delayTime}
              min={0.12}
              max={0.65}
              step={0.005}
              defaultValue={0.357}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 1000)} ms`}
              onChange={(v) => updateMaster('delayTime', v)}
            />
            <Knob
              label="Feedback"
              value={patch.master.delayFeedback}
              min={0}
              max={0.76}
              step={0.01}
              defaultValue={0.44}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateMaster('delayFeedback', v)}
            />
            <Knob
              label="Delay Mix"
              value={patch.master.delayMix}
              min={0}
              max={0.8}
              step={0.01}
              defaultValue={0.32}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateMaster('delayMix', v)}
            />
            <Knob
              label="Reverb Mix"
              value={patch.master.reverbMix}
              min={0}
              max={0.8}
              step={0.01}
              defaultValue={0.34}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateMaster('reverbMix', v)}
            />
            <Knob
              label="Master"
              value={patch.master.volume}
              min={0}
              max={1}
              step={0.01}
              defaultValue={0.78}
              accentColor={pal.lead}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => updateMaster('volume', v)}
            />
          </div>
        </section>
      </div>
      <p className="max-w-[1360px] mx-auto text-xs text-[#f2eee6]/45 mt-5">
        Drag any knob up or down · Hold Shift for fine adjustment · Double-click to reset
      </p>
    </div>
  );
}
