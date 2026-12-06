import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic,
  Square,
  Send,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Volume2,
} from 'lucide-react';
import type { Dictionary } from '../lib/i18n';

export interface ExecutedToolInfo {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export interface CommandConfirmation {
  transcript: string;
  reply: string;
  executedTools: ExecutedToolInfo[];
  isClarification: boolean;
  audioUrl?: string | null;
}

interface VoiceRecorderCardProps {
  dict: Dictionary;
  isBusy: boolean;
  busyMessage: string;
  errorMessage: string | null;
  confirmation: CommandConfirmation | null;
  onSubmitAudio: (audioBase64: string, mimeType: string, audioUrl: string) => Promise<boolean>;
  onSubmitText: (text: string) => Promise<boolean>;
  onError: (msg: string | null) => void;
}

const QUICK_EXAMPLES = [
  'Ahmed ko 800 ka udhaar, 2 kilo cheeni',
  'Bilal ne 500 wapas diye',
  'Cheeni aur tel ka stock check karein',
  'Aaj ka hisaab batao',
];

const WAVE_BARS = [0.35, 0.7, 0.95, 0.55, 1.0, 0.65, 0.9, 0.5, 0.35];

function getSupportedAudioMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  if (typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined') {
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      resolve(dataUrl.split(',')[1] || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function formatToolSummary(tool: ExecutedToolInfo): string {
  const r = tool.result;
  if (!r?.ok) return `${tool.name}: needs details`;
  switch (tool.name) {
    case 'add_udhaar':
      return `Udhaar added · ${r.customer_name} +Rs ${r.amount_added} (Bal: Rs ${r.new_total_balance})`;
    case 'record_payment':
      return `Payment recorded · ${r.customer_name} -Rs ${r.amount_paid} (Bal: Rs ${r.remaining_balance})`;
    case 'check_stock':
      return tool.args.item === 'all'
        ? `Stock checked (${Array.isArray(r.items) ? r.items.length : 0} items)`
        : `Stock: ${r.item} · ${r.quantity} ${r.unit}${r.is_low ? ' (Low)' : ''}`;
    case 'update_stock':
      return `Stock updated · ${r.item} now ${r.new_quantity} ${r.unit}`;
    case 'get_daily_summary':
      return 'Daily summary checked';
    default:
      return tool.name;
  }
}

export const VoiceRecorderCard: React.FC<VoiceRecorderCardProps> = ({
  dict,
  isBusy,
  busyMessage,
  errorMessage,
  confirmation,
  onSubmitAudio,
  onSubmitText,
  onError,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [audioLevels, setAudioLevels] = useState<number[]>(WAVE_BARS);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastAudioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => {});
      if (lastAudioUrlRef.current) URL.revokeObjectURL(lastAudioUrlRef.current);
    };
  }, []);

