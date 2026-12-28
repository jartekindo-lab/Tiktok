import { MessageSquareQuote, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BridgeGuideModal } from './components/BridgeGuideModal';
import { StageHud } from './components/StageHud';
import { TestingPanel } from './components/TestingPanel';
import { TitleOverlay } from './components/TitleOverlay';
import { PosRonda3DEngine } from './game/scene3d/engine3d';
import {
  addEventIdIfNew,
  buildGuardCommentReply,
  DEFAULT_LIVE_PRESETS,
  parseChatCommand,
} from './game/rules';
import { soundEngine } from './game/sound';
import { ttsEngine, type TtsStatusSnapshot } from './game/tts';
import type { TtsEngineMode, TtsVoice } from './game/ttsScripts';
import type {
  ClientSimulatePayload,
  KtpCardData,
  LivePresets,
  ServerGameSnapshot,
  ServerWsMessage,
  SoundboardEffect,
} from './game/types';

const AMBIENCE_STORAGE_KEY = 'pos_ronda_ambience_vol';

function readStoredAmbienceVolume(): number {
  if (typeof window === 'undefined') return 0.35;
  try {
    const rawStr = window.localStorage.getItem(AMBIENCE_STORAGE_KEY);
    if (rawStr === null || rawStr === '') return 0.35;
    const raw = Number(rawStr);
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
  } catch {
    // ignore storage errors
  }
  return 0.35;
}

const INITIAL_SNAPSHOT: ServerGameSnapshot = {
  nightMinutes: 23 * 60,
  portalEnergy: 78,
  securityStatus: 'Aman',
  weatherMode: 'clear',
  blackoutActive: false,
  totalPassed: 0,
  totalLikes: 0,
  totalDisturbances: 0,
  totalRaids: 0,
  milestoneStep: 50,
  nextMilestoneLikes: 50,
  spotlightEndsAt: 0,
  records: {
    bestPassed: 0,
    bestLikes: 0,
    totalSessions: 1,
  },
  presets: DEFAULT_LIVE_PRESETS,
  activePoll: null,
  activeTapWar: null,
  activeQuiz: null,
  activeBoss: null,
  activeTrial: null,
  dawnReport: null,
  posLevel: 0,
  giftCombo: null,
  hallOfFame: [
    {
      username: 'pak_rt_sultan',
      nickname: 'Pak RT Sultan',
      totalCoins: 120,
      totalGifts: 1,
      badge: 'Penjaga Kompleks',
    },
    {
      username: 'mbak_siti_kos',
      nickname: 'Siti Kos B',
      totalCoins: 45,
      totalGifts: 1,
      badge: 'Warga Teladan',
    },
    {
      username: 'mas_budi_ojol',
      nickname: 'Budi Ojol',
      totalCoins: 15,
      totalGifts: 1,
      badge: 'Warga Teladan',
    },
  ],
  leaderboard: [
    { username: 'pak_rt_sultan', nickname: 'Pak RT Sultan', coins: 120, lastGift: 'Topi Sultan' },
    { username: 'mbak_siti_kos', nickname: 'Siti Kos B', coins: 45, lastGift: 'Donat' },
    { username: 'mas_budi_ojol', nickname: 'Budi Ojol', coins: 15, lastGift: 'Kopi' },
  ],
  recentEvents: [
    {
      id: 'init-1',
      type: 'system',
      user: 'Pos Ronda',
      text: 'Shift malam dimulai. Portal dijaga Pak Satpam.',
      timestamp: Date.now(),
    },
  ],
  tikfinityConnected: false,
  tikfinityReconnecting: false,
  tikfinityUrl: 'ws://127.0.0.1:21213/',
  raidEndsAt: 0,
  disturbanceEndsAt: 0,
  guardSleepEndsAt: 0,
  guardCoffeeEndsAt: 0,
};

