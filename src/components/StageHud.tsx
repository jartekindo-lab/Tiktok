import {
  BarChart3,
  Clock,
  CloudRain,
  Crown,
  Heart,
  HelpCircle,
  Moon,
  Radio,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Swords,
  Sunrise,
  Trophy,
  Volume2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { formatNightClock } from '../game/rules';
import type { TtsStatusSnapshot } from '../game/tts';
import type {
  DawnReport,
  GiftComboState,
  HallOfFameEntry,
  LivePoll,
  LiveQuizState,
  SecurityStatus,
  SultanEntry,
  TapWarState,
  WeatherMode,
} from '../game/types';

interface StageHudProps {
  nightMinutes: number;
  securityStatus: SecurityStatus;
  portalEnergy: number;
  leaderboard: SultanEntry[];
  activeBanner: {
    id: number;
    title: string;
    subtitle: string;
    accent: 'amber' | 'rose' | 'emerald' | 'sky';
  } | null;
  ttsState?: TtsStatusSnapshot;
  weatherMode?: WeatherMode;
  blackoutActive?: boolean;
  activePoll?: LivePoll | null;
  activeTapWar?: TapWarState | null;
  activeQuiz?: LiveQuizState | null;
  dawnReport?: DawnReport | null;
  onDismissDawnReport?: () => void;
  posLevel?: number;
  giftCombo?: GiftComboState | null;
  tickerText?: string;
  hallOfFame?: HallOfFameEntry[];
  hallOfFameOpen?: boolean;
  onCloseHallOfFame?: () => void;
  totalLikes?: number;
  nextMilestoneLikes?: number;
  milestoneStep?: number;
  obsMode?: boolean;
}

const STATUS_STYLE: Record<
  SecurityStatus,
  { label: string; textClass: string; borderClass: string; bgClass: string }
> = {
  Aman: {
    label: 'Aman',
    textClass: 'text-emerald-200',
    borderClass: 'border-emerald-400/35',
    bgClass: 'bg-emerald-950/75',
  },
  Waspada: {
    label: 'Waspada',
    textClass: 'text-amber-200',
    borderClass: 'border-amber-400/45',
    bgClass: 'bg-amber-950/75',
  },
  Kacau: {
    label: 'Kacau',
    textClass: 'text-rose-100',
    borderClass: 'border-rose-400/70',
    bgClass: 'bg-rose-900/85',
  },
};

const BANNER_ACCENT = {
  amber: 'border-amber-400/60 bg-[#2a1f14]/92 text-amber-100',
  rose: 'border-rose-400/75 bg-[#3b1219]/94 text-rose-50',
  emerald: 'border-emerald-400/60 bg-[#102922]/92 text-emerald-100',
  sky: 'border-sky-400/60 bg-[#122238]/92 text-sky-100',
};

export function StageHud({
  nightMinutes,
  securityStatus,
  portalEnergy,
  leaderboard,
  activeBanner,
  ttsState,
  weatherMode = 'clear',
  blackoutActive = false,
  activePoll = null,
  activeTapWar = null,
  activeQuiz = null,
  dawnReport = null,
  onDismissDawnReport,
  posLevel = 0,
  giftCombo = null,
  tickerText = '',
  hallOfFame = [],
  hallOfFameOpen = false,
  onCloseHallOfFame,
  totalLikes = 0,
  nextMilestoneLikes = 50,
  milestoneStep = 50,
  obsMode = false,
}: StageHudProps) {
  const status = STATUS_STYLE[securityStatus];
  const energyPct = Math.max(0, Math.min(100, Math.round(portalEnergy)));
  const energyFill =
    energyPct < 28 ? 'bg-rose-400' : energyPct < 55 ? 'bg-amber-400' : 'bg-emerald-400';
  const step = Math.max(1, milestoneStep);
  const milestonePrev = Math.max(0, nextMilestoneLikes - step);
  const milestonePct = Math.max(
    0,
    Math.min(100, Math.round(((totalLikes - milestonePrev) / step) * 100))
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3">
      <div className="flex flex-col gap-2.5">
        {/* Top row: Night Clock + Security Status */}
        <div className="flex items-stretch justify-between gap-2.5">
          <div className="flex items-center gap-2.5 rounded-2xl border border-indigo-200/20 bg-slate-900/55 px-3.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md">
            <Clock className="h-5 w-5 shrink-0 text-sky-300" aria-hidden="true" />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-[10px] font-medium tracking-wider text-slate-300/80 uppercase">
                <span>Jam Malam</span>
                {weatherMode === 'rain' ? (
                  <CloudRain
                    data-testid="weather-indicator"
                    className="h-3 w-3 text-sky-300"
                    aria-label="Hujan"
                  />
                ) : (
                  <Moon
                    data-testid="weather-indicator"
                    className="h-3 w-3 text-amber-200/85"
                    aria-label="Cerah"
                  />
                )}
              </div>
              <div
                data-testid="night-clock"
                className="font-mono-num text-lg font-bold leading-none text-white"
              >
                {formatNightClock(nightMinutes)}
              </div>
            </div>
          </div>

          <div
            data-testid="security-status"
            className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md ${status.bgClass} ${status.borderClass}`}
          >
            {securityStatus === 'Aman' && (
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
            )}
            {securityStatus === 'Waspada' && (
              <ShieldQuestion className="h-5 w-5 shrink-0 text-amber-300" aria-hidden="true" />
            )}
            {securityStatus === 'Kacau' && (
              <ShieldAlert className="h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
            )}
            <div className="leading-tight">
              <div className="text-[10px] font-medium tracking-wider text-white/70 uppercase">
                Keamanan
              </div>
              <div className={`font-display text-base font-bold leading-none ${status.textClass}`}>
                {status.label}
              </div>
            </div>
          </div>
        </div>

        {/* Energy bar + Compact Leaderboard */}
        <div className="flex items-start justify-between gap-2.5">
          {/* Top Warga Sultan */}
          <div
            aria-label="Top Warga Sultan"
            className="w-[57%] rounded-2xl border border-slate-200/18 bg-slate-900/50 px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md"
          >
            <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-amber-300 uppercase">
              <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Top Warga Sultan</span>
            </div>
            <ol className="flex flex-col gap-1 text-[11.5px] leading-snug">
              {leaderboard.slice(0, 3).map((entry, idx) => (
                <li
                  key={entry.username}
                  className="flex items-center justify-between gap-2 text-slate-100"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="font-mono-num text-amber-200/90">{idx + 1}.</span>
                    {entry.avatarUrl ? (
                      <img
                        src={entry.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-amber-300/60"
                      />
                    ) : (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400/85 text-[9px] font-bold text-slate-950">
                        {(entry.nickname || entry.username).slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="truncate">{entry.nickname}</span>
                  </span>
                  <span className="font-mono-num shrink-0 font-semibold text-amber-100">
                    {entry.coins}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* Portal Energy + Like Milestone */}
          <div className="w-[41%] rounded-2xl border border-slate-200/18 bg-slate-900/50 px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md">
            <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold tracking-wider text-slate-200/90 uppercase">
              <span className="flex items-center gap-1">
                <Zap className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Portal
              </span>
              <span data-testid="portal-energy" className="font-mono-num text-white">
                {energyPct}%
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full border border-white/10 bg-slate-950/70 p-[1px]">
              <div
                className={`h-full rounded-full transition-all duration-200 ${energyFill} shadow-[0_0_10px_rgba(52,211,153,0.55)]`}
                style={{ width: `${energyPct}%` }}
              />
            </div>

            <div className="mt-2 flex items-center justify-between text-[9.5px] font-semibold tracking-wide text-pink-100/90">
              <span className="flex items-center gap-1">
                <Heart className="h-2.5 w-2.5 text-pink-300" aria-hidden="true" />
                <span>Target</span>
              </span>
              <span data-testid="like-milestone" className="font-mono-num text-pink-100">
                {totalLikes}/{nextMilestoneLikes}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-950/75">
              <div
                className="h-full rounded-full bg-gradient-to-r from-pink-400 to-amber-300 transition-all duration-200"
                style={{ width: `${milestonePct}%` }}
              />
            </div>
            {posLevel > 0 && (
              <div
                data-testid="pos-level-badge"
                className="mt-1.5 text-center text-[9.5px] font-bold tracking-wide text-amber-200"
              >
                ★ POS LV.{posLevel} {posLevel === 3 ? 'SULTAN' : posLevel === 2 ? 'VIP' : 'PRO'}
              </div>
            )}
          </div>
        </div>

        {/* Gift Combo Streak badge */}
        {giftCombo && giftCombo.count >= 2 && !dawnReport && (
          <div
            data-testid="gift-combo-badge"
            className="mx-auto flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-gradient-to-r from-rose-700/95 via-amber-600/95 to-rose-700/95 px-3.5 py-1 text-[11px] font-black tracking-wide text-white shadow-lg"
          >
            <Zap className="h-3.5 w-3.5 fill-yellow-200 text-yellow-200" aria-hidden="true" />
            <span>
              COMBO x{giftCombo.count}! · {giftCombo.lastUser}
            </span>
          </div>
        )}

        {/* Blackout status notice */}
        {blackoutActive && (
          <div
            data-testid="blackout-badge"
            className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/60 bg-slate-950/90 px-3 py-1 text-[11px] font-bold text-amber-200 shadow-lg"
          >
            <ZapOff className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>PLN Padam — Tap layar nyalakan genset!</span>
          </div>
        )}

        {/* Live chat poll overlay */}
        {activePoll && !dawnReport && (
          <div
            data-testid="live-poll-card"
            className="rounded-xl border border-sky-300/35 bg-slate-950/82 px-3 py-2 shadow-lg backdrop-blur-md"
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-sky-200 uppercase">
              <span className="flex items-center gap-1 truncate">
                <BarChart3 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{activePoll.question}</span>
              </span>
              <span className="font-mono-num shrink-0 text-amber-200">
                {activePoll.resolved
                  ? activePoll.winner === 'A'
                    ? '✓ #1'
                    : activePoll.winner === 'B'
                      ? '✓ #2'
                      : 'SERI'
                  : 'LIVE'}
              </span>
            </div>
            {(() => {
              const total = Math.max(1, activePoll.votesA + activePoll.votesB);
              const pctA = Math.round((activePoll.votesA / total) * 100);
              const pctB = activePoll.votesA + activePoll.votesB === 0 ? 0 : 100 - pctA;
              return (
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="overflow-hidden rounded-md bg-slate-900/90 px-1.5 py-1">
                    <div className="flex justify-between gap-1 font-semibold text-emerald-200">
                      <span className="truncate">1. {activePoll.optionA}</span>
                      <span className="font-mono-num">{activePoll.votesA}</span>
                    </div>
                    <div className="mt-0.5 h-1 rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all duration-200"
                        style={{ width: `${pctA}%` }}
                      />
                    </div>
                  </div>
                  <div className="overflow-hidden rounded-md bg-slate-900/90 px-1.5 py-1">
                    <div className="flex justify-between gap-1 font-semibold text-rose-200">
                      <span className="truncate">2. {activePoll.optionB}</span>
                      <span className="font-mono-num">{activePoll.votesB}</span>
                    </div>
                    <div className="mt-0.5 h-1 rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-rose-400 transition-all duration-200"
                        style={{ width: `${pctB}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
        {/* Tap War chase mini-game progress bar */}
        {activeTapWar && !dawnReport && (
          <div
            data-testid="tap-war-card"
            className={`rounded-xl border px-3 py-2 shadow-lg backdrop-blur-md ${
              activeTapWar.resolved
                ? activeTapWar.won
                  ? 'border-emerald-400/60 bg-emerald-950/88'
                  : 'border-rose-400/60 bg-rose-950/88'
                : 'border-amber-400/55 bg-slate-950/85'
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px] font-bold">
              <span className="flex items-center gap-1 truncate text-amber-200">
                <Swords className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                <span className="truncate">Kejar {activeTapWar.targetLabel}!</span>
              </span>
              <span className="font-mono-num shrink-0 text-white">
                {activeTapWar.resolved
                  ? activeTapWar.won
                    ? 'TERTANGKAP!'
                    : 'KABUR!'
                  : `${activeTapWar.progress}/${activeTapWar.goal}`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
              <div
                className={`h-full rounded-full transition-all duration-200 ${
                  activeTapWar.won
                    ? 'bg-emerald-400'
                    : activeTapWar.resolved
                      ? 'bg-rose-400'
                      : 'bg-gradient-to-r from-amber-400 to-rose-400'
                }`}
                style={{
                  width: `${Math.min(100, Math.round((activeTapWar.progress / Math.max(1, activeTapWar.goal)) * 100))}%`,
                }}
              />
            </div>
            {!activeTapWar.resolved && (
              <div className="mt-1 text-[9.5px] text-amber-100/85">
                Tap layar atau komen &ldquo;tangkap&rdquo; / &ldquo;kejar&rdquo; bareng!
              </div>
            )}
          </div>
        )}

        {/* Live Quiz / Tebak Receh Ronda card */}
        {activeQuiz && !dawnReport && (
          <div
            data-testid="live-quiz-card"
            className="rounded-xl border border-violet-300/45 bg-slate-950/86 px-3 py-2 shadow-lg backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold tracking-wider text-violet-200 uppercase">
              <span className="flex items-center gap-1">
                <HelpCircle className="h-3.5 w-3.5 shrink-0 text-violet-300" aria-hidden="true" />
                <span>Kuis Ronda</span>
              </span>
              <span className="font-mono-num shrink-0 text-amber-200">
                {activeQuiz.resolved ? 'SELESAI' : '+25 koin'}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold leading-snug text-white">
              {activeQuiz.question}
            </div>
            {activeQuiz.resolved ? (
              <div className="mt-1 text-[10px] font-medium text-emerald-200">
                {activeQuiz.winnerName
                  ? `Pemenang: ${activeQuiz.winnerName} · Jawaban: ${activeQuiz.answerDisplay}`
                  : `Jawaban: ${activeQuiz.answerDisplay}`}
              </div>
            ) : (
              <div className="mt-0.5 text-[9.5px] text-violet-200/80">
                Petunjuk: {activeQuiz.hint}
              </div>
            )}
          </div>
        )}

        {/* Transient Event Toast in normal flow so it never overlaps blackout or poll cards */}
        {activeBanner && !dawnReport && (
          <div
            key={activeBanner.id}
            role="status"
            aria-live="polite"
            className={`animate-event-banner pointer-events-none mx-auto w-[90%] max-w-[320px] rounded-xl border px-3.5 py-2 text-center shadow-lg ${BANNER_ACCENT[activeBanner.accent]}`}
          >
            <div className="font-display text-sm font-bold leading-tight">{activeBanner.title}</div>
            <div className="mt-0.5 truncate text-[11px] opacity-90">{activeBanner.subtitle}</div>
          </div>
        )}
      </div>

      {/* Dawn Report (05:00) summary modal */}
      {dawnReport && (
        <div
          data-testid="dawn-report-modal"
          className="pointer-events-auto absolute inset-x-4 top-1/2 z-30 -translate-y-1/2 rounded-2xl border border-amber-300/50 bg-[#121a2d]/95 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-center gap-2 text-amber-300">
            <Sunrise className="h-5 w-5" aria-hidden="true" />
            <h3 className="font-display text-base font-bold tracking-wide">
              Laporan Shift #{dawnReport.shiftNumber}
            </h3>
          </div>
          <p className="mt-0.5 text-center text-[11px] text-amber-100/80">
            Jam 05:00 Subuh · Pos Ronda Selesai!
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/85 p-2">
              <div className="font-mono-num text-lg font-bold text-emerald-300">
                {dawnReport.totalPassed}
              </div>
              <div className="text-[10px] text-slate-300">
                Warga Lolos {dawnReport.newPassedRecord ? '★ REKOR' : ''}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/85 p-2">
              <div className="font-mono-num text-lg font-bold text-pink-300">
                {dawnReport.totalLikes}
              </div>
              <div className="text-[10px] text-slate-300">
                Tap Layar {dawnReport.newLikesRecord ? '★ REKOR' : ''}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/85 p-2">
              <div className="font-mono-num text-base font-bold text-sky-300">
                {dawnReport.totalDisturbances}
              </div>
              <div className="text-[10px] text-slate-300">Gangguan</div>
            </div>
            <div className="rounded-xl bg-slate-900/85 p-2">
              <div className="font-mono-num text-base font-bold text-rose-300">
                {dawnReport.totalRaids}
              </div>
              <div className="text-[10px] text-slate-300">Razia</div>
            </div>
          </div>

          {dawnReport.topSultan && (
            <div className="mt-2.5 flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-950/45 px-3 py-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                Top Sultan
              </span>
              <span className="truncate font-bold text-white">
                {dawnReport.topSultan.nickname} ({dawnReport.topSultan.coins})
              </span>
            </div>
          )}

          {onDismissDawnReport && (
            <button
              type="button"
              onClick={onDismissDawnReport}
              className="mt-3 w-full cursor-pointer rounded-xl bg-amber-400 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300"
            >
              Lanjut Shift Baru
            </button>
          )}
        </div>
      )}

      {/* Hall of Fame permanent cross-shift modal */}
      {hallOfFameOpen && (
        <div
          data-testid="hof-modal"
          className="pointer-events-auto absolute inset-x-4 top-1/2 z-30 -translate-y-1/2 rounded-2xl border border-amber-300/55 bg-[#121a2d]/96 p-4 text-slate-100 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div className="flex items-center gap-1.5 text-amber-300">
              <Trophy className="h-4.5 w-4.5" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold tracking-wide">Hall of Fame RT 04</h3>
            </div>
            {onCloseHallOfFame && (
              <button
                type="button"
                onClick={onCloseHallOfFame}
                aria-label="Tutup Hall of Fame"
                className="cursor-pointer rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <ol className="ronda-scroll mt-2.5 flex max-h-60 flex-col gap-1.5 overflow-y-auto pr-1 text-[11px]">
            {hallOfFame.map((item, idx) => (
              <li
                key={item.username}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-slate-900/80 px-2.5 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="font-mono-num text-[11px] font-bold text-amber-300">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-white">{item.nickname}</div>
                    <div className="text-[9.5px] text-emerald-300">{item.badge}</div>
                  </div>
                </div>
                <span className="font-mono-num shrink-0 font-bold text-amber-200">
                  {item.totalCoins}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Subtle live TTS subtitle caption when speaking */}
      {ttsState &&
        (ttsState.status === 'speaking' || ttsState.status === 'loading') &&
        ttsState.currentText && (
          <div
            data-testid="tts-caption"
            aria-live="polite"
            className={`pointer-events-none absolute inset-x-3 z-20 flex items-start gap-2 rounded-xl border border-amber-300/35 bg-[#111928]/92 px-3 py-2 text-[11px] leading-snug text-amber-50 shadow-lg ${
              tickerText.trim()
                ? obsMode
                  ? 'bottom-10'
                  : 'bottom-16'
                : obsMode
                  ? 'bottom-3'
                  : 'bottom-9'
            }`}
          >
            <Volume2
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300 ${
                ttsState.status === 'speaking' ? 'animate-pulse' : 'opacity-65'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <span className="font-semibold text-amber-300">{ttsState.speakerLabel}: </span>
              <span className="text-slate-100">{ttsState.currentText}</span>
            </div>
          </div>
        )}

      {/* Bottom stacked area: Running Text Ticker + safe margin keyword bar */}
      <div className="flex flex-col gap-1">
        {tickerText.trim() && (
          <div
            data-testid="running-ticker"
            className="flex items-center overflow-hidden rounded-lg border border-amber-300/35 bg-[#141c2c]/88 text-[10.5px] font-semibold text-amber-100 shadow-md"
          >
            <span className="flex shrink-0 items-center gap-1 bg-rose-700 px-2 py-0.5 text-[9.5px] font-black tracking-wider text-white uppercase">
              <Radio className="h-2.5 w-2.5" aria-hidden="true" />
              INFO RT
            </span>
            <div className="min-w-0 flex-1 overflow-hidden py-0.5">
              <span className="animate-ticker-marquee px-4">{tickerText}</span>
            </div>
          </div>
        )}

        {!obsMode && (
          <div
            data-testid="hud-bottom-bar"
            className="flex items-center justify-between rounded-lg bg-slate-950/65 px-2.5 py-1 text-[10.5px] font-medium text-amber-100/90 backdrop-blur-[2px]"
          >
            <span className="truncate">
              Komen: &ldquo;assalamualaikum&rdquo; / !joget / !pantun
            </span>
            <span className="shrink-0 font-mono-num text-amber-200/90">
              T: TTS · O: OBS · H: Panel
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
