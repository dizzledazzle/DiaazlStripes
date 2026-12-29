import { Lock, RotateCw, Unlock, Volume2, VolumeX } from 'lucide-react';
import { SCALE_DEFINITIONS, type DrumSubTrack, type SynthPatch, type TrackKey } from '../types/music.ts';
import { degreeToMidi, midiToNoteName } from '../audio/theory.ts';

interface SequencerViewProps {
  patch: SynthPatch;
  currentStep: number;
  playing: boolean;
  onPatchChange: (next: SynthPatch) => void;
  onRegenerateTrack: (track: TrackKey) => void;
}

const DRUM_LABELS: { key: DrumSubTrack; label: string }[] = [
  { key: 'kick', label: 'Kick' },
  { key: 'snare', label: 'Snare' },
  { key: 'clap', label: 'Clap' },
  { key: 'hat', label: 'Hat' },
];

export function SequencerView({
  patch,
  currentStep,
  playing,
  onPatchChange,
  onRegenerateTrack,
}: SequencerViewProps) {
  const scaleLen = SCALE_DEFINITIONS[patch.scale].intervals.length;

  const toggleMute = (track: TrackKey) => {
    onPatchChange({
      ...patch,
      muted: { ...patch.muted, [track]: !patch.muted[track] },
    });
  };

  const toggleLock = (track: TrackKey) => {
    onPatchChange({
      ...patch,
      locked: { ...patch.locked, [track]: !patch.locked[track] },
    });
  };

  const toggleBassStep = (idx: number) => {
    const next = patch.bassSteps.map((s, i) => (i === idx ? { ...s, active: !s.active } : s));
    onPatchChange({ ...patch, bassSteps: next });
  };

  const cycleBassDegree = (idx: number, delta: number) => {
    const next = patch.bassSteps.map((s, i) => {
      if (i !== idx) return s;
      const d = (s.degree + delta + scaleLen) % scaleLen;
      return { ...s, degree: d, active: true };
    });
    onPatchChange({ ...patch, bassSteps: next });
  };

  const toggleBassFlag = (idx: number, flag: 'accent' | 'slide') => {
    const next = patch.bassSteps.map((s, i) =>
      i === idx ? { ...s, [flag]: !s[flag], active: true } : s
    );
    onPatchChange({ ...patch, bassSteps: next });
  };

  const toggleLeadStep = (idx: number) => {
    const next = patch.leadSteps.map((s, i) => (i === idx ? { ...s, active: !s.active } : s));
    onPatchChange({ ...patch, leadSteps: next });
  };

  const cycleLeadDegree = (idx: number) => {
    const next = patch.leadSteps.map((s, i) =>
      i === idx ? { ...s, degree: (s.degree + 1) % scaleLen, active: true } : s
    );
    onPatchChange({ ...patch, leadSteps: next });
  };

  const toggleArpStep = (idx: number) => {
    const next = patch.arpSteps.map((s, i) => (i === idx ? { ...s, active: !s.active } : s));
    onPatchChange({ ...patch, arpSteps: next });
  };

  const cycleArpDegree = (idx: number) => {
    const next = patch.arpSteps.map((s, i) =>
      i === idx ? { ...s, degree: (s.degree + 1) % scaleLen, active: true } : s
    );
    onPatchChange({ ...patch, arpSteps: next });
  };

  const togglePadStep = (idx: number) => {
    const next = patch.padSteps.map((s, i) => (i === idx ? { ...s, active: !s.active } : s));
    onPatchChange({ ...patch, padSteps: next });
  };

  const cyclePadDegree = (idx: number) => {
    const next = patch.padSteps.map((s, i) =>
      i === idx ? { ...s, degree: (s.degree + 1) % scaleLen, active: true } : s
    );
    onPatchChange({ ...patch, padSteps: next });
  };

  const toggleDrumStep = (sub: DrumSubTrack, idx: number) => {
    const nextArr = [...patch.drums[sub]];
    nextArr[idx] = !nextArr[idx];
    onPatchChange({
      ...patch,
      drums: { ...patch.drums, [sub]: nextArr },
    });
  };

  const TrackHeader = ({ track, title }: { track: TrackKey; title: string }) => {
    const isMuted = patch.muted[track];
    const isLocked = patch.locked[track];
    return (
      <div className="flex items-center justify-between gap-2 w-40 shrink-0 pr-3">
        <span className={`text-sm font-medium ${isMuted ? 'text-[#f2eee6]/40' : 'text-[#f2eee6]'}`}>
          {title}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleMute(track)}
            title={isMuted ? 'Unmute track' : 'Mute track'}
            aria-label={isMuted ? `Unmute ${title}` : `Mute ${title}`}
            className={`p-1.5 transition-colors cursor-pointer ${
              isMuted
                ? 'text-[#e6392e] bg-[#e6392e]/12'
                : 'text-[#f2eee6]/55 hover:text-[#f2eee6] hover:bg-white/6'
            }`}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => toggleLock(track)}
            title={isLocked ? 'Unlock from auto-evolve' : 'Lock during auto-evolve'}
            aria-label={isLocked ? `Unlock ${title}` : `Lock ${title}`}
            className={`p-1.5 transition-colors cursor-pointer ${
              isLocked
                ? 'text-[#f4c430] bg-[#f4c430]/12'
                : 'text-[#f2eee6]/55 hover:text-[#f2eee6] hover:bg-white/6'
            }`}
          >
            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onRegenerateTrack(track)}
            title={`Randomize ${title} pattern`}
            aria-label={`Randomize ${title} pattern`}
            className="p-1.5 text-[#f2eee6]/55 hover:text-[#f2eee6] hover:bg-white/6 transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-auto thin-scroll px-5 py-5">
      <div className="max-w-[1360px] mx-auto flex flex-col gap-6">
        {/* Step ruler */}
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[880px] flex flex-col gap-5">
            <div className="flex items-center">
              <div className="w-40 shrink-0 pr-3 text-xs text-[#f2eee6]/45">
                Step · 16th Grid
              </div>
              <div className="grid grid-cols-16 gap-1.5 flex-1">
                {Array.from({ length: 16 }).map((_, i) => {
                  const isNow = playing && currentStep === i;
                  const isBeat = i % 4 === 0;
                  return (
                    <div
                      key={i}
                      className={`text-center text-[11px] font-mono-tabular py-0.5 transition-colors ${
                        isNow
                          ? 'text-[#0b0b0d] bg-[#f4c430] font-medium'
                          : isBeat
                            ? 'text-[#f2eee6]/90 border-b border-[#f2eee6]/30'
                            : 'text-[#f2eee6]/38'
                      }`}
                    >
                      {i + 1}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* BASS — Note + Accent + Slide */}
            <div className="border-t border-white/8 pt-4 flex items-start">
              <TrackHeader track="bass" title="Acid Bass" />
              <div className="grid grid-cols-16 gap-1.5 flex-1">
                {patch.bassSteps.map((step, i) => {
                  const isNow = playing && currentStep === i;
                  const midi = degreeToMidi(patch.root, patch.scale, step.degree, step.octave, 2);
                  const label = midiToNoteName(midi);
                  return (
                    <div key={i} className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => toggleBassStep(i)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          cycleBassDegree(i, 1);
                        }}
                        className={`h-11 text-[11px] font-mono-tabular border transition-colors cursor-pointer flex items-center justify-center ${
                          step.active
                            ? 'bg-[#e6392e] text-[#f2eee6] border-[#e6392e] hover:brightness-110'
                            : 'bg-[#141418] text-[#f2eee6]/35 border-white/8 hover:border-white/25'
                        } ${isNow ? 'ring-1 ring-[#f4c430] ring-offset-1 ring-offset-[#0b0b0d]' : ''}`}
                        title="Click to toggle step · right-click to shift pitch"
                      >
                        {step.active ? label : '—'}
                      </button>
                      <div className="flex gap-0.5">
                        <button
                          type="button"
                          onClick={() => cycleBassDegree(i, 1)}
                          className="flex-1 text-[9.5px] font-mono-tabular py-0.5 bg-[#141418] text-[#f2eee6]/55 hover:text-[#f2eee6] hover:bg-white/10 cursor-pointer"
                          title="Next scale note"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBassFlag(i, 'accent')}
                          className={`flex-1 text-[9.5px] font-mono-tabular py-0.5 transition-colors cursor-pointer ${
                            step.accent
                              ? 'bg-[#f4c430] text-[#0b0b0d] font-medium'
                              : 'bg-[#141418] text-[#f2eee6]/45 hover:text-[#f2eee6]'
                          }`}
                          title="Accent"
                        >
                          A
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleBassFlag(i, 'slide')}
                          className={`flex-1 text-[9.5px] font-mono-tabular py-0.5 transition-colors cursor-pointer ${
                            step.slide
                              ? 'bg-[#1d9a6c] text-[#f2eee6] font-medium'
                              : 'bg-[#141418] text-[#f2eee6]/45 hover:text-[#f2eee6]'
                          }`}
                          title="Slide"
                        >
                          S
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* LEAD */}
            <div className="border-t border-white/8 pt-4 flex items-center">
              <TrackHeader track="lead" title="Lead" />
              <div className="grid grid-cols-16 gap-1.5 flex-1">
                {patch.leadSteps.map((step, i) => {
                  const isNow = playing && currentStep === i;
                  const midi = degreeToMidi(patch.root, patch.scale, step.degree, step.octave, 4);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleLeadStep(i)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        cycleLeadDegree(i);
                      }}
                      title="Click to toggle · right-click to change note"
                      className={`h-9 text-[11px] font-mono-tabular border transition-colors cursor-pointer ${
                        step.active
                          ? 'bg-[#f4c430] text-[#0b0b0d] border-[#f4c430] font-medium'
                          : 'bg-[#141418] text-[#f2eee6]/30 border-white/8 hover:border-white/25'
                      } ${isNow ? 'ring-1 ring-[#f2eee6] ring-offset-1 ring-offset-[#0b0b0d]' : ''}`}
                    >
                      {step.active ? midiToNoteName(midi) : '—'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ARP */}
            <div className="border-t border-white/8 pt-4 flex items-center">
              <TrackHeader track="arp" title="Arpeggiator" />
              <div className="grid grid-cols-16 gap-1.5 flex-1">
                {patch.arpSteps.map((step, i) => {
                  const isNow = playing && currentStep === i;
                  const midi = degreeToMidi(patch.root, patch.scale, step.degree, step.octave, 4);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => toggleArpStep(i)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        cycleArpDegree(i);
                      }}
                      title="Click to toggle · right-click to change note"
                      className={`h-9 text-[11px] font-mono-tabular border transition-colors cursor-pointer ${
                        step.active
                          ? 'bg-[#1d9a6c] text-[#f2eee6] border-[#1d9a6c]'
                          : 'bg-[#141418] text-[#f2eee6]/30 border-white/8 hover:border-white/25'
                      } ${isNow ? 'ring-1 ring-[#f4c430] ring-offset-1 ring-offset-[#0b0b0d]' : ''}`}
                    >
                      {step.active ? midiToNoteName(midi) : '—'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PAD */}
            <div className="border-t border-white/8 pt-4 flex items-center">
              <TrackHeader track="pad" title="Pad Chords" />
              <div className="grid grid-cols-16 gap-1.5 flex-1">
                {patch.padSteps.map((step, i) => {
                  const isNow = playing && currentStep === i;
                  const midi = degreeToMidi(patch.root, patch.scale, step.degree, 0, 3);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => togglePadStep(i)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        cyclePadDegree(i);
                      }}
                      title="Click to toggle chord trigger · right-click to shift chord"
                      className={`h-9 text-[11px] font-mono-tabular border transition-colors cursor-pointer ${
                        step.active
                          ? 'bg-[#1f5fa8] text-[#f2eee6] border-[#1f5fa8]'
                          : 'bg-[#141418] text-[#f2eee6]/25 border-white/8 hover:border-white/25'
                      } ${isNow ? 'ring-1 ring-[#f4c430] ring-offset-1 ring-offset-[#0b0b0d]' : ''}`}
                    >
                      {step.active ? midiToNoteName(midi) : '·'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* DRUMS */}
            <div className="border-t border-white/8 pt-4 flex flex-col gap-2">
              <div className="flex items-center">
                <TrackHeader track="drums" title="Drums" />
                <div className="text-xs text-[#f2eee6]/45">
                  Click cells to toggle percussion hits
                </div>
              </div>
              {DRUM_LABELS.map(({ key, label }) => (
                <div key={key} className="flex items-center">
                  <div className="w-40 shrink-0 pr-3 pl-4 text-xs text-[#f2eee6]/65">
                    {label}
                  </div>
                  <div className="grid grid-cols-16 gap-1.5 flex-1">
                    {patch.drums[key].map((active, i) => {
                      const isNow = playing && currentStep === i;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => toggleDrumStep(key, i)}
                          aria-label={`${label} step ${i + 1}`}
                          className={`h-7 border transition-colors cursor-pointer ${
                            active
                              ? key === 'kick'
                                ? 'bg-[#f2eee6] border-[#f2eee6]'
                                : 'bg-[#f2eee6]/75 border-[#f2eee6]/75'
                              : i % 4 === 0
                                ? 'bg-[#18181d] border-white/12 hover:border-white/28'
                                : 'bg-[#121216] border-white/6 hover:border-white/22'
                          } ${isNow ? 'ring-1 ring-[#f4c430] ring-offset-1 ring-offset-[#0b0b0d]' : ''}`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="text-xs text-[#f2eee6]/48">
          Tip: Right-click any melodic step to step up the active scale. Use A and S beneath Acid Bass for accents and slides.
        </p>
      </div>
    </div>
  );
}