  const stopAudioMeter = () => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevels(WAVE_BARS);
  };

  const startRecording = async () => {
    onError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      // Live Web Audio waveform meter
      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 32;
        src.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateWave = () => {
          analyser.getByteFrequencyData(dataArray);
          const next = WAVE_BARS.map((base, idx) => {
            const sample = dataArray[idx % dataArray.length] ?? 0;
            const norm = sample / 255;
            return Math.max(0.25, Math.min(1, base * 0.35 + norm * 0.95));
          });
          setAudioLevels(next);
          rafRef.current = window.requestAnimationFrame(updateWave);
        };
        rafRef.current = window.requestAnimationFrame(updateWave);
      } catch {
        // Fallback to CSS animation if AudioContext unavailable
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stopAudioMeter();
        stream.getTracks().forEach((track) => track.stop());
        const durationMs = Date.now() - recordStartRef.current;
        if (durationMs < 500 || audioChunksRef.current.length === 0) {
          onError(dict.shortAudioErr);
          return;
        }
        const cleanMime = (recorder.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(audioChunksRef.current, { type: cleanMime });
        if (lastAudioUrlRef.current) URL.revokeObjectURL(lastAudioUrlRef.current);
        const audioUrl = URL.createObjectURL(blob);
        lastAudioUrlRef.current = audioUrl;

        const base64 = await blobToBase64(blob);
        await onSubmitAudio(base64, cleanMime, audioUrl);
      };

      recorder.start();
      recordStartRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 250);
    } catch {
      onError(dict.micDeniedErr);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      setIsRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      mediaRecorderRef.current.stop();
    }
  };

  const handleMicToggle = () => {
    if (isBusy) return;
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const handleTextFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || isBusy) return;
    const succeeded = await onSubmitText(trimmed);
    if (succeeded) {
      setTextInput('');
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <section
      aria-label="Voice Ledger Input"
      className="relative overflow-hidden rounded-3xl bg-[#121A33]/80 backdrop-blur-xl border border-white/10 p-5 sm:p-7 shadow-[0_20px_50px_rgba(3,7,18,0.45)]"
    >
      <div className="max-w-2xl mx-auto text-center">
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#F4F7FF] text-balance">
          {dict.heroTitle}
        </h1>
        <p className="mt-1.5 text-sm text-[#94A3B8]">{dict.heroSubtitle}</p>

        {/* Glowing Violet-to-Cyan Mic Button + Animated Waveform */}
        <div className="mt-6 mb-5 flex flex-col items-center">
          <div className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className={`absolute -inset-3 rounded-full blur-md transition-opacity ${
                isRecording
                  ? 'bg-gradient-to-tr from-[#FF5C7A]/50 to-[#7C5CFF]/50 mic-ring-recording'
                  : 'bg-gradient-to-tr from-[#7C5CFF]/40 to-[#22D3EE]/35 mic-ring-outer'
              }`}
            />
            <span
              aria-hidden="true"
              className={`absolute -inset-5 rounded-full border ${
                isRecording
                  ? 'border-[#FF5C7A]/40 mic-ring-recording'
                  : 'border-[#7C5CFF]/25 mic-ring-outer'
              }`}
            />

            <button
              type="button"
              onClick={handleMicToggle}
              disabled={isBusy}
              aria-label={isRecording ? dict.tapToStop : dict.tapToSpeak}
              data-testid="mic-button"
              className={`relative z-10 w-24 h-24 sm:w-28 sm:h-28 rounded-full flex flex-col items-center justify-center gap-1 font-bold text-white transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE] disabled:opacity-60 cursor-pointer ${
                isRecording
                  ? 'bg-gradient-to-br from-[#FF5C7A] to-[#7C5CFF] shadow-[0_0_36px_rgba(255,92,122,0.55)]'
                  : 'bg-gradient-to-br from-[#7C5CFF] via-[#5E43F3] to-[#22D3EE] shadow-[0_0_36px_rgba(124,92,255,0.45)] hover:shadow-[0_0_44px_rgba(34,211,238,0.55)]'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-6 h-6 fill-current" aria-hidden="true" />
                  <span className="text-xs font-mono tabular-nums tracking-wide">
                    {formatTimer(elapsedSec)}
                  </span>
                </>
              ) : (
                <>
                  <Mic className="w-8 h-8" aria-hidden="true" />
                  <span className="text-xs font-semibold whitespace-nowrap">{dict.tapToSpeak}</span>
                </>
              )}
            </button>
          </div>

          {/* Animated Live Recording Waveform */}
          <AnimatePresence>
            {isRecording && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                aria-label="Recording audio waveform"
                className="mt-4 h-8 flex items-center justify-center gap-1.5"
              >
                {audioLevels.map((lvl, idx) => (
                  <span
                    key={idx}
                    style={{
                      transform: `scaleY(${lvl})`,
                      animationDelay: `${idx * 85}ms`,
                    }}
                    className="w-1.5 h-7 rounded-full bg-gradient-to-t from-[#7C5CFF] to-[#22D3EE] wave-bar transition-transform duration-75"
                  />
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Text Fallback Input */}
        <form onSubmit={handleTextFormSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="ledger-text-input" className="sr-only">
            {dict.textPlaceholder}
          </label>
          <input
            id="ledger-text-input"
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={dict.textPlaceholder}
            disabled={isBusy}
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0B1020]/85 border border-white/12 text-[#F4F7FF] placeholder:text-[#64748B] text-sm sm:text-base focus:outline-none focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/25 transition-all"
          />
          <button
            type="submit"
            disabled={isBusy || !textInput.trim()}
            className="min-h-[48px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#7C5CFF] to-[#0891B2] hover:brightness-110 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all shadow-[0_0_20px_rgba(124,92,255,0.3)] disabled:opacity-45 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{dict.sendBtn}</span>
          </button>
        </form>

        {/* Quick Tap Sample Prompts */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          {QUICK_EXAMPLES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setTextInput(sample)}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>

        {/* Loading State */}
        {isBusy && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            role="status"
            aria-live="polite"
            className="mt-4 flex items-center justify-center gap-2.5 rounded-xl bg-[#7C5CFF]/15 border border-[#7C5CFF]/35 px-4 py-3 text-sm font-medium text-[#E2E8F0]"
          >
            <span
              className="w-4 h-4 rounded-full border-2 border-[#22D3EE]/30 border-t-[#22D3EE] animate-spin shrink-0"
              aria-hidden="true"
            />
            <span>{busyMessage}</span>
          </motion.div>
        )}

        {/* Friendly Error Banner */}
        {errorMessage && !isBusy && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            role="alert"
            className="mt-4 flex items-center justify-center gap-2.5 rounded-xl bg-[#FF5C7A]/12 border border-[#FF5C7A]/35 px-4 py-3 text-sm font-medium text-[#FF9EB0]"
          >
            <AlertCircle className="w-4 h-4 text-[#FF5C7A] shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </motion.div>
        )}

        {/* Slide-In Confirmation / Clarification Card */}
        <AnimatePresence mode="wait">
          {confirmation && !isBusy && (
            <motion.div
              key={`${confirmation.transcript}-${confirmation.reply}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              data-testid="confirmation-card"
              className={`mt-4 rounded-2xl border p-4 text-left backdrop-blur-md ${
                confirmation.isClarification
                  ? 'bg-[#FFB020]/10 border-[#FFB020]/35 shadow-[0_0_24px_rgba(255,176,32,0.12)]'
                  : 'bg-[#2EE6A6]/10 border-[#2EE6A6]/35 shadow-[0_0_24px_rgba(46,230,166,0.12)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="text-xs sm:text-sm text-[#CBD5E1]">
                  <span className="font-bold text-[#F4F7FF]">{dict.heardLabel}:</span>{' '}
                  <span>"{confirmation.transcript}"</span>
                </div>
                {confirmation.audioUrl && (
                  <div className="inline-flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                    <audio
                      src={confirmation.audioUrl}
                      controls
                      className="h-7 max-w-[180px]"
                      aria-label="Recorded voice playback"
                    />
                  </div>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold">
                {confirmation.isClarification && confirmation.executedTools.length === 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-[#FFB020]">
                    <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{dict.clarifyBadge}</span>
                  </span>
                ) : (
                  confirmation.executedTools.map((t, i) => (
                    <span
                      key={`${t.name}-${i}`}
                      className={`inline-flex items-center gap-1.5 ${
                        t.result?.ok ? 'text-[#2EE6A6]' : 'text-[#FFB020]'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{formatToolSummary(t)}</span>
                    </span>
                  ))
                )}
              </div>

              <p className="mt-2 text-sm sm:text-base font-medium text-[#F4F7FF] whitespace-pre-line">
                {confirmation.reply}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
