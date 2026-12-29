import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCw,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ChromaAudioEngine } from './audio/engine.ts';
import {
  clonePatch,
  evolvePatch,
  FACTORY_PRESETS,
  regenerateAllUnlocked,
  regenerateTrack,
} from './audio/generator.ts';
import { clamp, formatHz } from './audio/theory.ts';
import { ExportView } from './components/ExportView.tsx';
import { SequencerView } from './components/SequencerView.tsx';
import { StripeCanvas } from './components/StripeCanvas.tsx';
import { SynthView } from './components/SynthView.tsx';
import {
  NOTE_NAMES,
  PALETTES,
  SCALE_DEFINITIONS,
  VISUAL_MODE_LABELS,
  type AppView,
  type PaletteId,
  type ScaleId,
  type SynthPatch,
  type TrackKey,
  type VisualMode,
} from './types/music.ts';

const STORAGE_KEY = 'chromastripe_user_presets_v1';
const NAV_ITEMS: { id: AppView; label: string }[] = [
  { id: 'canvas', label: 'Canvas' },
  { id: 'sequencer', label: 'Sequencer' },
  { id: 'synth', label: 'Synth' },
  { id: 'export', label: 'Export' },
];

const VISUAL_MODES: VisualMode[] = ['cards', 'moire', 'film', 'tunnel'];
const PALETTE_IDS: PaletteId[] = ['synchromy', 'acidPrint', 'noir', 'kinoCobalt'];
const TRACK_KEYS: { key: TrackKey; label: string }[] = [
  { key: 'pad', label: 'Pad' },
  { key: 'bass', label: 'Bass' },
  { key: 'drums', label: 'Drums' },
  { key: 'lead', label: 'Lead' },
  { key: 'arp', label: 'Arp' },
];

