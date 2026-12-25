import {
  BellRing,
  CloudRain,
  Coffee,
  EyeOff,
  Heart,
  MessageSquare,
  MessageSquareQuote,
  Monitor,
  Moon,
  Plug,
  RotateCcw,
  Sparkles,
  Square,
  Unplug,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState } from 'react';
import type { TtsStatusSnapshot } from '../game/tts';
import type { TtsEngineMode, TtsVoice } from '../game/ttsScripts';
import type {
  ClientSimulatePayload,
  DisturbanceType,
  EventFeedItem,
  NightRecords,
  SmallGiftEffect,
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
  obsMode: boolean;
  onToggleObsMode: () => void;
  ttsState: TtsStatusSnapshot;
  onToggleTts: () => void;
  onChangeTtsMode: (mode: TtsEngineMode) => void;
  onTestTts: (voice: TtsVoice) => void;
  onSpeakManual: (text: string, voice: TtsVoice) => boolean;
  onStopTts: () => void;
  wsConnected: boolean;
  tikfinityConnected: boolean;
  tikfinityReconnecting: boolean;
  tikfinityUrl: string;
  records: NightRecords;
  recentEvents: EventFeedItem[];
  onSimulate: (payload: ClientSimulatePayload) => Promise<void>;
  onConnectTikFinity: (url: string) => Promise<void>;
  onDisconnectTikFinity: () => Promise<void>;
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
  obsMode,
  onToggleObsMode,
  ttsState,
  onToggleTts,
  onChangeTtsMode,
  onTestTts,
  onSpeakManual,
  onStopTts,
  wsConnected,
  tikfinityConnected,
  tikfinityReconnecting,
  tikfinityUrl,
  records,
  recentEvents,
  onSimulate,
  onConnectTikFinity,
  onDisconnectTikFinity,
}: TestingPanelProps) {
  const [customUser, setCustomUser] = useState('');
  const [customComment, setCustomComment] = useState('');
  const [smallMode, setSmallMode] = useState<SmallGiftEffect>('sleep');
  const [disturbMode, setDisturbMode] = useState<DisturbanceType | 'random'>('random');
  const [ttsVoice, setTtsVoice] = useState<TtsVoice>('Charon');
  const [manualSpeech, setManualSpeech] = useState('');
  const [bridgeInput, setBridgeInput] = useState(tikfinityUrl);
  const [bridgeMessage, setBridgeMessage] = useState('');
  const [busy, setBusy] = useState(false);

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
      className="ronda-scroll flex h-full max-h-[840px] w-full flex-col gap-2 overflow-y-auto rounded-2xl border border-amber-200/16 bg-[#131b2b]/95 p-3 text-slate-100 shadow-2xl lg:w-[360px]"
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

      {/* Weather & Time-of-Day quick controls */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-2.5 py-1.5">
        <button
          type="button"
          onClick={onToggleWeather}
          aria-pressed={weatherMode === 'rain'}
          title="Ubah cuaca [R]"
          className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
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
              className="cursor-pointer rounded-md border border-white/10 bg-slate-800/80 px-2 py-1 font-mono-num text-[10.5px] font-medium text-slate-200 transition-colors hover:border-amber-300/40 hover:text-amber-100"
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

      {/* Large Gift */}
        <button
          type="button"
          disabled={busy}
          onClick={() => trigger({ action: 'gift_large', username: customUser || undefined })}
          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-rose-400/50 bg-rose-700/80 px-3 py-1.5 text-left text-[13px] font-bold whitespace-nowrap text-white shadow-md transition-colors hover:bg-rose-600 disabled:opacity-60"
        >
          <span className="flex items-center gap-2 truncate">
            <BellRing className="h-4 w-4 shrink-0 text-amber-200" />
            <span>Simulasi Gift Besar (Razia)</span>
          </span>
          <span className="font-mono-num shrink-0 text-[11px] text-rose-100">500</span>
        </button>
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
          <button
            type="button"
            onClick={onToggleTts}
            aria-pressed={ttsState.enabled}
            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
              ttsState.enabled
                ? 'border-emerald-400/40 bg-emerald-950/70 text-emerald-200 hover:bg-emerald-900/70'
                : 'border-white/15 bg-slate-800/80 text-slate-300 hover:bg-slate-700'
            }`}
          >
            {ttsState.enabled ? 'Aktif [T]' : 'Mati [T]'}
          </button>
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
            <button
              type="button"
              onClick={onStopTts}
              aria-label="Hentikan suara TTS"
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-950/75 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/80"
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </button>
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
        <p className="text-[10.5px] leading-snug text-slate-400">
          Webhook lokal: <span className="font-mono-num text-slate-200">POST /api/webhook/tikfinity</span>
        </p>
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
    </aside>
  );
}
