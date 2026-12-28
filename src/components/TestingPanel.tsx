import {
  BarChart3,
  BellRing,
  Camera,
  Car,
  CloudRain,
  Coffee,
  EyeOff,
  Flame,
  Gavel,
  Heart,
  HelpCircle,
  MessageSquare,
  MessageSquareQuote,
  Monitor,
  Moon,
  Plug,
  RotateCcw,
  Share2,
  Shirt,
  SkipForward,
  Skull,
  Sparkles,
  Square,
  Sunrise,
  Swords,
  Trophy,
  Unplug,
  UserPlus,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Zap,
  ZapOff,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { TtsStatusSnapshot } from '../game/tts';
import type { TtsEngineMode, TtsVoice } from '../game/ttsScripts';
import type {
  BossBattleState,
  CameraPreset,
  ClientSimulatePayload,
  DisturbanceType,
  EventFeedItem,
  GuardUniform,
  LivePoll,
  LivePresets,
  LiveQuizState,
  NightRecords,
  SmallGiftEffect,
  SoundboardEffect,
  TapWarState,
  TrialState,
  VillageTheme,
  WeatherMode,
} from '../game/types';

interface TestingPanelProps {
  visible: boolean;
  onToggleVisible: () => void;
  muted: boolean;
  onToggleMute: () => void;
  ambienceVolume: number;
  onChangeAmbienceVolume: (vol: number) => void;
  weatherMode: WeatherMode;
  onToggleWeather: () => void;
  onSetTime: (nightMinutes: number) => void;
  blackoutActive: boolean;
  activePoll: LivePoll | null;
  activeTapWar: TapWarState | null;
  activeQuiz: LiveQuizState | null;
  activeBoss: BossBattleState | null;
  activeTrial: TrialState | null;
  presets: LivePresets;
  onUpdatePresets: (partial: Partial<LivePresets>) => void;
  onSoundboard: (effect: SoundboardEffect) => void;
  obsMode: boolean;
  onToggleObsMode: () => void;
  ttsState: TtsStatusSnapshot;
  onToggleTts: () => void;
  onChangeTtsMode: (mode: TtsEngineMode) => void;
  onTestTts: (voice: TtsVoice) => void;
  onSpeakManual: (text: string, voice: TtsVoice) => boolean;
  onStopTts: () => void;
  onSkipTts: () => void;
  wsConnected: boolean;
  tikfinityConnected: boolean;
  tikfinityReconnecting: boolean;
  tikfinityUrl: string;
  records: NightRecords;
  recentEvents: EventFeedItem[];
  onSimulate: (payload: ClientSimulatePayload) => Promise<void>;
  onConnectTikFinity: (url: string) => Promise<void>;
  onDisconnectTikFinity: () => Promise<void>;
  onOpenHallOfFame: () => void;
  onOpenBridgeGuide: () => void;
}

export function TestingPanel({
  visible,
  onToggleVisible,
  muted,
  onToggleMute,
  ambienceVolume,
  onChangeAmbienceVolume,
  weatherMode,
  onToggleWeather,
  onSetTime,
  blackoutActive,
  activePoll,
  activeTapWar,
  activeQuiz,
  activeBoss,
  activeTrial,
  presets,
  onUpdatePresets,
  onSoundboard,
  obsMode,
  onToggleObsMode,
  ttsState,
  onToggleTts,
  onChangeTtsMode,
  onTestTts,
  onSpeakManual,
  onStopTts,
  onSkipTts,
  wsConnected,
  tikfinityConnected,
  tikfinityReconnecting,
  tikfinityUrl,
  records,
  recentEvents,
  onSimulate,
  onConnectTikFinity,
  onDisconnectTikFinity,
  onOpenHallOfFame,
  onOpenBridgeGuide,
}: TestingPanelProps) {
  const [activeTab, setActiveTab] = useState<'aksi' | 'live'>('aksi');
  const [customUser, setCustomUser] = useState('');
  const [customComment, setCustomComment] = useState('');
  const [smallMode, setSmallMode] = useState<SmallGiftEffect>('sleep');
  const [disturbMode, setDisturbMode] = useState<DisturbanceType | 'random'>('random');
  const [ttsVoice, setTtsVoice] = useState<TtsVoice>('Charon');
  const [manualSpeech, setManualSpeech] = useState('');
  const [pollQuestion, setPollQuestion] = useState('Warga ini boleh masuk?');
  const [pollOptA, setPollOptA] = useState('Boleh Masuk');
  const [pollOptB, setPollOptB] = useState('Suruh Pulang');
  const [boardDraft, setBoardDraft] = useState(presets.boardMessage || '');
  const [tickerDraft, setTickerDraft] = useState(presets.tickerText || '');
  const [guardNameDraft, setGuardNameDraft] = useState(presets.guardName || 'Pak Satpam');
  const [bridgeInput, setBridgeInput] = useState(tikfinityUrl);
  const [bridgeMessage, setBridgeMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBoardDraft(presets.boardMessage || '');
  }, [presets.boardMessage]);

  useEffect(() => {
    setTickerDraft(presets.tickerText || '');
  }, [presets.tickerText]);

  useEffect(() => {
    setGuardNameDraft(presets.guardName || 'Pak Satpam');
  }, [presets.guardName]);

  if (!visible) return null;

  const handleManualSpeak = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onSpeakManual(manualSpeech, ttsVoice);
    if (ok) {
      setManualSpeech('');
    }
  };

  const trigger = async (payload: ClientSimulatePayload) => {
    setBusy(true);
    try {
      await onSimulate(payload);
    } finally {
      setBusy(false);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBridgeMessage('Menghubungkan ke TikFinity...');
    try {
      await onConnectTikFinity(bridgeInput);
      setBridgeMessage('Permintaan koneksi dikirim.');
    } catch {
      setBridgeMessage('Gagal menghubungi server lokal.');
    }
  };

  const handleDisconnect = async () => {
    try {
      await onDisconnectTikFinity();
      setBridgeMessage('Koneksi TikFinity diputus.');
    } catch {
      setBridgeMessage('Gagal memutus koneksi lokal.');
    }
  };

  return (
    <aside
      aria-label="Panel Kontrol Testing"
      className="ronda-scroll flex h-full max-h-[840px] w-full flex-col gap-1.5 overflow-y-auto rounded-2xl border border-amber-200/16 bg-[#131b2b]/95 p-2.5 text-slate-100 shadow-2xl lg:w-[360px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="min-w-0">
          <h2 className="font-display text-[15.5px] font-bold leading-tight whitespace-nowrap text-amber-100">
            Panel Kontrol Testing
          </h2>
          <p className="mt-0.5 text-[11px] leading-tight text-slate-300/80">
            WebSocket:{' '}
            <span className={wsConnected ? 'text-emerald-300' : 'text-amber-300'}>
              {wsConnected ? 'Terhubung' : 'Menghubungkan…'}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            title="Mute / Unmute [M]"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-800/80 text-amber-100 transition-colors hover:bg-slate-700"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onToggleObsMode}
            aria-pressed={obsMode}
            title="Mode OBS bersih [O]"
            className={`flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
              obsMode
                ? 'border-sky-400/50 bg-sky-900/70 text-sky-100'
                : 'border-white/15 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>OBS</span>
          </button>
          <button
            type="button"
            onClick={onToggleVisible}
            aria-label="Sembunyikan panel testing"
            title="Sembunyikan [H]"
            className="flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-slate-800/80 px-2 text-[11px] font-medium text-slate-200 transition-colors hover:bg-slate-700"
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>H</span>
          </button>
        </div>
      </div>

      {/* 2-Tab switcher keeping panel compact inside 1440x900 */}
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-slate-900/75 p-1">
        <button
          type="button"
          onClick={() => setActiveTab('aksi')}
          className={`cursor-pointer rounded-lg py-1 text-[11.5px] font-semibold transition-colors ${
            activeTab === 'aksi'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          Aksi & TTS
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('live')}
          className={`cursor-pointer rounded-lg py-1 text-[11.5px] font-semibold transition-colors ${
            activeTab === 'live'
              ? 'bg-amber-400 text-slate-950'
              : 'text-slate-300 hover:bg-white/5 hover:text-white'
          }`}
        >
          Live & Sound
        </button>
      </div>

      {activeTab === 'aksi' ? (
        <>
          {/* Weather & Time-of-Day quick controls */}
          <div className="flex items-center justify-between gap-1.5 rounded-xl border border-white/10 bg-slate-900/60 px-2 py-1.5">
            <button
              type="button"
              onClick={onToggleWeather}
              aria-pressed={weatherMode === 'rain'}
              title="Ubah cuaca [R]"
              className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                weatherMode === 'rain'
                  ? 'border-sky-400/50 bg-sky-900/75 text-sky-100'
                  : 'border-amber-200/25 bg-slate-800/85 text-amber-100 hover:bg-slate-700'
              }`}
            >
              {weatherMode === 'rain' ? (
                <>
                  <CloudRain className="h-3.5 w-3.5 text-sky-300" />
                  <span>Hujan [R]</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-amber-200" />
                  <span>Cerah [R]</span>
                </>
              )}
            </button>
            <div className="flex items-center gap-1">
              {(
                [
                  [23 * 60, '23:00'],
                  [2 * 60 + 30, '02:30'],
                  [4 * 60 + 40, '04:40'],
                ] as const
              ).map(([mins, label]) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => onSetTime(mins)}
                  className="cursor-pointer rounded-md border border-white/10 bg-slate-800/80 px-1.5 py-1 font-mono-num text-[10px] font-medium text-slate-200 transition-colors hover:border-amber-300/40 hover:text-amber-100"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

      {/* Custom viewer input */}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-300">
          Username (opsional)
          <input
            type="text"
            value={customUser}
            onChange={(e) => setCustomUser(e.target.value)}
            placeholder="misal: budi_ojol"
            className="rounded-lg border border-white/12 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-300">
          Komentar (opsional)
          <input
            type="text"
            value={customComment}
            onChange={(e) => setCustomComment(e.target.value)}
            placeholder="Assalamualaikum pak"
            className="rounded-lg border border-white/12 bg-slate-900/90 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
          />
        </label>
      </div>

      {/* 5 Main Simulation Actions */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            trigger({
              action: 'comment',
              username: customUser || undefined,
              comment: customComment || undefined,
            })
          }
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/60 px-3 py-1.5 text-left text-[13px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-900/70 disabled:opacity-60"
        >
          <span className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>Simulasi Warga Komen</span>
          </span>
          <span className="font-mono-num text-[11px] text-emerald-200/75">chat</span>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => trigger({ action: 'like', username: customUser || undefined })}
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-pink-400/30 bg-pink-950/55 px-3 py-1.5 text-left text-[13px] font-semibold text-pink-100 transition-colors hover:bg-pink-900/65 disabled:opacity-60"
        >
          <span className="flex items-center gap-2">
            <Heart className="h-4 w-4 shrink-0 text-pink-300" />
            <span>Simulasi Tap Layar</span>
          </span>
          <span className="font-mono-num text-[11px] text-pink-200/75">+energi</span>
        </button>

        {/* Small Gift */}
        <div className="flex flex-col gap-1.5 rounded-xl border border-amber-400/25 bg-amber-950/35 p-2">
          <div className="flex items-center justify-between px-1 text-[11px] text-amber-200/80">
            <span>Gift Kecil (1–10 koin)</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setSmallMode('sleep')}
                className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  smallMode === 'sleep'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Ngantuk
              </button>
              <button
                type="button"
                onClick={() => setSmallMode('coffee')}
                className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  smallMode === 'coffee'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Kopi
              </button>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              trigger({
                action: 'gift_small',
                username: customUser || undefined,
                smallEffect: smallMode,
              })
            }
            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-amber-500/20 px-3 py-1.5 text-left text-[13px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/32 disabled:opacity-60"
          >
            <span className="flex items-center gap-2">
              <Coffee className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Simulasi Gift Kecil (Satpam Ngantuk)</span>
            </span>
          </button>
        </div>

        {/* Medium Gift */}
        <div className="flex flex-col gap-1 rounded-xl border border-sky-400/25 bg-sky-950/35 p-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1 px-1 text-[10.5px] text-sky-200/80">
            <span>Gift Sedang (11–99)</span>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  ['random', 'Acak'],
                  ['cats', 'Kucing'],
                  ['nasgor', 'Nasgor'],
                  ['pocong', 'Pocong'],
                  ['maling', 'Maling'],
                  ['brong', 'Brong'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setDisturbMode(val)}
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                    disturbMode === val
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              trigger({
                action: 'gift_medium',
                username: customUser || undefined,
                disturbance: disturbMode === 'random' ? undefined : disturbMode,
              })
            }
            className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-sky-500/20 px-3 py-1.5 text-left text-[12.5px] font-semibold whitespace-nowrap text-sky-100 transition-colors hover:bg-sky-500/32 disabled:opacity-60"
          >
            <span className="flex items-center gap-2 truncate">
              <Sparkles className="h-4 w-4 shrink-0 text-sky-300" />
              <span>Simulasi Gift Sedang (Gangguan)</span>
            </span>
          </button>
        </div>

        {/* Large Gift + Blackout toggle */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => trigger({ action: 'gift_large', username: customUser || undefined })}
            className="col-span-2 flex cursor-pointer items-center justify-between gap-1.5 rounded-xl border border-rose-400/50 bg-rose-700/80 px-2.5 py-1.5 text-left text-[12.5px] font-bold whitespace-nowrap text-white shadow-md transition-colors hover:bg-rose-600 disabled:opacity-60"
          >
            <span className="flex items-center gap-1.5 truncate">
              <BellRing className="h-4 w-4 shrink-0 text-amber-200" />
              <span>Razia Gabungan</span>
            </span>
            <span className="font-mono-num shrink-0 text-[10.5px] text-rose-100">500</span>
          </button>
          <button
            type="button"
            disabled={busy}
            aria-pressed={blackoutActive}
            onClick={() => trigger({ action: 'blackout', blackout: !blackoutActive })}
            className={`flex cursor-pointer items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors disabled:opacity-60 ${
              blackoutActive
                ? 'border-amber-300/70 bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'border-slate-500/40 bg-slate-800/90 text-amber-200 hover:bg-slate-700'
            }`}
          >
            {blackoutActive ? (
              <>
                <Zap className="h-3.5 w-3.5" />
                <span>Nyala</span>
              </>
            ) : (
              <>
                <ZapOff className="h-3.5 w-3.5" />
                <span>Padam</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* TTS Narrator Controls */}
      <div
        aria-label="Pengaturan TTS"
        className="flex flex-col gap-1.5 border-t border-white/10 pt-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-100">
            <MessageSquareQuote className="h-3.5 w-3.5 text-amber-300" />
            <span>Suara Narator (TTS)</span>
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1">
            <button
              type="button"
              onClick={() =>
                onUpdatePresets({ ttsSmartSave: !(presets.ttsSmartSave !== false) })
              }
              aria-pressed={presets.ttsSmartSave !== false}
              className={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                presets.ttsSmartSave !== false
                  ? 'border-sky-400/45 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                  : 'border-white/15 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
              title="Lewati panggilan Gemini API baru untuk event prioritas rendah agar kuota awet"
            >
              {presets.ttsSmartSave !== false ? 'Hemat: ON' : 'Hemat: OFF'}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdatePresets({ guardAutoReply: !(presets.guardAutoReply !== false) })
              }
              aria-pressed={presets.guardAutoReply !== false}
              className={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                presets.guardAutoReply !== false
                  ? 'border-amber-400/45 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'border-white/15 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
              title="Pak Satpam membalas komentar yang masuk dengan suara otomatis"
            >
              {presets.guardAutoReply !== false ? 'Balas: ON' : 'Balas: OFF'}
            </button>
            <button
              type="button"
              onClick={onToggleTts}
              aria-pressed={ttsState.enabled}
              className={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                ttsState.enabled
                  ? 'border-emerald-400/40 bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/70'
                  : 'border-white/15 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {ttsState.enabled ? 'Aktif [T]' : 'Mati [T]'}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex rounded-lg border border-white/10 bg-slate-900/85 p-0.5">
            {(
              [
                ['gemini', 'Gemini AI'],
                ['browser', 'Browser'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onChangeTtsMode(val)}
                className={`cursor-pointer rounded-md px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                  ttsState.mode === val
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            aria-label="Pilih karakter suara TTS"
            value={ttsVoice}
            onChange={(e) => setTtsVoice(e.target.value as TtsVoice)}
            className="min-w-0 flex-1 rounded-lg border border-white/12 bg-slate-900/90 px-2 py-1 text-[11px] text-slate-100 focus:border-amber-400/70 focus:outline-none"
          >
            <option value="Charon">Pak Satpam</option>
            <option value="Fenrir">Penyiar Razia</option>
            <option value="Puck">Warga Ceria</option>
            <option value="Kore">Warga Halus</option>
          </select>

          {ttsState.status === 'speaking' || ttsState.status === 'loading' ? (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={onSkipTts}
                aria-label="Lewati suara TTS saat ini"
                title="Skip kalimat saat ini"
                className="flex cursor-pointer items-center justify-center rounded-lg border border-amber-300/35 bg-amber-500/20 p-1 text-amber-200 hover:bg-amber-500/35"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onStopTts}
                aria-label="Hentikan suara TTS"
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-950/75 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/80"
              >
                <Square className="h-3 w-3" />
                <span>Stop</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onTestTts(ttsVoice)}
              className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-amber-200 transition-colors hover:bg-amber-500/35"
            >
              Tes Suara
            </button>
          )}
        </div>

        <form onSubmit={handleManualSpeak} className="flex gap-1.5">
          <input
            type="text"
            value={manualSpeech}
            onChange={(e) => setManualSpeech(e.target.value)}
            maxLength={180}
            aria-label="Teks pengumuman TTS"
            placeholder="Ucapkan pengumuman pos ronda..."
            className="min-w-0 flex-1 rounded-lg border border-white/12 bg-slate-900/90 px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!manualSpeech.trim()}
            className="cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-950/65 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-emerald-100 transition-colors hover:bg-emerald-900/75 disabled:opacity-45"
          >
            Ucapkan
          </button>
        </form>

        <div
          data-testid="tts-status"
          className="text-[10.5px] leading-snug text-slate-400"
        >
          {ttsState.status === 'loading' && (
            <span className="text-amber-300">Menghasilkan suara AI…</span>
          )}
          {ttsState.status === 'speaking' && (
            <span className="text-emerald-300">
              Berbicara ({ttsState.speakerLabel}): &ldquo;{ttsState.currentText}&rdquo;
              {ttsState.fallbackNotice ? ` · ${ttsState.fallbackNotice}` : ''}
            </span>
          )}
          {ttsState.status === 'error' && (
            <span className="text-rose-300">{ttsState.errorMessage}</span>
          )}
          {ttsState.status === 'idle' && (
            <span>
              {ttsState.fallbackNotice ? (
                <span className="text-amber-300">{ttsState.fallbackNotice}</span>
              ) : (
                <>Mode: {ttsState.mode === 'gemini' ? 'Gemini AI (id-ID)' : 'Browser Lokal (id-ID)'}</>
              )}
            </span>
          )}
        </div>
        {/* Night ambience volume slider */}
        <label className="mt-0.5 flex items-center gap-2 text-[10.5px] text-slate-300">
          <span className="shrink-0">Suasana Malam</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(ambienceVolume * 100)}
            onChange={(e) => onChangeAmbienceVolume(Number(e.target.value) / 100)}
            aria-label="Volume suasana malam"
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-amber-400"
          />
          <span className="w-8 shrink-0 text-right font-mono-num text-[10px] text-amber-200">
            {Math.round(ambienceVolume * 100)}%
          </span>
        </label>
      </div>

      {/* TikFinity WebSocket Bridge */}
      <form onSubmit={handleConnect} className="flex flex-col gap-1.5 border-t border-white/10 pt-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-slate-300">
          <span className="flex items-center gap-1.5">
            <Plug className="h-3.5 w-3.5 text-amber-300" />
            TikFinity WebSocket Lokal
          </span>
          <span
            className={
              tikfinityConnected
                ? 'text-emerald-300'
                : tikfinityReconnecting
                  ? 'text-amber-300'
                  : 'text-slate-400'
            }
          >
            {tikfinityConnected
              ? 'Online'
              : tikfinityReconnecting
                ? 'Reconnect…'
                : 'Standby'}
          </span>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={bridgeInput}
            onChange={(e) => setBridgeInput(e.target.value)}
            aria-label="URL WebSocket TikFinity"
            className="min-w-0 flex-1 rounded-lg border border-white/12 bg-slate-900/90 px-2.5 py-1.5 font-mono-num text-[11px] text-slate-100 focus:border-amber-400/70 focus:outline-none"
          />
          {tikfinityConnected || tikfinityReconnecting ? (
            <button
              type="button"
              onClick={handleDisconnect}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-950/70 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-900/75"
            >
              <Unplug className="h-3.5 w-3.5" />
              <span>Putus</span>
            </button>
          ) : (
            <button
              type="submit"
              className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/35"
            >
              Konek
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 text-[10.5px] leading-snug text-slate-400">
          <span className="truncate">
            Webhook: <span className="font-mono-num text-slate-200">/api/webhook/tikfinity</span>
          </span>
          <button
            type="button"
            onClick={onOpenBridgeGuide}
            className="shrink-0 cursor-pointer rounded border border-amber-300/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            Panduan Bridge
          </button>
        </div>
        {bridgeMessage && <p className="text-[10.5px] text-amber-300">{bridgeMessage}</p>}
      </form>

      {/* Recent Event Feed */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 border-t border-white/10 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="block text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              Log Kejadian Malam
            </span>
            <span className="block truncate font-mono-num text-[10px] text-amber-200/80">
              Rekor: {records.bestPassed} warga · {records.bestLikes} like
            </span>
          </div>
          <button
            type="button"
            onClick={() => trigger({ action: 'reset', keepLeaderboard: true })}
            className="flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Malam</span>
          </button>
        </div>
        <ul className="ronda-scroll flex max-h-28 min-h-16 flex-1 flex-col gap-1 overflow-y-auto pr-1 text-[11px]">
          {recentEvents.slice(0, 7).map((item) => (
            <li
              key={item.id}
              className="rounded-lg bg-slate-900/70 px-2.5 py-1.5 leading-snug text-slate-200"
            >
              <span className="font-semibold text-amber-200">{item.user}:</span>{' '}
              <span className="text-slate-300">{item.text}</span>
            </li>
          ))}
        </ul>
      </div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
          {/* Instant Streamer Soundboard */}
          <div className="rounded-xl border border-amber-300/20 bg-slate-900/65 p-2.5">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
              <Volume2 className="h-3.5 w-3.5" />
              <span>Soundboard Instan</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['kentongan', 'Kentong'],
                  ['peluit', 'Peluit'],
                  ['tawa', 'Tawa'],
                  ['sirine', 'Sirine'],
                  ['gonggong', 'Anjing'],
                  ['guntur', 'Guntur'],
                  ['bedug', 'Bedug'],
                  ['kokok', 'Kokok'],
                  ['dehem', 'Dehem'],
                  ['tingting', 'TingTing'],
                  ['tektek', 'TekTek'],
                  ['tepuk', 'Tepuk'],
                ] as const
              ).map(([effect, label]) => (
                <button
                  key={effect}
                  type="button"
                  onClick={() => onSoundboard(effect)}
                  className="cursor-pointer rounded-lg border border-white/12 bg-slate-800/90 px-1.5 py-1.5 text-[10.5px] font-semibold text-amber-100 transition-colors hover:border-amber-300/45 hover:bg-amber-500/20"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Mini-Game & Special 3D Events */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-violet-300/25 bg-violet-950/25 p-2.5">
            <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-violet-200 uppercase">
              <span className="flex items-center gap-1.5">
                <HelpCircle className="h-3.5 w-3.5" />
                Mini-Game & Event 3D
              </span>
              {activeQuiz && !activeQuiz.resolved && (
                <span className="font-mono-num text-[10px] text-emerald-300">KUIS</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'quiz_start' })}
                className="cursor-pointer rounded-lg border border-violet-400/40 bg-violet-600/30 py-1.5 text-[11px] font-semibold text-violet-100 hover:bg-violet-500/40"
              >
                Mulai Kuis
              </button>
              <button
                type="button"
                disabled={busy || !activeQuiz || Boolean(activeQuiz.resolved)}
                onClick={() => trigger({ action: 'quiz_end' })}
                className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-500/20 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/35 disabled:opacity-40"
              >
                Akhiri Kuis
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={busy || !activeTapWar || Boolean(activeTapWar.resolved)}
                onClick={() => trigger({ action: 'tapwar_tap' })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-amber-400/35 bg-amber-900/50 py-1.5 text-[10.5px] font-semibold text-amber-100 hover:bg-amber-800/60 disabled:opacity-40"
              >
                <Swords className="h-3 w-3" />
                <span>+2 Tap</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'patrol' })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-sky-400/35 bg-sky-900/55 py-1.5 text-[10.5px] font-semibold text-sky-100 hover:bg-sky-800/70"
              >
                <Car className="h-3 w-3" />
                <span>Patroli</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'fireworks' })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-rose-400/35 bg-rose-900/55 py-1.5 text-[10.5px] font-semibold text-rose-100 hover:bg-rose-800/70"
              >
                <Flame className="h-3 w-3" />
                <span>Kbg Api</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'vendor_pass', vendorKind: 'bakso' })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-900/50 py-1.5 text-[10.5px] font-semibold text-emerald-100 hover:bg-emerald-800/65"
              >
                <UtensilsCrossed className="h-3 w-3" />
                <span>Gerobak Bakso</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'vendor_pass', vendorKind: 'nasgor' })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-amber-400/35 bg-amber-900/50 py-1.5 text-[10.5px] font-semibold text-amber-100 hover:bg-amber-800/65"
              >
                <UtensilsCrossed className="h-3 w-3" />
                <span>Gerobak Nasgor</span>
              </button>
            </div>
          </div>

          {/* Duet Obrolan & Event Sosmed */}
          <div className="rounded-xl border border-emerald-300/25 bg-emerald-950/20 p-2.5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-wider text-emerald-200 uppercase">
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Duet & Sosmed
              </span>
              <button
                type="button"
                onClick={() => onUpdatePresets({ autoDuet: !(presets.autoDuet !== false) })}
                aria-pressed={presets.autoDuet !== false}
                className={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold normal-case transition-colors ${
                  presets.autoDuet !== false
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-slate-800 text-slate-300'
                }`}
              >
                {presets.autoDuet !== false ? 'Auto Duet: ON' : 'Auto Duet: OFF'}
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'duet_now' })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-sky-400/35 bg-sky-900/45 py-1.5 text-[10px] font-semibold text-sky-100 hover:bg-sky-800/65"
              >
                <Users className="h-3 w-3" />
                <span>Duet</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'join', username: customUser || undefined })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-900/45 py-1.5 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-800/65"
              >
                <span>Join</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'follow', username: customUser || undefined })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-amber-400/35 bg-amber-900/45 py-1.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-800/65"
              >
                <UserPlus className="h-3 w-3" />
                <span>Follow</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'share', username: customUser || undefined })}
                className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-pink-400/35 bg-pink-900/45 py-1.5 text-[10px] font-semibold text-pink-100 hover:bg-pink-800/65"
              >
                <Share2 className="h-3 w-3" />
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Boss Battle Malam */}
          <div className="rounded-xl border border-rose-400/30 bg-rose-950/20 p-2.5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-wider text-rose-200 uppercase">
              <span className="flex items-center gap-1.5">
                <Skull className="h-3.5 w-3.5" />
                Boss Battle Malam
              </span>
              {activeBoss && !activeBoss.resolved && (
                <span className="font-mono-num text-[10px] text-amber-300">
                  {activeBoss.hp}/{activeBoss.maxHp}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'boss_start', bossKind: 'maling_jumbo' })}
                className="cursor-pointer rounded-lg border border-rose-400/45 bg-rose-900/50 py-1.5 text-[10.5px] font-semibold text-rose-100 hover:bg-rose-800/70"
              >
                Maling Jumbo
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => trigger({ action: 'boss_start', bossKind: 'penunggu_pohon' })}
                className="cursor-pointer rounded-lg border border-emerald-400/45 bg-emerald-900/50 py-1.5 text-[10.5px] font-semibold text-emerald-100 hover:bg-emerald-800/70"
              >
                Penunggu Pohon
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy || !activeBoss || Boolean(activeBoss.resolved)}
                onClick={() => trigger({ action: 'boss_hit', bossDamage: 25, username: customUser || undefined })}
                className="cursor-pointer rounded-lg border border-amber-400/40 bg-amber-600/25 py-1.5 text-[10.5px] font-semibold text-amber-100 hover:bg-amber-500/35 disabled:opacity-40"
              >
                +Serang (25 dmg)
              </button>
              <button
                type="button"
                disabled={busy || !activeBoss}
                onClick={() => trigger({ action: 'boss_end' })}
                className="cursor-pointer rounded-lg border border-white/15 bg-slate-800/80 py-1.5 text-[10.5px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                Akhiri Boss
              </button>
            </div>
          </div>

          {/* Sidang Warga Bandel */}
          <div className="rounded-xl border border-amber-400/30 bg-amber-950/20 p-2.5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-wider text-amber-200 uppercase">
              <span className="flex items-center gap-1.5">
                <Gavel className="h-3.5 w-3.5" />
                Sidang Warga Bandel
              </span>
              {activeTrial && !activeTrial.resolved && (
                <span className="font-mono-num text-[10px] text-emerald-300">LIVE</span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  trigger({ action: 'trial_start', username: customUser || undefined })
                }
                className="cursor-pointer rounded-lg border border-amber-400/45 bg-amber-600/25 py-1.5 text-[10.5px] font-semibold text-amber-100 hover:bg-amber-500/35"
              >
                Mulai Sidang
              </button>
              <button
                type="button"
                disabled={busy || !activeTrial}
                onClick={() => trigger({ action: 'trial_end' })}
                className="cursor-pointer rounded-lg border border-white/15 bg-slate-800/80 py-1.5 text-[10.5px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              >
                Ketok Palu
              </button>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={busy || !activeTrial || Boolean(activeTrial.resolved)}
                onClick={() => trigger({ action: 'trial_vote', trialVerdict: 'pushup' })}
                className="cursor-pointer rounded-lg bg-rose-900/60 py-1 text-[10px] font-semibold text-rose-100 hover:bg-rose-800/75 disabled:opacity-40"
              >
                +1 Push-Up
              </button>
              <button
                type="button"
                disabled={busy || !activeTrial || Boolean(activeTrial.resolved)}
                onClick={() => trigger({ action: 'trial_vote', trialVerdict: 'kopi' })}
                className="cursor-pointer rounded-lg bg-amber-900/60 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-800/75 disabled:opacity-40"
              >
                +1 Kopi
              </button>
              <button
                type="button"
                disabled={busy || !activeTrial || Boolean(activeTrial.resolved)}
                onClick={() => trigger({ action: 'trial_vote', trialVerdict: 'bebas' })}
                className="cursor-pointer rounded-lg bg-emerald-900/60 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-800/75 disabled:opacity-40"
              >
                +1 Bebas
              </button>
            </div>
          </div>

          {/* Live Chat Polling */}
          <div className="rounded-xl border border-sky-300/25 bg-sky-950/25 p-2.5">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold tracking-wider text-sky-200 uppercase">
              <span className="flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5" />
                Voting Live Chat
              </span>
              {activePoll && !activePoll.resolved && (
                <span className="font-mono-num text-[10px] text-emerald-300">AKTIF</span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                aria-label="Pertanyaan polling"
                placeholder="Pertanyaan polling..."
                className="rounded-lg border border-white/12 bg-slate-900/90 px-2 py-1 text-[11px] text-white focus:border-sky-400 focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={pollOptA}
                  onChange={(e) => setPollOptA(e.target.value)}
                  aria-label="Opsi 1"
                  className="rounded-lg border border-white/12 bg-slate-900/90 px-2 py-1 text-[11px] text-emerald-100 focus:border-emerald-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={pollOptB}
                  onChange={(e) => setPollOptB(e.target.value)}
                  aria-label="Opsi 2"
                  className="rounded-lg border border-white/12 bg-slate-900/90 px-2 py-1 text-[11px] text-rose-100 focus:border-rose-400 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    trigger({
                      action: 'poll_start',
                      pollQuestion,
                      pollOptionA: pollOptA,
                      pollOptionB: pollOptB,
                    })
                  }
                  className="cursor-pointer rounded-lg border border-sky-400/40 bg-sky-600/30 py-1.5 text-[11px] font-semibold text-sky-100 hover:bg-sky-500/40"
                >
                  Mulai Polling
                </button>
                <button
                  type="button"
                  disabled={busy || !activePoll || Boolean(activePoll.resolved)}
                  onClick={() => trigger({ action: 'poll_end' })}
                  className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-500/20 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/35 disabled:opacity-40"
                >
                  Akhiri Voting
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy || !activePoll || Boolean(activePoll.resolved)}
                  onClick={() => trigger({ action: 'poll_vote', vote: 'A' })}
                  className="cursor-pointer rounded-lg bg-emerald-900/60 py-1 text-[10.5px] font-semibold text-emerald-100 hover:bg-emerald-800/75 disabled:opacity-40"
                >
                  +1 Opsi A
                </button>
                <button
                  type="button"
                  disabled={busy || !activePoll || Boolean(activePoll.resolved)}
                  onClick={() => trigger({ action: 'poll_vote', vote: 'B' })}
                  className="cursor-pointer rounded-lg bg-rose-900/60 py-1 text-[10.5px] font-semibold text-rose-100 hover:bg-rose-800/75 disabled:opacity-40"
                >
                  +1 Opsi B
                </button>
              </div>
            </div>
          </div>

          {/* One-Click Live Scenario Presets */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-amber-300/25 bg-amber-950/25 p-2.5">
            <div className="text-[11px] font-bold tracking-wider text-amber-200 uppercase">
              Skenario Cepat 1-Klik
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['start_live', 'Mulai Live'],
                  ['hype', 'Momen Hype'],
                  ['sahur', 'Santai Sahur'],
                  ['wrap_up', 'Tutup Shift'],
                ] as const
              ).map(([sc, label]) => (
                <button
                  key={sc}
                  type="button"
                  disabled={busy}
                  onClick={() => trigger({ action: 'scenario', scenario: sc })}
                  className="cursor-pointer rounded-lg border border-amber-300/30 bg-slate-900/80 py-1.5 text-[10.5px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Commands quick trigger */}
          <div className="flex flex-col gap-1.5 rounded-xl border border-emerald-300/25 bg-emerald-950/25 p-2.5">
            <div className="text-[11px] font-bold tracking-wider text-emerald-200 uppercase">
              Perintah Chat Penonton
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['joget', '!joget'],
                  ['kopi', '!kopi'],
                  ['senter', '!senter'],
                  ['pantun', '!pantun'],
                ] as const
              ).map(([cmd, label]) => (
                <button
                  key={cmd}
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    trigger({
                      action: 'chat_command',
                      command: cmd,
                      username: customUser || undefined,
                    })
                  }
                  className="cursor-pointer rounded-lg border border-emerald-400/30 bg-slate-900/80 py-1.5 font-mono-num text-[10.5px] font-semibold text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Shift Subuh report + Hall of Fame */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => trigger({ action: 'dawn_report' })}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-950/45 py-2 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-900/55"
            >
              <Sunrise className="h-3.5 w-3.5 text-amber-300" />
              <span>Rekap Subuh</span>
            </button>
            <button
              type="button"
              onClick={onOpenHallOfFame}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300/35 bg-slate-900/80 py-2 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/20"
            >
              <Trophy className="h-3.5 w-3.5 text-amber-300" />
              <span>Hall of Fame</span>
            </button>
          </div>

          {/* Persistent Live Presets */}
          <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-slate-900/65 p-2.5 text-[11px]">
            <div className="font-bold tracking-wider text-slate-300 uppercase">Preset Live</div>
            <div className="flex flex-col gap-1">
              <span className="text-slate-300">Tema Kompleks</span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['normal', 'Biasa'],
                    ['agustusan', '17an'],
                    ['ramadan', 'Ramadan'],
                    ['kliwon', 'Kliwon'],
                  ] as ReadonlyArray<[VillageTheme, string]>
                ).map(([themeVal, label]) => (
                  <button
                    key={themeVal}
                    type="button"
                    onClick={() => onUpdatePresets({ theme: themeVal })}
                    className={`cursor-pointer rounded px-1.5 py-1 text-[10px] font-semibold ${
                      presets.theme === themeVal
                        ? 'bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdatePresets({ boardMessage: boardDraft.trim().slice(0, 44) });
              }}
              className="flex flex-col gap-1"
            >
              <span className="text-slate-300">Pesan Papan RT 3D</span>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={boardDraft}
                  onChange={(e) => setBoardDraft(e.target.value)}
                  maxLength={44}
                  aria-label="Pesan papan pengumuman RT"
                  placeholder="misal: Sahur bareng jam 03:00!"
                  className="min-w-0 flex-1 rounded-lg border border-white/12 bg-slate-950/80 px-2 py-1 text-[10.5px] text-white placeholder:text-slate-500 focus:border-emerald-400/70 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg border border-emerald-400/35 bg-emerald-950/70 px-2 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-900/70"
                >
                  Pasang
                </button>
              </div>
            </form>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Kecepatan Jam</span>
              <div className="flex gap-1">
                {([1, 2, 4] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onUpdatePresets({ clockSpeed: spd })}
                    className={`cursor-pointer rounded px-2 py-0.5 font-mono-num text-[10.5px] font-semibold ${
                      presets.clockSpeed === spd
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Target Like</span>
              <div className="flex gap-1">
                {([25, 50, 100] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => onUpdatePresets({ milestoneStep: step })}
                    className={`cursor-pointer rounded px-2 py-0.5 font-mono-num text-[10.5px] font-semibold ${
                      presets.milestoneStep === step
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {step}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Cuaca Awal</span>
              <div className="flex gap-1">
                {(
                  [
                    ['clear', 'Cerah'],
                    ['rain', 'Hujan'],
                  ] as const
                ).map(([w, label]) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onUpdatePresets({ defaultWeather: w })}
                    className={`cursor-pointer rounded px-2 py-0.5 text-[10.5px] font-semibold ${
                      presets.defaultWeather === w
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-slate-300">
                <Camera className="h-3 w-3 text-sky-300" />
                Sudut Kamera
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['normal', 'Normal'],
                    ['guard', 'Satpam'],
                    ['gate', 'Gerbang'],
                    ['aerial', 'Atas'],
                  ] as ReadonlyArray<[CameraPreset, string]>
                ).map(([cam, label]) => (
                  <button
                    key={cam}
                    type="button"
                    onClick={() => onUpdatePresets({ cameraPreset: cam })}
                    className={`cursor-pointer rounded px-1.5 py-1 text-[10px] font-semibold ${
                      presets.cameraPreset === cam
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-slate-300">
                <Shirt className="h-3 w-3 text-amber-300" />
                Seragam &amp; Nama Satpam
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    ['satpam', 'Biru'],
                    ['hansip', 'Hansip'],
                    ['batik', 'Batik'],
                    ['santai', 'Santai'],
                  ] as ReadonlyArray<[GuardUniform, string]>
                ).map(([u, label]) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => onUpdatePresets({ guardUniform: u })}
                    className={`cursor-pointer rounded px-1.5 py-1 text-[10px] font-semibold ${
                      presets.guardUniform === u
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdatePresets({ guardName: guardNameDraft.trim().slice(0, 20) || 'Pak Satpam' });
                }}
                className="flex gap-1"
              >
                <input
                  type="text"
                  value={guardNameDraft}
                  onChange={(e) => setGuardNameDraft(e.target.value)}
                  maxLength={20}
                  aria-label="Nama satpam custom"
                  placeholder="Nama satpam..."
                  className="min-w-0 flex-1 rounded-lg border border-white/12 bg-slate-950/80 px-2 py-1 text-[10.5px] text-white placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg border border-amber-300/35 bg-amber-500/20 px-2 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/30"
                >
                  Ubah
                </button>
              </form>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onUpdatePresets({ tickerText: tickerDraft.trim().slice(0, 120) });
              }}
              className="flex flex-col gap-1"
            >
              <span className="text-slate-300">Running Text Ticker</span>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={tickerDraft}
                  onChange={(e) => setTickerDraft(e.target.value)}
                  maxLength={120}
                  aria-label="Teks berita berjalan RT"
                  placeholder="Kosongkan untuk menyembunyikan..."
                  className="min-w-0 flex-1 rounded-lg border border-white/12 bg-slate-950/80 px-2 py-1 text-[10.5px] text-white placeholder:text-slate-500 focus:border-rose-400/70 focus:outline-none"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-950/70 px-2 py-1 text-[10px] font-semibold text-rose-100 hover:bg-rose-900/70"
                >
                  Simpan
                </button>
              </div>
            </form>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-slate-300">Auto-Demo (Pengisi Sepi)</span>
              <input
                type="checkbox"
                checked={presets.autoDemo}
                onChange={(e) => onUpdatePresets({ autoDemo: e.target.checked })}
                className="h-4 w-4 cursor-pointer accent-amber-400"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-slate-300">Filter Kata Kasar TTS</span>
              <input
                type="checkbox"
                checked={presets.profanityFilter}
                onChange={(e) => onUpdatePresets({ profanityFilter: e.target.checked })}
                className="h-4 w-4 cursor-pointer accent-emerald-400"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between">
              <span className="text-slate-300">Kamera Sinematik (Auto)</span>
              <input
                type="checkbox"
                checked={presets.directorMode}
                onChange={(e) => onUpdatePresets({ directorMode: e.target.checked })}
                className="h-4 w-4 cursor-pointer accent-sky-400"
              />
            </label>
          </div>
        </div>
      )}
    </aside>
  );
}