export default function App() {
  const [gameState, setGameState] = useState<'title' | 'playing'>(() => {
    if (typeof window === 'undefined') return 'title';
    return new URLSearchParams(window.location.search).get('autostart') === '1'
      ? 'playing'
      : 'title';
  });
  const [snapshot, setSnapshot] = useState<ServerGameSnapshot>(INITIAL_SNAPSHOT);
  const [wsConnected, setWsConnected] = useState(false);
  const [panelVisible, setPanelVisible] = useState(true);
  const [obsMode, setObsMode] = useState(false);
  const [hofOpen, setHofOpen] = useState(false);
  const [bridgeGuideOpen, setBridgeGuideOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [ambienceVolume, setAmbienceVolume] = useState<number>(() => readStoredAmbienceVolume());
  const [ttsState, setTtsState] = useState<TtsStatusSnapshot>(() => ttsEngine.getSnapshot());
  const [activeBanner, setActiveBanner] = useState<{
    id: number;
    title: string;
    subtitle: string;
    accent: 'amber' | 'rose' | 'emerald' | 'sky';
  } | null>(null);
  const [ktpCard, setKtpCard] = useState<KtpCardData | null>(null);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelOverlayRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PosRonda3DEngine | null>(null);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const bannerTimerRef = useRef<number | null>(null);
  const ktpTimerRef = useRef<number | null>(null);
  const duetTimerRef = useRef<number | null>(null);
  const bannerSeqRef = useRef(0);
  const guardSleepEndsAtRef = useRef(0);
  const guardAutoReplyRef = useRef(true);
  const guardNameRef = useRef('Pak Satpam');
  const lastGuardReplyAtRef = useRef(0);
  const lastUserReplyAtRef = useRef<Map<string, number>>(new Map());

  const showBanner = useCallback(
    (title: string, subtitle: string, accent: 'amber' | 'rose' | 'emerald' | 'sky') => {
      bannerSeqRef.current += 1;
      setActiveBanner({ id: bannerSeqRef.current, title, subtitle, accent });
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      bannerTimerRef.current = window.setTimeout(() => {
        setActiveBanner(null);
      }, 3400);
    },
    []
  );

  // Sync body[data-state] for accessibility/testing
  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  // Subscribe to TTS engine state updates
  useEffect(() => {
    const unsubscribe = ttsEngine.subscribe(setTtsState);
    return () => {
      unsubscribe();
      ttsEngine.dispose();
      soundEngine.stopAmbience();
    };
  }, []);

  // Sync ambience volume & weather rain hiss
  useEffect(() => {
    soundEngine.setAmbienceVolume(ambienceVolume);
  }, [ambienceVolume]);

  useEffect(() => {
    soundEngine.setRaining(snapshot.weatherMode === 'rain');
  }, [snapshot.weatherMode]);

  useEffect(() => {
    ttsEngine.setProfanityFilter(snapshot.presets.profanityFilter);
  }, [snapshot.presets.profanityFilter]);

  useEffect(() => {
    ttsEngine.setSmartSave(snapshot.presets.ttsSmartSave !== false);
  }, [snapshot.presets.ttsSmartSave]);

  useEffect(() => {
    engineRef.current?.setTtsSpeaking(ttsState.status === 'speaking');
    soundEngine.setDucked(ttsState.status === 'speaking' || ttsState.status === 'loading');
  }, [ttsState.status]);

  useEffect(() => {
    guardAutoReplyRef.current = snapshot.presets.guardAutoReply !== false;
    guardNameRef.current = snapshot.presets.guardName || 'Pak Satpam';
  }, [snapshot.presets.guardAutoReply, snapshot.presets.guardName]);

  // Mount Three.js 3D engine once
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new PosRonda3DEngine(mount, { onBanner: showBanner });
    engine.setOverlayContainer(labelOverlayRef.current);
    engineRef.current = engine;
    engine.start();

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (ktpTimerRef.current !== null) {
        window.clearTimeout(ktpTimerRef.current);
      }
      if (duetTimerRef.current !== null) {
        window.clearTimeout(duetTimerRef.current);
      }
    };
  }, [showBanner]);

  // Connect WebSocket client with auto-reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        setWsConnected(true);
        ws?.send(JSON.stringify({ type: 'state:request' }));
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
          if (msg.type === 'state:sync') {
            guardSleepEndsAtRef.current = msg.payload.guardSleepEndsAt;
            setSnapshot(msg.payload);
            engineRef.current?.syncSnapshot(msg.payload);
          } else if (msg.type === 'tiktok:event') {
            const wasSleeping = Date.now() < guardSleepEndsAtRef.current;
            guardSleepEndsAtRef.current = msg.snapshot.guardSleepEndsAt;
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            if (addEventIdIfNew(seenEventsRef.current, msg.event.id, 300)) {
              engineRef.current?.handleEvent(msg.event);
              const ev = msg.event;

              // Show funny Mini e-KTP inspection overlay card on resident comment/join
              if (ev.ktpCard) {
                setKtpCard(ev.ktpCard);
                if (ktpTimerRef.current !== null) window.clearTimeout(ktpTimerRef.current);
                ktpTimerRef.current = window.setTimeout(() => setKtpCard(null), 5200);
              }

              const isChatCmd = ev.type === 'comment' && Boolean(parseChatCommand(ev.comment || ''));
              const topSultanKey = (msg.snapshot.leaderboard[0]?.username || '').toLowerCase();
              const userKey = (ev.username || ev.nickname || 'warga').toLowerCase();
              const isVip = Boolean(ev.isVip) || (Boolean(topSultanKey) && topSultanKey === userKey);

              if (ev.type === 'follow' || ev.type === 'share' || ev.type === 'join') {
                const nick = ev.nickname || ev.username || 'warga';
                const guardLabel = guardNameRef.current;
                if (ev.type !== 'join' || (ev.visitCount || 1) > 1 || ttsEngine.isEnabled()) {
                  ttsEngine.speakSocialWelcome(ev.type, nick, guardLabel, ev.visitCount || 1);
                }
                showBanner(
                  ev.type === 'follow'
                    ? `WARGA BARU: ${nick}`
                    : ev.type === 'share'
                      ? `TERIMA KASIH SHARE!`
                      : `SELAMAT DATANG!`,
                  ev.type === 'follow'
                    ? 'Resmi follow Pos Ronda RT 04 (+2%)'
                    : ev.type === 'share'
                      ? `${nick} bagikan live ronda (+4%)`
                      : `${nick} (kunjungan ke-${ev.visitCount || 1})`,
                  ev.type === 'share' ? 'emerald' : 'sky'
                );
              } else if (ev.type === 'comment' && guardAutoReplyRef.current && !isChatCmd) {
                const nowMs = Date.now();
                const lastUserMs = lastUserReplyAtRef.current.get(userKey) || 0;
                const minGap = isVip ? 900 : 2200;
                const userGap = isVip ? 2500 : 6000;
                const canReply =
                  ttsEngine.isEnabled() &&
                  nowMs - lastGuardReplyAtRef.current >= minGap &&
                  nowMs - lastUserMs >= userGap;
                if (canReply) {
                  lastGuardReplyAtRef.current = nowMs;
                  lastUserReplyAtRef.current.set(userKey, nowMs);
                  const nick = ev.nickname || ev.username || 'warga';
                  const guardLabel = guardNameRef.current;
                  void fetch('/api/guard-reply', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      nickname: nick,
                      comment: ev.comment || 'Assalamualaikum pak',
                      isVip,
                    }),
                  })
                    .then((r) => r.json())
                    .then((data: { ok?: boolean; reply?: string }) => {
                      const replyText =
                        data?.ok && data.reply
                          ? data.reply
                          : buildGuardCommentReply(ev.comment || '', nick, {
                              guardName: guardLabel,
                            });
                      engineRef.current?.setGuardSpeech(replyText, 5.2);
                      ttsEngine.speakGuardReply(replyText, guardLabel, nick, isVip);
                    })
                    .catch(() => {
                      const fallback = buildGuardCommentReply(ev.comment || '', nick, {
                        guardName: guardLabel,
                      });
                      engineRef.current?.setGuardSpeech(fallback, 5.2);
                      ttsEngine.speakGuardReply(fallback, guardLabel, nick, isVip);
                    });
                }
              } else if (!isChatCmd) {
                ttsEngine.handleEvent(ev, { wasSleeping });
              }
            }
          } else if (msg.type === 'milestone:reached') {
            guardSleepEndsAtRef.current = msg.snapshot.guardSleepEndsAt;
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            engineRef.current?.triggerMilestoneCelebration(msg.milestone, msg.triggerUser);
            ttsEngine.speakMilestone(msg.milestone, msg.triggerUser);
          } else if (msg.type === 'blackout:changed') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            ttsEngine.speakBlackout(msg.active);
            showBanner(
              msg.active ? 'MATI LISTRIK!' : 'LISTRIK NYALA!',
              msg.active ? 'Tap layar untuk menyalakan genset!' : 'Lampu kompleks kembali terang!',
              msg.active ? 'rose' : 'emerald'
            );
          } else if (msg.type === 'poll:updated') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            if (msg.poll?.resolved) {
              ttsEngine.speakPollResult(msg.poll);
            }
          } else if (msg.type === 'tapwar:updated') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            if (msg.tapWar?.resolved) {
              ttsEngine.speakTapWarResult(msg.tapWar);
              showBanner(
                msg.tapWar.won ? 'BERHASIL DITANGKAP!' : 'KABUR!',
                msg.tapWar.won
                  ? `${msg.tapWar.targetLabel} ketangkap (+20% energi)`
                  : `${msg.tapWar.targetLabel} lolos!`,
                msg.tapWar.won ? 'emerald' : 'rose'
              );
            }
          } else if (msg.type === 'quiz:updated') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            if (msg.quiz?.resolved) {
              ttsEngine.speakQuizResult(msg.quiz);
              showBanner(
                msg.quiz.winnerName ? `JUARA: ${msg.quiz.winnerName}!` : 'WAKTU KUIS HABIS!',
                `Jawaban: ${msg.quiz.answerDisplay || '-'}`,
                msg.quiz.winnerName ? 'emerald' : 'amber'
              );
            }
          } else if (msg.type === 'boss:updated') {
            setSnapshot((prev) => {
              const prevBoss = prev.activeBoss;
              if (msg.boss && (!prevBoss || prevBoss.id !== msg.boss.id) && !msg.boss.resolved) {
                ttsEngine.speakBossAnnouncement(msg.boss, 'start');
                showBanner(`BOSS: ${msg.boss.name.toUpperCase()}!`, 'Tap layar, gift, atau komen "serang"!', 'rose');
              } else if (msg.boss?.resolved && (!prevBoss || !prevBoss.resolved)) {
                ttsEngine.speakBossAnnouncement(msg.boss, msg.boss.won ? 'win' : 'lose');
                showBanner(
                  msg.boss.won ? 'BOSS DIKALAHKAN!' : 'BOSS KABUR!',
                  msg.boss.won
                    ? `${msg.boss.name} tumbang (+25% Energi)${msg.boss.topAttacker ? ` · MVP: ${msg.boss.topAttacker}` : ''}`
                    : `${msg.boss.name} lolos sebelum waktu habis`,
                  msg.boss.won ? 'emerald' : 'rose'
                );
              }
              return msg.snapshot;
            });
            engineRef.current?.syncSnapshot(msg.snapshot);
          } else if (msg.type === 'duet:play') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            const [first, second] = msg.exchange.lines;
            if (first.speaker === 'satpam') {
              engineRef.current?.setGuardSpeech(first.text, 4.6);
            } else {
              engineRef.current?.setHansipSpeech(first.text, 4.6);
            }
            if (duetTimerRef.current !== null) window.clearTimeout(duetTimerRef.current);
            duetTimerRef.current = window.setTimeout(() => {
              if (second.speaker === 'satpam') {
                engineRef.current?.setGuardSpeech(second.text, 4.8);
              } else {
                engineRef.current?.setHansipSpeech(second.text, 4.8);
              }
            }, 3400);
            ttsEngine.speakDuetExchange(msg.exchange, guardNameRef.current);
          } else if (msg.type === 'trial:updated') {
            setSnapshot((prev) => {
              const prevTrial = prev.activeTrial;
              if (msg.trial && (!prevTrial || prevTrial.id !== msg.trial.id) && !msg.trial.resolved) {
                ttsEngine.speakTrialAnnouncement(msg.trial, 'start');
                showBanner(
                  `SIDANG: ${msg.trial.defendantName.toUpperCase()}`,
                  'Komen 1 (Push-Up) · 2 (Kopi) · 3 (Bebas)',
                  'amber'
                );
                engineRef.current?.triggerHighlightCamera(0.0, 1.5, -1.8, 3.0);
              } else if (msg.trial?.resolved && (!prevTrial || !prevTrial.resolved) && msg.trial.verdict) {
                ttsEngine.speakTrialAnnouncement(msg.trial, 'verdict');
                engineRef.current?.triggerTrialVerdict(msg.trial.defendantName, msg.trial.verdict);
                const label =
                  msg.trial.verdict === 'pushup'
                    ? 'HUKUMAN PUSH-UP!'
                    : msg.trial.verdict === 'kopi'
                      ? 'TRAKTIR KOPI PAHIT!'
                      : 'BEBAS BERSYARAT!';
                showBanner(`KETOK PALU: ${label}`, msg.trial.defendantName, msg.trial.verdict === 'bebas' ? 'emerald' : 'amber');
              }
              return msg.snapshot;
            });
            engineRef.current?.syncSnapshot(msg.snapshot);
          } else if (msg.type === 'vendor:pass') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            engineRef.current?.triggerVendorPass(msg.kind);
            ttsEngine.speakVendorPass(msg.kind);
            showBanner(
              msg.kind === 'bakso' ? 'BAKSO MALANG LEWAT!' : 'NASGOR TEK-TEK LEWAT!',
              msg.kind === 'bakso' ? 'Ting-ting! Kuah panas depan pos' : 'Tek-tek! Pedas manis depan portal',
              msg.kind === 'bakso' ? 'emerald' : 'amber'
            );
          } else if (msg.type === 'patrol:spawn') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            engineRef.current?.triggerPatrolCar();
            engineRef.current?.triggerHighlightCamera(0.0, 1.8, -1.6, 3.2);
            ttsEngine.speakPatrol(msg.triggerUser);
            showBanner('PATROLI 3D MELINTAS!', `Pengamanan atas perintah ${msg.triggerUser}`, 'sky');
          } else if (msg.type === 'fireworks:burst') {
            engineRef.current?.triggerFireworks();
          } else if (msg.type === 'command:triggered') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            engineRef.current?.triggerChatCommand(msg.command, msg.pantun);
            ttsEngine.speakCommand(msg.command, msg.nickname, msg.pantun);
            showBanner(
              `!${msg.command.toUpperCase()}!`,
              msg.pantun ? msg.pantun.slice(0, 56) + '…' : `Perintah dari ${msg.nickname}`,
              'amber'
            );
          } else if (msg.type === 'combo:milestone') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            ttsEngine.speakCombo(msg.count, msg.triggerUser);
            showBanner(`COMBO x${msg.count}!`, `Hype beruntun dari ${msg.triggerUser}!`, 'rose');
          } else if (msg.type === 'dawn:report') {
            setSnapshot(msg.snapshot);
            engineRef.current?.syncSnapshot(msg.snapshot);
            ttsEngine.speakDawnReport(msg.report);
          } else if (msg.type === 'status:tikfinity') {
            setSnapshot((prev) => ({
              ...prev,
              tikfinityConnected: msg.connected,
              tikfinityReconnecting: Boolean(msg.reconnecting),
              tikfinityUrl: msg.url,
            }));
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 1800);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [showBanner]);

  const handleStart = useCallback(() => {
    soundEngine.unlock();
    soundEngine.setAmbienceVolume(ambienceVolume);
    soundEngine.startAmbience();
    ttsEngine.unlock();
    soundEngine.playKentonganHit(1.0);
    setGameState('playing');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, [ambienceVolume]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      ttsEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleTts = useCallback(() => {
    soundEngine.unlock();
    ttsEngine.unlock();
    ttsEngine.setEnabled(!ttsEngine.isEnabled());
  }, []);

  const handleChangeTtsMode = useCallback((mode: TtsEngineMode) => {
    ttsEngine.unlock();
    ttsEngine.setMode(mode);
  }, []);

  const handleTestTts = useCallback((voice: TtsVoice) => {
    soundEngine.unlock();
    ttsEngine.unlock();
    ttsEngine.speakTest(voice);
  }, []);

  const handleSpeakManual = useCallback((text: string, voice: TtsVoice) => {
    soundEngine.unlock();
    ttsEngine.unlock();
    return ttsEngine.speakManual(text, voice);
  }, []);

  const handleStopTts = useCallback(() => {
    ttsEngine.stop();
  }, []);

  const handleSkipTts = useCallback(() => {
    ttsEngine.skipCurrent();
  }, []);

  const handleSoundboard = useCallback((effect: SoundboardEffect) => {
    soundEngine.unlock();
    soundEngine.playSoundboard(effect);
    engineRef.current?.triggerSoundboardFeedback(effect);
  }, []);

  const handleChangeAmbienceVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setAmbienceVolume(clamped);
    soundEngine.unlock();
    soundEngine.setAmbienceVolume(clamped);
    if (clamped > 0) {
      soundEngine.startAmbience();
    }
    try {
      window.localStorage.setItem(AMBIENCE_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleObsMode = useCallback(() => {
    setObsMode((prev) => !prev);
  }, []);

  const handleSimulate = useCallback(async (payload: ClientSimulatePayload) => {
    soundEngine.unlock();
    soundEngine.startAmbience();
    ttsEngine.unlock();
    if (payload.action === 'reset') {
      engineRef.current?.resetVisuals();
      ttsEngine.stop();
      guardSleepEndsAtRef.current = 0;
      seenEventsRef.current.clear();
    }
    const res = await fetch('/api/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return;
    const data = (await res.json()) as {
      ok: boolean;
      snapshot?: ServerGameSnapshot;
    };
    if (data.snapshot) {
      setSnapshot(data.snapshot);
      engineRef.current?.syncSnapshot(data.snapshot);
    }
  }, []);

  const handleToggleWeather = useCallback(() => {
    const nextWeather = snapshot.weatherMode === 'rain' ? 'clear' : 'rain';
    void handleSimulate({ action: 'weather', weatherMode: nextWeather });
  }, [snapshot.weatherMode, handleSimulate]);

  const handleSetTime = useCallback(
    (nightMinutes: number) => {
      void handleSimulate({ action: 'set_time', nightMinutes });
    },
    [handleSimulate]
  );

  const handleUpdatePresets = useCallback(
    (partial: Partial<LivePresets>) => {
      void handleSimulate({ action: 'presets', presets: partial });
    },
    [handleSimulate]
  );

  const handleDismissDawnReport = useCallback(() => {
    void handleSimulate({ action: 'dismiss_dawn_report' });
  }, [handleSimulate]);

  // Global keyboard shortcuts: H (panel), M (mute), T (TTS), R (rain), O (OBS mode), Enter/Space (start)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if (gameState === 'title' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handleStart();
        return;
      }

      if (isTyping) return;

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setPanelVisible((prev) => !prev);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleMute();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        handleToggleTts();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleToggleWeather();
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        handleToggleObsMode();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    gameState,
    handleStart,
    handleToggleMute,
    handleToggleTts,
    handleToggleWeather,
    handleToggleObsMode,
  ]);

  const handleConnectTikFinity = useCallback(async (url: string) => {
    await fetch('/api/tikfinity/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  }, []);

  const handleDisconnectTikFinity = useCallback(async () => {
    await fetch('/api/tikfinity/disconnect', {
      method: 'POST',
    });
  }, []);

  const isRaid = snapshot.securityStatus === 'Kacau';

  return (
    <main className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0c111d] p-2 sm:p-4">
      {/* Subtle ambient background vignette matching night mood */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(245,158,11,0.08),transparent_45%),radial-gradient(circle_at_75%_80%,rgba(59,130,246,0.08),transparent_50%)]"
      />

      {/* Centered Stage + Side Testing Panel */}
      <div className="relative z-10 flex h-full max-h-[920px] w-full max-w-[960px] flex-col items-center justify-center gap-4 lg:flex-row lg:items-center">
        {/* 9:16 Vertical Game Frame */}
        <section
          aria-label="Layar Game Pos Ronda Malam"
          className="relative aspect-[9/16] h-full max-h-[calc(100vh-16px)] w-auto max-w-full overflow-hidden rounded-[22px] border border-amber-200/20 bg-[#0f172a] shadow-[0_24px_70px_rgba(0,0,0,0.68)] sm:max-h-[calc(100vh-32px)]"
        >
          <div
            ref={mountRef}
            data-testid="game-canvas"
            className="h-full w-full"
          />

          {/* Crisp screen-projected 3D username tags & speech bubbles */}
          <div
            ref={labelOverlayRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
          />

          {/* CSS Siren edge flash overlay during Razia Gabungan */}
          {isRaid && (
            <>
              <div
                aria-hidden="true"
                className="animate-siren-left pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-red-500/80 to-transparent"
              />
              <div
                aria-hidden="true"
                className="animate-siren-right pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-blue-500/80 to-transparent"
              />
            </>
          )}

          {gameState === 'title' ? (
            <TitleOverlay onStart={handleStart} />
          ) : (
            <StageHud
              nightMinutes={snapshot.nightMinutes}
              securityStatus={snapshot.securityStatus}
              portalEnergy={snapshot.portalEnergy}
              leaderboard={snapshot.leaderboard}
              activeBanner={activeBanner}
              ttsState={ttsState}
              weatherMode={snapshot.weatherMode}
              blackoutActive={snapshot.blackoutActive}
              activePoll={snapshot.activePoll}
              activeTapWar={snapshot.activeTapWar}
              activeQuiz={snapshot.activeQuiz}
              activeBoss={snapshot.activeBoss}
              activeTrial={snapshot.activeTrial}
              ktpCard={ktpCard}
              dawnReport={snapshot.dawnReport}
              onDismissDawnReport={handleDismissDawnReport}
              posLevel={snapshot.posLevel}
              giftCombo={snapshot.giftCombo}
              tickerText={snapshot.presets.tickerText}
              hallOfFame={snapshot.hallOfFame}
              hallOfFameOpen={hofOpen}
              onCloseHallOfFame={() => setHofOpen(false)}
              totalLikes={snapshot.totalLikes}
              nextMilestoneLikes={snapshot.nextMilestoneLikes}
              milestoneStep={snapshot.milestoneStep}
              obsMode={obsMode}
            />
          )}
        </section>

        {/* Toggleable Testing Panel (Desktop right side / Mobile floating sheet) */}
        {gameState === 'playing' && panelVisible && (
          <div className="fixed inset-x-2 bottom-2 z-40 max-h-[62vh] lg:static lg:inset-auto lg:h-full lg:max-h-[calc(100vh-32px)] lg:w-[360px]">
            <TestingPanel
              visible={panelVisible}
              onToggleVisible={() => setPanelVisible(false)}
              muted={muted}
              onToggleMute={handleToggleMute}
              ambienceVolume={ambienceVolume}
              onChangeAmbienceVolume={handleChangeAmbienceVolume}
              weatherMode={snapshot.weatherMode}
              onToggleWeather={handleToggleWeather}
              onSetTime={handleSetTime}
              blackoutActive={snapshot.blackoutActive}
              activePoll={snapshot.activePoll}
              activeTapWar={snapshot.activeTapWar}
              activeQuiz={snapshot.activeQuiz}
              activeBoss={snapshot.activeBoss}
              activeTrial={snapshot.activeTrial}
              presets={snapshot.presets}
              onUpdatePresets={handleUpdatePresets}
              onSoundboard={handleSoundboard}
              obsMode={obsMode}
              onToggleObsMode={handleToggleObsMode}
              ttsState={ttsState}
              onToggleTts={handleToggleTts}
              onChangeTtsMode={handleChangeTtsMode}
              onTestTts={handleTestTts}
              onSpeakManual={handleSpeakManual}
              onStopTts={handleStopTts}
              onSkipTts={handleSkipTts}
              wsConnected={wsConnected}
              tikfinityConnected={snapshot.tikfinityConnected}
              tikfinityReconnecting={snapshot.tikfinityReconnecting}
              tikfinityUrl={snapshot.tikfinityUrl}
              records={snapshot.records}
              recentEvents={snapshot.recentEvents}
              onSimulate={handleSimulate}
              onConnectTikFinity={handleConnectTikFinity}
              onDisconnectTikFinity={handleDisconnectTikFinity}
              onOpenHallOfFame={() => setHofOpen(true)}
              onOpenBridgeGuide={() => setBridgeGuideOpen(true)}
            />
          </div>
        )}
      </div>

      {/* Tiny unobtrusive toggle button in corner when panel is hidden */}
      {gameState === 'playing' && !panelVisible && (
        <div className="fixed right-3 bottom-3 z-40 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleTts}
            aria-label={ttsState.enabled ? 'Matikan suara TTS' : 'Aktifkan suara TTS'}
            title="TTS [T]"
            className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold shadow-lg transition-colors ${
              ttsState.enabled
                ? 'border-emerald-400/35 bg-[#122624]/90 text-emerald-200 hover:bg-[#193532]'
                : 'border-white/15 bg-[#141c2c]/88 text-slate-300 hover:bg-[#1e2940]'
            }`}
          >
            <MessageSquareQuote className="h-3.5 w-3.5" />
            <span>TTS</span>
          </button>
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-amber-200/20 bg-[#141c2c]/88 text-amber-100 shadow-lg hover:bg-[#1e2940]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setPanelVisible(true)}
            aria-label="Tampilkan panel testing"
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-amber-200/25 bg-[#141c2c]/88 px-3 text-xs font-semibold text-amber-100 shadow-lg hover:bg-[#1e2940]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-300" />
            <span>Panel [H]</span>
          </button>
        </div>
      )}
      <BridgeGuideModal open={bridgeGuideOpen} onClose={() => setBridgeGuideOpen(false)} />
    </main>
  );
}