function loadSavedPresets(): SynthPatch[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [patch, setPatch] = useState<SynthPatch>(() => clonePatch(FACTORY_PRESETS[0]));
  const [userPresets, setUserPresets] = useState<SynthPatch[]>(() => loadSavedPresets());
  const [view, setView] = useState<AppView>('canvas');
  const [playing, setPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [currentBar, setCurrentBar] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [xyReadout, setXyReadout] = useState<{ active: boolean; cutoffHz: number; res: number }>({
    active: false,
    cutoffHz: 780,
    res: 12.5,
  });

  const engineRef = useRef<ChromaAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new ChromaAudioEngine(patch);
  }
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootContainerRef = useRef<HTMLDivElement | null>(null);
  const patchRef = useRef<SynthPatch>(patch);
  patchRef.current = patch;

  const factoryIds = useMemo(() => new Set(FACTORY_PRESETS.map((p) => p.id)), []);
  const allPresets = useMemo(() => [...FACTORY_PRESETS, ...userPresets], [userPresets]);

  // Keep audio engine synced with latest patch parameters
  useEffect(() => {
    engineRef.current?.updatePatch(patch);
  }, [patch]);

  // Wire scheduler callbacks once
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setCallbacks(
      (step, bar) => {
        setCurrentStep(step);
        setCurrentBar(bar);
      },
      () => {
        setPatch((prev) => evolvePatch(prev));
      }
    );
    return () => {
      engine.dispose();
    };
  }, []);

  const togglePlay = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (playing) {
      engine.stop();
      setPlaying(false);
    } else {
      await engine.start();
      setPlaying(true);
    }
  }, [playing]);

  const handleRegenerateAll = useCallback(() => {
    setPatch((prev) => regenerateAllUnlocked(prev));
  }, []);

  const handleRegenerateTrack = useCallback((track: TrackKey) => {
    setPatch((prev) => regenerateTrack(prev, track));
  }, []);

  const handleToggleTrackMute = useCallback((track: TrackKey) => {
    setPatch((prev) => ({
      ...prev,
      muted: { ...prev.muted, [track]: !prev.muted[track] },
    }));
  }, []);

  const handleLoadPreset = useCallback((preset: SynthPatch) => {
    setPatch(clonePatch(preset));
  }, []);

  const handleSavePreset = useCallback(
    (name: string) => {
      const saved: SynthPatch = {
        ...clonePatch(patchRef.current),
        id: `user-${Date.now()}`,
        name,
      };
      setUserPresets((prev) => {
        const next = [saved, ...prev];
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      setPatch(saved);
    },
    []
  );

  const handleDeletePreset = useCallback((id: string) => {
    setUserPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleRecord = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isRecording) {
      const blob = engine.stopLiveRecording();
      setIsRecording(false);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `chromastripe-live-${Date.now()}.wav`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
    } else {
      engine.startLiveRecording();
      setIsRecording(true);
    }
  }, [isRecording]);

  const handleCapturePng = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `chromastripe-frame-${patchRef.current.visualMode}-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement && rootContainerRef.current) {
      void rootContainerRef.current.requestFullscreen?.().catch(() => {});
    } else if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRegenerateAll();
      } else if (e.key === 'e' || e.key === 'E') {
        setPatch((prev) => ({ ...prev, autoEvolve: !prev.autoEvolve }));
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        const mode = VISUAL_MODES[Number(e.key) - 1];
        if (mode) setPatch((prev) => ({ ...prev, visualMode: mode }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRegenerateAll, toggleFullscreen, togglePlay]);

  const handleDensityWheel = useCallback((delta: number) => {
    setPatch((prev) => ({
      ...prev,
      density: clamp(Number((prev.density + delta).toFixed(2)), 0.2, 1.0),
    }));
  }, []);

  const pal = PALETTES[patch.palette];
  const engine = engineRef.current!;

  return (
    <div
      ref={rootContainerRef}
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#0b0b0d] text-[#f2eee6]"
    >
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="h-14 shrink-0 px-5 border-b border-white/10 bg-[#0b0b0d] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => setView('canvas')}
          className="font-display text-lg font-semibold tracking-tight text-[#f2eee6] whitespace-nowrap shrink-0 cursor-pointer"
        >
          ChromaStripe
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav className="flex items-center gap-6 overflow-x-auto no-scrollbar">
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#f2eee6] border-[#f4c430]'
                    : 'text-[#f2eee6]/55 border-transparent hover:text-[#f2eee6]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={() => void togglePlay()}
          className={`px-4 py-2 text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            playing
              ? 'bg-[#e6392e] text-[#f2eee6] hover:brightness-110'
              : 'bg-[#f2eee6] text-[#0b0b0d] hover:bg-[#f4c430]'
          }`}
        >
          {playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
          {playing ? 'Stop' : 'Play'}
        </button>
      </header>

      {/* Main workspace area */}
      <main className="flex-1 min-h-0 flex flex-col relative">
        {view === 'canvas' && (
          <div className="flex-1 min-h-0 relative bg-[#0b0b0d]">
            <StripeCanvas
              engine={engine}
              patch={patch}
              onCanvasReady={(el) => {
                canvasRef.current = el;
              }}
              onXYChange={(info) =>
                setXyReadout({ active: info.active, cutoffHz: info.cutoffHz, res: info.res })
              }
              onDensityWheel={handleDensityWheel}
            />

            {/* Minimal interactive hint overlay when paused */}
            {!playing && !xyReadout.active && (
              <div className="pointer-events-none absolute bottom-5 left-5 bg-[#0b0b0d]/80 px-3 py-1.5 text-xs text-[#f2eee6]/80 border border-white/10">
                Click to trigger pulse · Drag to sweep cutoff &amp; resonance · Double-click to invert · Space to play
              </div>
            )}

            {/* Live bar & step indicator in top-right corner of canvas when playing */}
            {playing && (
              <div className="pointer-events-none absolute top-4 right-4 bg-[#0b0b0d]/78 px-3 py-1 text-xs font-mono-tabular text-[#f2eee6]/88 border border-white/10">
                {patch.name} · Bar {currentBar + 1} · Step {currentStep + 1}
              </div>
            )}
          </div>
        )}

        {view !== 'canvas' && (
          <>
            {/* Compact live optical preview strip so stripes stay reactive across all views */}
            <div className="h-24 shrink-0 border-b border-white/10 relative">
              <StripeCanvas
                engine={engine}
                patch={patch}
                compact
                onCanvasReady={(el) => {
                  canvasRef.current = el;
                }}
              />
            </div>

            {view === 'sequencer' && (
              <SequencerView
                patch={patch}
                currentStep={currentStep}
                playing={playing}
                onPatchChange={setPatch}
                onRegenerateTrack={handleRegenerateTrack}
              />
            )}

            {view === 'synth' && (
              <SynthView patch={patch} onPatchChange={setPatch} />
            )}

            {view === 'export' && (
              <ExportView
                engine={engine}
                patch={patch}
                presets={allPresets}
                factoryIds={factoryIds}
                isRecording={isRecording}
                onToggleRecord={handleToggleRecord}
                onLoadPreset={handleLoadPreset}
                onSavePreset={handleSavePreset}
                onDeletePreset={handleDeletePreset}
                onCapturePng={handleCapturePng}
              />
            )}
          </>
        )}
      </main>

      {/* Bottom tactile performance & choreography dock */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0e0e11] px-4 py-2.5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          {/* Left group: Tempo, Key/Scale, Preset quick cycle, Evolve & Regenerate */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* BPM */}
            <div className="flex items-center gap-1 border border-white/12 bg-[#141418]">
              <button
                type="button"
                aria-label="Decrease BPM"
                onClick={() => setPatch((p) => ({ ...p, bpm: clamp(p.bpm - 2, 60, 180) }))}
                className="px-2 py-1 text-xs text-[#f2eee6]/70 hover:text-[#f2eee6] cursor-pointer"
              >
                -
              </button>
              <span className="text-xs font-mono-tabular px-1.5 whitespace-nowrap">
                {patch.bpm} BPM
              </span>
              <button
                type="button"
                aria-label="Increase BPM"
                onClick={() => setPatch((p) => ({ ...p, bpm: clamp(p.bpm + 2, 60, 180) }))}
                className="px-2 py-1 text-xs text-[#f2eee6]/70 hover:text-[#f2eee6] cursor-pointer"
              >
                +
              </button>
            </div>

            {/* Root & Scale */}
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Root note"
                value={patch.root}
                onChange={(e) => setPatch((p) => ({ ...p, root: Number(e.target.value) }))}
                className="bg-[#141418] border border-white/12 px-2 py-1 text-xs font-mono-tabular text-[#f2eee6] cursor-pointer"
              >
                {NOTE_NAMES.map((n, idx) => (
                  <option key={n} value={idx}>
                    {n}
                  </option>
                ))}
              </select>
              <select
                aria-label="Musical scale"
                value={patch.scale}
                onChange={(e) => setPatch((p) => ({ ...p, scale: e.target.value as ScaleId }))}
                className="bg-[#141418] border border-white/12 px-2 py-1 text-xs text-[#f2eee6] cursor-pointer"
              >
                {(Object.keys(SCALE_DEFINITIONS) as ScaleId[]).map((s) => (
                  <option key={s} value={s}>
                    {SCALE_DEFINITIONS[s].label}
                  </option>
                ))}
              </select>
            </div>

            {/* Quick preset switch */}
            <select
              aria-label="Select preset"
              value={patch.id}
              onChange={(e) => {
                const found = allPresets.find((p) => p.id === e.target.value);
                if (found) handleLoadPreset(found);
              }}
              className="bg-[#141418] border border-white/12 px-2 py-1 text-xs text-[#f2eee6] cursor-pointer max-w-[148px]"
            >
              {allPresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Evolve toggle & Regenerate */}
            <button
              type="button"
              onClick={() => setPatch((p) => ({ ...p, autoEvolve: !p.autoEvolve }))}
              className={`px-2.5 py-1 text-xs border flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                patch.autoEvolve
                  ? 'border-[#f4c430] text-[#f4c430] bg-[#f4c430]/10'
                  : 'border-white/12 text-[#f2eee6]/60 hover:text-[#f2eee6]'
              }`}
              title="Automatically mutate unlocked tracks every few bars (E)"
            >
              <Shuffle className="w-3 h-3" />
              Evolve
            </button>

            <button
              type="button"
              onClick={handleRegenerateAll}
              className="px-2.5 py-1 text-xs border border-white/12 text-[#f2eee6]/80 hover:border-[#f2eee6] hover:text-[#f2eee6] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Generate fresh patterns for unlocked tracks (R)"
            >
              <RotateCw className="w-3 h-3" />
              Regenerate
            </button>
          </div>

          {/* Center group: Quick track mutes */}
          <div className="hidden xl:flex items-center gap-1">
            {TRACK_KEYS.map(({ key, label }) => {
              const isMuted = patch.muted[key];
              const color = pal[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleToggleTrackMute(key)}
                  className={`px-2.5 py-1 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
                    isMuted
                      ? 'border-white/8 text-[#f2eee6]/32 bg-transparent'
                      : 'border-white/16 text-[#f2eee6] bg-[#141418] hover:border-white/35'
                  }`}
                >
                  <span
                    className="w-2 h-2 inline-block shrink-0"
                    style={{ backgroundColor: isMuted ? 'rgba(242,238,230,0.18)' : color }}
                  />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Right group: Visual choreography mode, palette swatches, density, master volume, fullscreen */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Choreography mode selector */}
            <div className="flex items-center bg-[#141418] border border-white/12 p-0.5">
              {VISUAL_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPatch((p) => ({ ...p, visualMode: m }))}
                  className={`px-2 py-0.5 text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    patch.visualMode === m
                      ? 'bg-[#f2eee6] text-[#0b0b0d] font-medium'
                      : 'text-[#f2eee6]/58 hover:text-[#f2eee6]'
                  }`}
                >
                  {VISUAL_MODE_LABELS[m]}
                </button>
              ))}
            </div>

            {/* Optical film palettes */}
            <div className="flex items-center gap-1" role="group" aria-label="Color palette">
              {PALETTE_IDS.map((pid) => {
                const candidate = PALETTES[pid];
                const active = patch.palette === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    title={candidate.name}
                    aria-label={candidate.name}
                    onClick={() => setPatch((p) => ({ ...p, palette: pid }))}
                    className={`w-6 h-5 flex overflow-hidden cursor-pointer border transition-transform ${
                      active ? 'border-[#f2eee6] scale-105' : 'border-white/15 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <span className="flex-1" style={{ backgroundColor: candidate.bass }} />
                    <span className="flex-1" style={{ backgroundColor: candidate.lead }} />
                    <span className="flex-1" style={{ backgroundColor: candidate.arp }} />
                  </button>
                );
              })}
            </div>

            {/* Stripe density slider */}
            <label className="hidden sm:flex items-center gap-2 text-xs text-[#f2eee6]/60 whitespace-nowrap">
              <span>Density</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.02}
                value={patch.density}
                onChange={(e) => setPatch((p) => ({ ...p, density: Number(e.target.value) }))}
                className="stripe-slider w-16"
              />
            </label>

            {/* Master volume */}
            <label className="flex items-center gap-1.5 text-xs text-[#f2eee6]/60 whitespace-nowrap">
              {patch.master.volume <= 0.01 ? (
                <VolumeX className="w-3.5 h-3.5 text-[#f2eee6]/45" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#f2eee6]/75" />
              )}
              <input
                type="range"
                aria-label="Master volume"
                min={0}
                max={1}
                step={0.01}
                value={patch.master.volume}
                onChange={(e) =>
                  setPatch((p) => ({
                    ...p,
                    master: { ...p.master, volume: Number(e.target.value) },
                  }))
                }
                className="stripe-slider w-16"
              />
            </label>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle fullscreen (F)"
              aria-label="Toggle fullscreen"
              className="p-1.5 text-[#f2eee6]/65 hover:text-[#f2eee6] border border-white/12 bg-[#141418] cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
        {xyReadout.active && (
          <div className="sr-only" aria-live="polite">
            Filter cutoff {formatHz(xyReadout.cutoffHz)}, resonance {xyReadout.res.toFixed(1)}
          </div>
        )}
      </footer>
    </div>
  );
}
