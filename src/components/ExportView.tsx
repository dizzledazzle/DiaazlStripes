import { useState } from 'react';
import { Disc, Download, FileAudio, Image as ImageIcon, Music, Save, Trash2 } from 'lucide-react';
import type { ChromaAudioEngine } from '../audio/engine.ts';
import { exportPatchToMidi } from '../audio/midi.ts';
import { NOTE_NAMES, SCALE_DEFINITIONS, type SynthPatch } from '../types/music.ts';

interface ExportViewProps {
  engine: ChromaAudioEngine;
  patch: SynthPatch;
  presets: SynthPatch[];
  factoryIds: Set<string>;
  isRecording: boolean;
  onToggleRecord: () => void;
  onLoadPreset: (preset: SynthPatch) => void;
  onSavePreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onCapturePng: () => void;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function ExportView({
  engine,
  patch,
  presets,
  factoryIds,
  isRecording,
  onToggleRecord,
  onLoadPreset,
  onSavePreset,
  onDeletePreset,
  onCapturePng,
}: ExportViewProps) {
  const [bars, setBars] = useState<4 | 8>(4);
  const [rendering, setRendering] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [presetName, setPresetName] = useState('');

  const slug = patch.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chromastripe';

  const handleRenderWav = async () => {
    setRendering(true);
    setStatusNote(null);
    try {
      const blob = await engine.renderOfflineWav(bars);
      triggerDownload(blob, `${slug}-${patch.bpm}bpm-${bars}bars.wav`);
      setStatusNote(`Exported ${bars}-bar stereo WAV (${Math.round(blob.size / 1024)} KB).`);
    } catch {
      setStatusNote('Could not render WAV loop. Please try again.');
    } finally {
      setRendering(false);
    }
  };

  const handleExportMidi = () => {
    const blob = exportPatchToMidi(patch, bars);
    triggerDownload(blob, `${slug}-${patch.bpm}bpm-${bars}bars.mid`);
    setStatusNote(`Exported ${bars}-bar multi-track MIDI (5 instruments).`);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = presetName.trim() || `${NOTE_NAMES[patch.root]} ${SCALE_DEFINITIONS[patch.scale].label}`;
    onSavePreset(cleaned);
    setPresetName('');
    setStatusNote(`Saved preset "${cleaned}".`);
  };

  return (
    <div className="flex-1 overflow-auto thin-scroll px-5 py-6">
      <div className="max-w-[1160px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Export actions */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="border-b border-white/10 pb-4 flex items-end justify-between gap-4 flex-wrap">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight">Export Session</h2>
              <p className="text-sm text-[#f2eee6]/55 mt-1">
                {patch.bpm} BPM · {NOTE_NAMES[patch.root]} {SCALE_DEFINITIONS[patch.scale].label} · 16-bit 44.1 kHz
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#141418] p-1 border border-white/8">
              {([4, 8] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBars(b)}
                  className={`px-3 py-1 text-xs font-mono-tabular cursor-pointer transition-colors ${
                    bars === b
                      ? 'bg-[#f2eee6] text-[#0b0b0d] font-medium'
                      : 'text-[#f2eee6]/60 hover:text-[#f2eee6]'
                  }`}
                >
                  {b} bars
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col divide-y divide-white/8 border border-white/8 bg-[#121216]">
            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <FileAudio className="w-5 h-5 text-[#f4c430] shrink-0" />
                <div>
                  <div className="text-sm font-medium">Render Stereo WAV Loop</div>
                  <div className="text-xs text-[#f2eee6]/52 mt-0.5">
                    Offline bounce with full reverb and ping-pong delay tail
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={rendering}
                onClick={() => void handleRenderWav()}
                className="px-4 py-2 bg-[#f2eee6] text-[#0b0b0d] text-xs font-medium hover:bg-[#f4c430] transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {rendering ? 'Rendering...' : 'Download WAV'}
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <Music className="w-5 h-5 text-[#1d9a6c] shrink-0" />
                <div>
                  <div className="text-sm font-medium">Multi-Track MIDI File</div>
                  <div className="text-xs text-[#f2eee6]/52 mt-0.5">
                    Separate tracks for Bass, Lead, Arp, Pad, and Drums (Channel 10)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportMidi}
                className="px-4 py-2 border border-white/20 text-[#f2eee6] text-xs font-medium hover:border-[#f2eee6] transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                Download MIDI
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <Disc className={`w-5 h-5 shrink-0 ${isRecording ? 'text-[#e6392e]' : 'text-[#f2eee6]/70'}`} />
                <div>
                  <div className="text-sm font-medium">Live Performance Recorder</div>
                  <div className="text-xs text-[#f2eee6]/52 mt-0.5">
                    {isRecording
                      ? 'Recording live output — click Stop to save WAV'
                      : 'Capture live knob sweeps, auto-evolve drift, and canvas taps'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleRecord}
                className={`px-4 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isRecording
                    ? 'bg-[#e6392e] text-[#f2eee6] hover:brightness-110'
                    : 'border border-white/20 text-[#f2eee6] hover:border-[#e6392e]'
                }`}
              >
                {isRecording ? 'Stop & Save' : 'Start Recording'}
              </button>
            </div>

            <div className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <ImageIcon className="w-5 h-5 text-[#1f5fa8] shrink-0" />
                <div>
                  <div className="text-sm font-medium">Optical Stripe Snapshot</div>
                  <div className="text-xs text-[#f2eee6]/52 mt-0.5">
                    Save the current live frame as a high-resolution PNG artwork
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onCapturePng();
                  setStatusNote('Saved optical frame PNG.');
                }}
                className="px-4 py-2 border border-white/20 text-[#f2eee6] text-xs font-medium hover:border-[#f2eee6] transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2"
              >
                <Download className="w-3.5 h-3.5" />
                Save PNG
              </button>
            </div>
          </div>

          {statusNote && (
            <p className="text-xs font-mono-tabular text-[#f4c430]">{statusNote}</p>
          )}
        </section>

        {/* Preset library */}
        <section className="lg:col-span-5 flex flex-col gap-5">
          <div className="border-b border-white/10 pb-4">
            <h2 className="font-display text-xl font-semibold tracking-tight">Patch Library</h2>
            <p className="text-sm text-[#f2eee6]/55 mt-1">
              Factory presets and patches saved in this browser
            </p>
          </div>

          <form onSubmit={handleSave} className="flex items-center gap-2">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Name current patch..."
              className="flex-1 bg-[#141418] border border-white/12 px-3 py-2 text-sm text-[#f2eee6] placeholder:text-[#f2eee6]/35 focus:border-[#f4c430] focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-[#f2eee6] text-[#0b0b0d] text-xs font-medium hover:bg-[#f4c430] transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              Save
            </button>
          </form>

          <div className="flex flex-col divide-y divide-white/8 border border-white/8 bg-[#121216]">
            {presets.map((p) => {
              const isFactory = factoryIds.has(p.id);
              const isCurrent = p.id === patch.id;
              return (
                <div
                  key={p.id}
                  className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                    isCurrent ? 'bg-white/6' : 'hover:bg-white/4'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onLoadPreset(p)}
                    className="flex-1 text-left cursor-pointer min-w-0"
                  >
                    <div className="text-sm font-medium truncate text-[#f2eee6]">{p.name}</div>
                    <div className="text-xs font-mono-tabular text-[#f2eee6]/48 mt-0.5">
                      {p.bpm} BPM · {NOTE_NAMES[p.root]} {SCALE_DEFINITIONS[p.scale].label} · {p.visualMode}
                    </div>
                  </button>
                  {!isFactory && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(p.id)}
                      aria-label={`Delete preset ${p.name}`}
                      className="p-1.5 text-[#f2eee6]/45 hover:text-[#e6392e] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
