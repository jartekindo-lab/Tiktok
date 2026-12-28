import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import WebSocket, { WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_LIVE_PRESETS,
  SAMPLE_COMMENTS,
  SAMPLE_USERS,
  SCENARIO_CONFIGS,
  addEventIdIfNew,
  advanceNightClock,
  applyBossDamage,
  applyLikeEnergy,
  buildGuardCommentReply,
  censorProfanity,
  computePosLevel,
  createBossBattle,
  createPoll,
  createTapWar,
  createTrial,
  drainEnergy,
  generateFunnyKtp,
  matchesBossAttackKeyword,
  matchesCatchKeyword,
  matchesQuizAnswer,
  nextGiftCombo,
  normalizeIncomingTikFinityPayload,
  parseChatCommand,
  parsePollVote,
  parseTrialVote,
  pickDuetExchange,
  pickKtpInspection,
  pickPantun,
  pickQuizQuestion,
  pickRandomDisturbance,
  pickSmallGiftEffect,
  resolveLikeMilestone,
  resolvePollWinner,
  resolveResidentRank,
  resolveSecurityStatus,
  resolveTrialVerdict,
  updateHallOfFame,
  updateLeaderboard,
} from './src/game/rules';
import {
  ALLOWED_TTS_VOICES,
  MAX_TTS_TEXT_LENGTH,
  normalizeTtsCachePhrase,
  sanitizeForSpeech,
  type TtsVoice,
} from './src/game/ttsScripts';
import type {
  BossBattleState,
  BossKind,
  CameraPreset,
  ChatCommandKind,
  ClientSimulatePayload,
  DawnReport,
  DuetExchange,
  EventFeedItem,
  GiftComboState,
  GuardUniform,
  HallOfFameEntry,
  LivePoll,
  LivePresets,
  LiveQuizState,
  NightRecords,
  ScenarioPresetKind,
  ServerGameSnapshot,
  ServerWsMessage,
  SultanEntry,
  TapWarState,
  TikTokGameEvent,
  TrialState,
  TrialVerdict,
  VendorCartKind,
  VillageTheme,
  WeatherMode,
} from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_TIKFINITY_WS_URL = process.env.TIKFINITY_WS_URL || 'ws://127.0.0.1:21213/';

// Persistent runtime storage paths
const DATA_DIR = path.resolve(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'ronda-state.json');
const TTS_CACHE_DIR = path.join(DATA_DIR, 'tts-cache');

function ensureDataDirs(): void {
  try {
    fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
  } catch {
    // ignore if read-only filesystem
  }
}
ensureDataDirs();

// Dedicated v1beta client required for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 9000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const textAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 5500,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});
let replyModelCooldownUntil = 0;
const replyRateBuckets = new Map<string, number[]>();

function checkReplyRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (replyRateBuckets.get(clientKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 24) {
    replyRateBuckets.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  replyRateBuckets.set(clientKey, recent);
  return true;
}

const ttsCache = new Map<string, { data: string; mimeType: string }>();
const ttsNormalizedCache = new Map<string, string>();
const TTS_CACHE_MAX = 120;
const ttsRateBuckets = new Map<string, number[]>();
const TTS_MODEL_COOLDOWN_MS = 10 * 60_000;
const ttsModelCooldownUntil: Record<'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts', number> = {
  'gemini-3.8-flash-lite-tts': 0,
  'gemini-3.8-flash-tts': 0,
};

function ttsDiskKey(cacheKey: string): string {
  return crypto.createHash('sha1').update(cacheKey).digest('hex');
}

function readTtsDiskCache(cacheKey: string): { data: string; mimeType: string } | null {
  try {
    const file = path.join(TTS_CACHE_DIR, `${ttsDiskKey(cacheKey)}.wav`);
    if (!fs.existsSync(file)) return null;
    const buf = fs.readFileSync(file);
    if (buf.length < 44) return null;
    return { data: buf.toString('base64'), mimeType: 'audio/wav' };
  } catch {
    return null;
  }
}

function writeTtsDiskCache(cacheKey: string, base64Data: string): void {
  try {
    const file = path.join(TTS_CACHE_DIR, `${ttsDiskKey(cacheKey)}.wav`);
    fs.writeFileSync(file, Buffer.from(base64Data, 'base64'));
  } catch {
    // ignore disk cache write errors
  }
}

function checkTtsRateLimit(ip: string, now = Date.now()): boolean {
  const windowMs = 10_000;
  const maxHits = 12;
  const recent = (ttsRateBuckets.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxHits) {
    ttsRateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  ttsRateBuckets.set(ip, recent);
  if (ttsRateBuckets.size > 100) {
    const oldest = ttsRateBuckets.keys().next().value;
    if (oldest) ttsRateBuckets.delete(oldest);
  }
  return true;
}

const DEFAULT_LEADERBOARD: SultanEntry[] = [
  { username: 'pak_rt_sultan', nickname: 'Pak RT Sultan', coins: 120, lastGift: 'Topi Sultan' },
  { username: 'mbak_siti_kos', nickname: 'Siti Kos B', coins: 45, lastGift: 'Donat' },
  { username: 'mas_budi_ojol', nickname: 'Budi Ojol', coins: 15, lastGift: 'Kopi' },
];

// --- Server-Authoritative Persistent Game State ---
let nightMinutes = 23 * 60; // 23:00
let portalEnergy = 78;
let weatherMode: WeatherMode = 'clear';
let blackoutActive = false;
let totalPassed = 0;
let totalLikes = 0;
let totalDisturbances = 0;
let totalRaids = 0;
let shiftCoins = 0;
let lastEventAt = Date.now();
let giftCombo: GiftComboState | null = null;
let presets: LivePresets = { ...DEFAULT_LIVE_PRESETS };
let activePoll: LivePoll | null = null;
let pollClearAt = 0;
const pollVoters = new Set<string>();
let activeTapWar: TapWarState | null = null;
let tapWarClearAt = 0;
let activeQuiz: LiveQuizState | null = null;
let activeQuizKeywords: string[] = [];
let activeQuizAnswer = '';
let quizClearAt = 0;
let lastQuizId = '';
let dawnReport: DawnReport | null = null;
let shiftNumber = 1;
let records: NightRecords = {
  bestPassed: 0,
  bestLikes: 0,
  totalSessions: 1,
};
let leaderboard: SultanEntry[] = DEFAULT_LEADERBOARD.map((e) => ({ ...e }));
let hallOfFame: HallOfFameEntry[] = [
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
];
let recentEvents: EventFeedItem[] = [
  {
    id: 'boot-1',
    type: 'system',
    user: 'Pos Ronda',
    text: 'Shift malam dimulai. Portal dijaga Pak Satpam.',
    timestamp: Date.now(),
  },
];

let raidEndsAt = 0;
let disturbanceEndsAt = 0;
let guardSleepEndsAt = 0;
let guardCoffeeEndsAt = 0;
let spotlightEndsAt = 0;

let visitCounts: Record<string, number> = {};
let activeBoss: BossBattleState | null = null;
let bossClearAt = 0;
const bossAttackers = new Map<string, number>();
let activeTrial: TrialState | null = null;
let trialClearAt = 0;
const trialVoters = new Set<string>();
let lastDuetAt = Date.now();
let lastVendorPassAt = Date.now();
let vendorToggle: VendorCartKind = 'bakso';

let tikfinityUrl = DEFAULT_TIKFINITY_WS_URL;
let tikfinityConnected = false;
let tikfinityReconnecting = false;
let tikfinityDesired = false;
let tikfinityRetryAttempt = 0;
let tikfinityRetryTimer: ReturnType<typeof setTimeout> | null = null;
let tikfinitySocket: WebSocket | null = null;

const seenEventIds = new Set<string>();
let simCounter = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function loadPersistedState(): void {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as Partial<{
      leaderboard: SultanEntry[];
      hallOfFame: HallOfFameEntry[];
      records: NightRecords;
      presets: Partial<LivePresets>;
      weatherMode: WeatherMode;
      totalPassed: number;
      totalLikes: number;
      visitCounts: Record<string, number>;
    }>;
    if (raw.visitCounts && typeof raw.visitCounts === 'object') {
      const next: Record<string, number> = {};
      for (const [k, v] of Object.entries(raw.visitCounts).slice(0, 400)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) next[k.toLowerCase().slice(0, 24)] = Math.floor(n);
      }
      visitCounts = next;
    }
    if (Array.isArray(raw.leaderboard) && raw.leaderboard.length > 0) {
      leaderboard = raw.leaderboard.slice(0, 3).map((e) => ({
        username: String(e.username || 'warga'),
        nickname: String(e.nickname || e.username || 'Warga'),
        coins: Math.max(0, Number(e.coins || 0)),
        lastGift: String(e.lastGift || 'Gift'),
        avatarUrl: typeof e.avatarUrl === 'string' ? e.avatarUrl : undefined,
      }));
    }
    if (Array.isArray(raw.hallOfFame) && raw.hallOfFame.length > 0) {
      hallOfFame = raw.hallOfFame.slice(0, 10).map((e) => ({
        username: String(e.username || 'warga'),
        nickname: String(e.nickname || e.username || 'Warga'),
        totalCoins: Math.max(0, Number(e.totalCoins || 0)),
        totalGifts: Math.max(1, Number(e.totalGifts || 1)),
        badge: String(e.badge || 'Warga Teladan'),
        avatarUrl: typeof e.avatarUrl === 'string' ? e.avatarUrl : undefined,
      }));
    }
    if (raw.records && typeof raw.records === 'object') {
      records = {
        bestPassed: Math.max(0, Number(raw.records.bestPassed || 0)),
        bestLikes: Math.max(0, Number(raw.records.bestLikes || 0)),
        totalSessions: Math.max(1, Number(raw.records.totalSessions || 1) + 1),
      };
      shiftNumber = records.totalSessions;
    }
    if (raw.presets && typeof raw.presets === 'object') {
      const p = raw.presets;
      const validThemes: VillageTheme[] = ['normal', 'agustusan', 'ramadan', 'kliwon'];
      const validUniforms: GuardUniform[] = ['satpam', 'hansip', 'batik', 'santai'];
      const validCams: CameraPreset[] = ['normal', 'guard', 'gate', 'aerial'];
      presets = {
        clockSpeed: p.clockSpeed === 2 || p.clockSpeed === 4 ? p.clockSpeed : 1,
        milestoneStep: p.milestoneStep === 25 || p.milestoneStep === 100 ? p.milestoneStep : 50,
        defaultWeather: p.defaultWeather === 'rain' ? 'rain' : 'clear',
        profanityFilter: p.profanityFilter !== false,
        directorMode: p.directorMode !== false,
        theme: validThemes.includes(p.theme as VillageTheme) ? (p.theme as VillageTheme) : 'normal',
        boardMessage: typeof p.boardMessage === 'string' ? p.boardMessage.trim().slice(0, 48) : '',
        autoDemo: Boolean(p.autoDemo),
        tickerText: typeof p.tickerText === 'string' ? p.tickerText.trim().slice(0, 120) : '',
        guardName:
          typeof p.guardName === 'string' && p.guardName.trim()
            ? p.guardName.trim().slice(0, 20)
            : 'Pak Satpam',
        guardUniform: validUniforms.includes(p.guardUniform as GuardUniform)
          ? (p.guardUniform as GuardUniform)
          : 'satpam',
        cameraPreset: validCams.includes(p.cameraPreset as CameraPreset)
          ? (p.cameraPreset as CameraPreset)
          : 'normal',
        guardAutoReply: p.guardAutoReply !== false,
        autoDuet: p.autoDuet !== false,
        ttsSmartSave: p.ttsSmartSave !== false,
      };
    }
    if (raw.weatherMode === 'rain' || raw.weatherMode === 'clear') {
      weatherMode = raw.weatherMode;
    } else {
      weatherMode = presets.defaultWeather;
    }
    if (typeof raw.totalPassed === 'number') totalPassed = Math.max(0, Math.floor(raw.totalPassed));
    if (typeof raw.totalLikes === 'number') totalLikes = Math.max(0, Math.floor(raw.totalLikes));
  } catch {
    // start with clean defaults if persisted file is corrupted
  }
}

function schedulePersist(): void {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const cappedVisits: Record<string, number> = {};
      for (const [k, v] of Object.entries(visitCounts).slice(-400)) {
        cappedVisits[k] = v;
      }
      const payload = {
        leaderboard,
        hallOfFame,
        records,
        presets,
        weatherMode,
        totalPassed,
        totalLikes,
        visitCounts: cappedVisits,
      };
      const tmpFile = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpFile, STATE_FILE);
    } catch {
      // ignore persistence errors on read-only fs
    }
  }, 800);
}

loadPersistedState();

const app = express();
app.use(express.json({ limit: '256kb' }));

function getSnapshot(now = Date.now()): ServerGameSnapshot {
  const step = presets.milestoneStep;
  const nextMilestoneLikes = (Math.floor(totalLikes / step) + 1) * step;
  return {
    nightMinutes,
    portalEnergy,
    securityStatus: resolveSecurityStatus({
      now,
      raidEndsAt,
      disturbanceEndsAt,
      guardSleepEndsAt,
      portalEnergy,
    }),
    weatherMode,
    blackoutActive,
    totalPassed,
    totalLikes,
    totalDisturbances,
    totalRaids,
    milestoneStep: step,
    nextMilestoneLikes,
    spotlightEndsAt,
    records,
    presets,
    activePoll,
    activeTapWar,
    activeQuiz,
    activeBoss,
    activeTrial,
    dawnReport,
    posLevel: computePosLevel(shiftCoins, totalLikes),
    giftCombo: giftCombo && now < giftCombo.endsAt ? giftCombo : null,
    hallOfFame,
    leaderboard,
    recentEvents: recentEvents.slice(0, 12),
    tikfinityConnected,
    tikfinityReconnecting,
    tikfinityUrl,
    raidEndsAt,
    disturbanceEndsAt,
    guardSleepEndsAt,
    guardCoffeeEndsAt,
  };
}

function pushFeedItem(item: EventFeedItem): void {
  recentEvents = [item, ...recentEvents].slice(0, 14);
}

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  try {
    const pathname = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`).pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  } catch {
    socket.destroy();
  }
});

function broadcast(msg: ServerWsMessage): void {
  const serialized = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

function finalizeActivePoll(now = Date.now()): void {
  if (!activePoll || activePoll.resolved) return;
  activePoll.resolved = true;
  activePoll.winner = resolvePollWinner(activePoll);
  pollClearAt = now + 6000;
  const winnerLabel =
    activePoll.winner === 'A'
      ? activePoll.optionA
      : activePoll.winner === 'B'
        ? activePoll.optionB
        : 'Seri!';
  pushFeedItem({
    id: `poll-end-${now}`,
    type: 'system',
    user: 'Hasil Voting',
    text: `${activePoll.question} → ${winnerLabel} (${activePoll.votesA}-${activePoll.votesB})`,
    timestamp: now,
  });
  const snap = getSnapshot(now);
  broadcast({ type: 'poll:updated', poll: activePoll, snapshot: snap });
}

function resolveTapWar(won: boolean, now = Date.now()): void {
  if (!activeTapWar || activeTapWar.resolved) return;
  activeTapWar.resolved = true;
  activeTapWar.won = won;
  if (won) {
    activeTapWar.progress = activeTapWar.goal;
    portalEnergy = Math.min(100, Math.round((portalEnergy + 20) * 10) / 10);
    if (blackoutActive && portalEnergy >= 25) {
      blackoutActive = false;
    }
    pushFeedItem({
      id: `tw-win-${now}`,
      type: 'system',
      user: 'Berhasil!',
      text: `${activeTapWar.targetLabel} ketangkap — warga menang! (+20% energi portal)`,
      timestamp: now,
    });
  } else {
    pushFeedItem({
      id: `tw-lose-${now}`,
      type: 'system',
      user: 'Lolos!',
      text: `${activeTapWar.targetLabel} kabur! Warga kurang kompak tap layar.`,
      timestamp: now,
    });
  }
  tapWarClearAt = now + 5000;
  const snap = getSnapshot(now);
  broadcast({ type: 'tapwar:updated', tapWar: activeTapWar, snapshot: snap });
  if (won) {
    broadcast({ type: 'fireworks:burst', reason: 'tapwar_win' });
  }
}

function resolveQuiz(winnerName: string | undefined, now = Date.now()): void {
  if (!activeQuiz || activeQuiz.resolved) return;
  activeQuiz.resolved = true;
  activeQuiz.answerDisplay = activeQuizAnswer;
  activeQuiz.winnerName = winnerName;
  quizClearAt = now + 6000;
  if (winnerName) {
    pushFeedItem({
      id: `quiz-win-${now}`,
      type: 'system',
      user: 'Kuis Ronda',
      text: `${winnerName} benar! Jawaban: ${activeQuizAnswer} (+25 koin Sultan)`,
      timestamp: now,
    });
  } else {
    pushFeedItem({
      id: `quiz-end-${now}`,
      type: 'system',
      user: 'Kuis Ronda',
      text: `Waktu habis! Jawabannya adalah: ${activeQuizAnswer}`,
      timestamp: now,
    });
  }
  const snap = getSnapshot(now);
  broadcast({ type: 'quiz:updated', quiz: activeQuiz, snapshot: snap });
  if (winnerName) {
    broadcast({ type: 'fireworks:burst', reason: 'quiz_win' });
  }
}

function generateDawnReport(now = Date.now()): DawnReport {
  const newPassedRecord = totalPassed > 0 && totalPassed >= records.bestPassed;
  const newLikesRecord = totalLikes > 0 && totalLikes >= records.bestLikes;
  const report: DawnReport = {
    id: `dawn-${now}`,
    shiftNumber,
    totalPassed,
    totalLikes,
    totalDisturbances,
    totalRaids,
    topSultan: leaderboard[0] ? { ...leaderboard[0] } : null,
    newPassedRecord,
    newLikesRecord,
    generatedAt: now,
  };
  dawnReport = report;
  pushFeedItem({
    id: `dawn-feed-${now}`,
    type: 'system',
    user: 'Subuh 05:00',
    text: `Shift #${shiftNumber} selesai: ${totalPassed} warga, ${totalLikes} like!`,
    timestamp: now,
  });
  shiftNumber += 1;
  records.totalSessions = shiftNumber;
  schedulePersist();
  broadcast({ type: 'dawn:report', report, snapshot: getSnapshot(now) });
  return report;
}

function resolveBossBattle(won: boolean, now: number): void {
  if (!activeBoss || activeBoss.resolved) return;
  activeBoss = { ...activeBoss, resolved: true, won };
  bossClearAt = now + 5000;
  if (won) {
    portalEnergy = Math.min(100, Math.round((portalEnergy + 25) * 10) / 10);
    if (activeBoss.topAttacker) {
      const topName = activeBoss.topAttacker;
      const topKey = topName.toLowerCase().replace(/\s+/g, '_').slice(0, 24);
      leaderboard = updateLeaderboard(leaderboard, topKey, topName, 100, 'Juara Boss', 3);
      hallOfFame = updateHallOfFame(hallOfFame, topKey, topName, 100, 10);
    }
    pushFeedItem({
      id: `boss-win-${now}`,
      type: 'system',
      user: 'Boss Kalah!',
      text: `${activeBoss.name} dikalahkan! +25% Energi Portal${activeBoss.topAttacker ? ` · Bonus +100 koin untuk ${activeBoss.topAttacker}` : ''}!`,
      timestamp: now,
    });
    broadcast({ type: 'fireworks:burst', reason: `boss_win:${activeBoss.kind}` });
  } else {
    pushFeedItem({
      id: `boss-lose-${now}`,
      type: 'system',
      user: 'Boss Kabur!',
      text: `${activeBoss.name} lolos sebelum waktu habis!`,
      timestamp: now,
    });
  }
  schedulePersist();
  broadcast({ type: 'boss:updated', boss: activeBoss, snapshot: getSnapshot(now) });
}

function hitActiveBoss(damage: number, attackerName: string, now: number): { updated: boolean; won: boolean } {
  if (!activeBoss || activeBoss.resolved || damage <= 0) return { updated: false, won: false };
  const key = (attackerName || 'warga').slice(0, 24);
  const prevTotal = bossAttackers.get(key) || 0;
  const nextTotal = prevTotal + Math.round(damage);
  bossAttackers.set(key, nextTotal);
  const nextBoss = applyBossDamage(activeBoss, damage, key, now, nextTotal);
  activeBoss = nextBoss;
  return { updated: true, won: Boolean(nextBoss.won) };
}

function finalizeActiveTrial(now = Date.now()): void {
  if (!activeTrial || activeTrial.resolved) return;
  const verdict = resolveTrialVerdict(activeTrial);
  activeTrial = {
    ...activeTrial,
    resolved: true,
    verdict,
  };
  trialClearAt = now + 5500;
  const verdictLabel =
    verdict === 'pushup'
      ? 'Hukuman Push-Up!'
      : verdict === 'kopi'
        ? 'Traktir Kopi Pahit!'
        : 'Bebas Bersyarat!';
  pushFeedItem({
    id: `trial-end-${now}`,
    type: 'system',
    user: 'Ketok Palu!',
    text: `Sidang ${activeTrial.defendantName}: ${verdictLabel}`,
    timestamp: now,
  });
  const snap = getSnapshot(now);
  broadcast({ type: 'trial:updated', trial: activeTrial, snapshot: snap });
  if (verdict === 'bebas') {
    broadcast({ type: 'fireworks:burst', reason: 'trial_bebas' });
  }
}

function processGameEvent(event: TikTokGameEvent): void {
  if (!addEventIdIfNew(seenEventIds, event.id, 300)) {
    return;
  }

  const now = event.timestamp || Date.now();
  lastEventAt = now;
  const userKey = (event.username || event.nickname || 'warga').toLowerCase().slice(0, 24);
  const isVip = leaderboard.slice(0, 3).some((e) => e.username.toLowerCase() === userKey);
  event.isVip = isVip;
  const userTotalCoins =
    hallOfFame.find((e) => e.username.toLowerCase() === userKey)?.totalCoins || 0;

  let milestoneHit: { milestone: number; triggerUser: string } | null = null;
  let blackoutChanged: boolean | null = null;
  let pollUpdated = false;
  let trialUpdated = false;
  let tapWarUpdated = false;
  let tapWarWonNow = false;
  let bossUpdated = false;
  let bossWonNow = false;
  let quizResolvedBy: { name: string } | null = null;
  let spawnPatrolBy: string | null = null;
  let fireworksBy: string | null = null;
  let triggeredCommand: { command: ChatCommandKind; pantun?: string } | null = null;
  let comboMilestone: { count: number; triggerUser: string } | null = null;

  if (event.type === 'comment') {
    const rawComment = event.comment || 'Assalamualaikum pak!';
    const comment = presets.profanityFilter ? censorProfanity(rawComment) : rawComment;
    event.comment = comment;

    visitCounts[userKey] = (visitCounts[userKey] || 0) + 1;
    event.visitCount = visitCounts[userKey];
    event.rank = resolveResidentRank(event.visitCount, userTotalCoins, isVip);

    // Special chat command parser (!joget, !kopi, !senter, !pantun)
    const cmd = parseChatCommand(rawComment);
    if (cmd) {
      const pantun = cmd === 'pantun' ? pickPantun() : undefined;
      triggeredCommand = { command: cmd, pantun };
      if (cmd === 'kopi') {
        guardSleepEndsAt = 0;
        guardCoffeeEndsAt = Math.max(guardCoffeeEndsAt, now + 5500);
      }
      pushFeedItem({
        id: `cmd-${now}`,
        type: 'system',
        user: event.nickname,
        text: pantun ? `Perintah !pantun: "${pantun.slice(0, 56)}…"` : `Perintah !${cmd} dijalankan!`,
        timestamp: now,
      });
    }

    // Live polling vote capture
    if (activePoll && !activePoll.resolved) {
      const vote = parsePollVote(rawComment);
      const voterKey = event.username.toLowerCase();
      if (vote && !pollVoters.has(voterKey)) {
        pollVoters.add(voterKey);
        if (vote === 'A') activePoll.votesA += 1;
        else activePoll.votesB += 1;
        pollUpdated = true;
      }
    }

    // Sidang Warga Bandel vote capture
    if (activeTrial && !activeTrial.resolved) {
      const verdict = parseTrialVote(rawComment);
      const voterKey = event.username.toLowerCase();
      if (verdict && !trialVoters.has(voterKey)) {
        trialVoters.add(voterKey);
        activeTrial.votes[verdict] += 1;
        trialUpdated = true;
      }
    }

    // Live quiz fastest answer capture
    if (activeQuiz && !activeQuiz.resolved && matchesQuizAnswer(rawComment, activeQuizKeywords)) {
      leaderboard = updateLeaderboard(
        leaderboard,
        event.username,
        event.nickname,
        25,
        'Juara Kuis',
        3,
        event.avatarUrl
      );
      hallOfFame = updateHallOfFame(hallOfFame, event.username, event.nickname, 25, 10, event.avatarUrl);
      quizResolvedBy = { name: event.nickname };
    }

    // Tap war catch keywords via chat
    if (activeTapWar && !activeTapWar.resolved && matchesCatchKeyword(rawComment)) {
      activeTapWar.progress = Math.min(activeTapWar.goal, activeTapWar.progress + 1);
      tapWarUpdated = true;
      if (activeTapWar.progress >= activeTapWar.goal) {
        tapWarWonNow = true;
      }
    }

    // Boss Battle attack keywords via chat
    if (activeBoss && !activeBoss.resolved && matchesBossAttackKeyword(rawComment)) {
      const hit = hitActiveBoss(5, event.nickname, now);
      if (hit.updated) bossUpdated = true;
      if (hit.won) bossWonNow = true;
    }

    if (event.shouldSpawnResident && !event.ktp) {
      event.ktp = pickKtpInspection();
    }
    if (event.shouldSpawnResident) {
      event.ktpCard = generateFunnyKtp(
        event.username,
        event.nickname,
        event.visitCount,
        event.ktp,
        isVip,
        `ktp-${event.id}`,
        event.avatarUrl,
        userTotalCoins
      );
    }
    const ktpTag = event.ktp ? ` [${event.ktp.label}]` : '';
    pushFeedItem({
      id: event.id,
      type: 'comment',
      user: isVip ? `VIP ${event.nickname}` : event.nickname,
      text: `${comment}${ktpTag}`,
      timestamp: now,
    });
    if (event.shouldSpawnResident) {
      totalPassed += 1;
      if (totalPassed > records.bestPassed) records.bestPassed = totalPassed;
    }
  } else if (event.type === 'follow' || event.type === 'share' || event.type === 'join') {
    if (event.type === 'join') {
      visitCounts[userKey] = (visitCounts[userKey] || 0) + 1;
      event.visitCount = visitCounts[userKey];
      event.rank = resolveResidentRank(event.visitCount, userTotalCoins, isVip);
      event.ktpCard = generateFunnyKtp(
        event.username,
        event.nickname,
        event.visitCount,
        pickKtpInspection(),
        isVip,
        `ktp-${event.id}`,
        event.avatarUrl,
        userTotalCoins
      );
    }
    if (event.type === 'follow') {
      portalEnergy = Math.min(100, Math.round((portalEnergy + 2) * 10) / 10);
    } else if (event.type === 'share') {
      portalEnergy = Math.min(100, Math.round((portalEnergy + 4) * 10) / 10);
    }
    pushFeedItem({
      id: event.id,
      type: 'system',
      user: isVip ? `VIP ${event.nickname}` : event.nickname,
      text:
        event.type === 'follow'
          ? 'Baru saja follow! Resmi jadi warga tetap.'
          : event.type === 'share'
            ? 'Membagikan live pos ronda ke tetangga!'
            : `Masuk ke pos ronda (kunjungan ke-${event.visitCount || 1}).`,
      timestamp: now,
    });
  } else if (event.type === 'like') {
    const likes = event.likes || 5;
    const prevLikes = totalLikes;
    totalLikes += likes;
    if (totalLikes > records.bestLikes) records.bestLikes = totalLikes;
    portalEnergy = applyLikeEnergy(portalEnergy, likes);

    // Advance active Tap War via viewer taps/likes
    if (activeTapWar && !activeTapWar.resolved) {
      const step = Math.min(3, Math.max(1, Math.floor(likes / 3)));
      activeTapWar.progress = Math.min(activeTapWar.goal, activeTapWar.progress + step);
      tapWarUpdated = true;
      if (activeTapWar.progress >= activeTapWar.goal) {
        tapWarWonNow = true;
      }
    }

    // Damage active Boss Battle via taps/likes
    if (activeBoss && !activeBoss.resolved) {
      const dmg = Math.min(8, Math.max(2, Math.floor(likes / 2)));
      const hit = hitActiveBoss(dmg, event.nickname, now);
      if (hit.updated) bossUpdated = true;
      if (hit.won) bossWonNow = true;
    }

    // Restore power from blackout once portal reaches 25%
    if (blackoutActive && portalEnergy >= 25) {
      blackoutActive = false;
      blackoutChanged = false;
      pushFeedItem({
        id: `power-on-${now}`,
        type: 'system',
        user: 'Genset ON',
        text: `Tap layar ${event.nickname} menghidupkan kembali lampu kompleks!`,
        timestamp: now,
      });
    }

    const wasSleeping = now < guardSleepEndsAt;
    if (wasSleeping) {
      guardSleepEndsAt = 0;
    }
    pushFeedItem({
      id: event.id,
      type: 'like',
      user: event.nickname,
      text: wasSleeping
        ? `Tap ${likes}x membangunkan Pak Satpam!`
        : `Tap ${likes}x mengisi energi portal`,
      timestamp: now,
    });

    const ms = resolveLikeMilestone(prevLikes, totalLikes, presets.milestoneStep);
    if (ms.crossed) {
      spotlightEndsAt = now + 10_000;
      guardCoffeeEndsAt = Math.max(guardCoffeeEndsAt, now + 6000);
      portalEnergy = Math.min(100, Math.round((portalEnergy + 18) * 10) / 10);
      pushFeedItem({
        id: `ms-${ms.milestone}-${now}`,
        type: 'system',
        user: 'Milestone!',
        text: `Target ${ms.milestone} like tercapai! Lampu sorot & kopi gratis aktif!`,
        timestamp: now,
      });
      milestoneHit = { milestone: ms.milestone, triggerUser: event.nickname };
    }
  } else if (event.type === 'gift') {
    const coins = event.coins || 1;
    const giftName = event.giftName || 'Gift';
    shiftCoins += coins;
    leaderboard = updateLeaderboard(
      leaderboard,
      event.username,
      event.nickname,
      coins,
      giftName,
      3,
      event.avatarUrl
    );
    hallOfFame = updateHallOfFame(
      hallOfFame,
      event.username,
      event.nickname,
      coins,
      10,
      event.avatarUrl
    );
    giftCombo = nextGiftCombo(giftCombo, event.nickname, giftName, now, 10_000);
    if (giftCombo.count >= 3) {
      comboMilestone = { count: giftCombo.count, triggerUser: event.nickname };
      fireworksBy = event.nickname;
    }

    // Damage active Boss Battle heavily with gifts
    if (activeBoss && !activeBoss.resolved) {
      const dmg = Math.min(45, Math.max(4, Math.round(coins * 0.4)));
      const hit = hitActiveBoss(dmg, event.nickname, now);
      if (hit.updated) bossUpdated = true;
      if (hit.won) bossWonNow = true;
    }

    if (event.tier === 'small') {
      const effect = event.smallEffect || 'sleep';
      if (effect === 'sleep') {
        guardSleepEndsAt = Math.max(guardSleepEndsAt, now + 9500);
        guardCoffeeEndsAt = 0;
        pushFeedItem({
          id: event.id,
          type: 'gift',
          user: event.nickname,
          text: `Kirim ${giftName} (${coins} koin) — Pak Satpam ngantuk!`,
          timestamp: now,
          tier: 'small',
        });
      } else {
        guardSleepEndsAt = 0;
        guardCoffeeEndsAt = now + 7500;
        portalEnergy = Math.min(100, Math.round((portalEnergy + 14) * 10) / 10);
        pushFeedItem({
          id: event.id,
          type: 'gift',
          user: event.nickname,
          text: `Lempar ${giftName} (${coins} koin) — Ngopi santai!`,
          timestamp: now,
          tier: 'small',
        });
      }
    } else if (event.tier === 'medium') {
      const kind = event.disturbance || pickRandomDisturbance();
      event.disturbance = kind;
      disturbanceEndsAt = Math.max(disturbanceEndsAt, now + 8500);
      totalDisturbances += 1;
      const label =
        kind === 'cats'
          ? 'Dua kucing berantem melintas!'
          : kind === 'nasgor'
            ? 'Gerobak nasi goreng tek-tek lewat!'
            : kind === 'maling'
              ? 'Maling ayam kabur lewat pos!'
              : kind === 'brong'
                ? 'Motor knalpot brong ngebut!'
                : 'Pocong nyasar lompat-lompat!';
      pushFeedItem({
        id: event.id,
        type: 'gift',
        user: event.nickname,
        text: `${giftName} (${coins} koin) — ${label}`,
        timestamp: now,
        tier: 'medium',
      });
      if (kind === 'maling' || kind === 'pocong') {
        activeTapWar = createTapWar(kind, now, 10, 10_000);
        tapWarClearAt = 0;
        tapWarUpdated = true;
      }
    } else {
      raidEndsAt = Math.max(raidEndsAt, now + 10000);
      guardSleepEndsAt = 0;
      totalRaids += 1;
      portalEnergy = Math.min(100, Math.round((portalEnergy + 20) * 10) / 10);
      if (blackoutActive && portalEnergy >= 25) {
        blackoutActive = false;
        blackoutChanged = false;
      }
      spawnPatrolBy = event.nickname;
      fireworksBy = event.nickname;
      pushFeedItem({
        id: event.id,
        type: 'gift',
        user: event.nickname,
        text: `${giftName} (${coins} koin) — RAZIA GABUNGAN!`,
        timestamp: now,
        tier: 'large',
      });
    }
  }

  schedulePersist();
  const snap = getSnapshot(now);
  broadcast({
    type: 'tiktok:event',
    event,
    snapshot: snap,
  });

  if (pollUpdated && activePoll) {
    broadcast({ type: 'poll:updated', poll: activePoll, snapshot: snap });
  }
  if (trialUpdated && activeTrial) {
    broadcast({ type: 'trial:updated', trial: activeTrial, snapshot: snap });
  }
  if (tapWarWonNow && activeTapWar) {
    resolveTapWar(true, now);
  } else if (tapWarUpdated && activeTapWar) {
    broadcast({ type: 'tapwar:updated', tapWar: activeTapWar, snapshot: snap });
  }
  if (bossWonNow && activeBoss) {
    resolveBossBattle(true, now);
  } else if (bossUpdated && activeBoss) {
    broadcast({ type: 'boss:updated', boss: activeBoss, snapshot: snap });
  }
  if (quizResolvedBy && activeQuiz) {
    resolveQuiz(quizResolvedBy.name, now);
  }
  if (spawnPatrolBy) {
    broadcast({ type: 'patrol:spawn', triggerUser: spawnPatrolBy, snapshot: getSnapshot(now) });
  }
  if (fireworksBy) {
    broadcast({ type: 'fireworks:burst', reason: `gift_large:${fireworksBy}` });
  }
  if (blackoutChanged !== null) {
    broadcast({ type: 'blackout:changed', active: blackoutChanged, snapshot: snap });
  }
  if (triggeredCommand) {
    broadcast({
      type: 'command:triggered',
      command: triggeredCommand.command,
      username: event.username,
      nickname: event.nickname,
      pantun: triggeredCommand.pantun,
      snapshot: snap,
    });
  }
  if (comboMilestone) {
    broadcast({
      type: 'combo:milestone',
      count: comboMilestone.count,
      triggerUser: comboMilestone.triggerUser,
      snapshot: snap,
    });
  }
  if (milestoneHit) {
    broadcast({
      type: 'milestone:reached',
      milestone: milestoneHit.milestone,
      triggerUser: milestoneHit.triggerUser,
      snapshot: snap,
    });
  }
}

function clearTikFinityRetry(): void {
  if (tikfinityRetryTimer) {
    clearTimeout(tikfinityRetryTimer);
    tikfinityRetryTimer = null;
  }
}

function scheduleTikFinityReconnect(): void {
  if (!tikfinityDesired || tikfinityRetryTimer) return;
  const delayMs = Math.min(30_000, 2000 * Math.pow(1.6, tikfinityRetryAttempt));
  tikfinityRetryAttempt += 1;
  tikfinityReconnecting = true;
  broadcast({
    type: 'status:tikfinity',
    connected: false,
    reconnecting: true,
    url: tikfinityUrl,
    message: `Mencoba sambung ulang TikFinity dalam ${Math.round(delayMs / 1000)}d...`,
  });
  tikfinityRetryTimer = setTimeout(() => {
    tikfinityRetryTimer = null;
    if (tikfinityDesired) {
      connectTikFinityBridge(tikfinityUrl, true);
    }
  }, delayMs);
}

function disconnectTikFinityBridge(): void {
  tikfinityDesired = false;
  tikfinityReconnecting = false;
  tikfinityConnected = false;
  tikfinityRetryAttempt = 0;
  clearTikFinityRetry();
  if (tikfinitySocket) {
    try {
      tikfinitySocket.removeAllListeners();
      tikfinitySocket.close();
    } catch {
      // ignore close errors
    }
    tikfinitySocket = null;
  }
  broadcast({
    type: 'status:tikfinity',
    connected: false,
    reconnecting: false,
    url: tikfinityUrl,
    message: 'Koneksi TikFinity diputuskan.',
  });
  broadcast({ type: 'state:sync', payload: getSnapshot() });
}

function connectTikFinityBridge(targetUrl: string, isRetry = false): void {
  clearTikFinityRetry();
  if (tikfinitySocket) {
    try {
      tikfinitySocket.removeAllListeners();
      tikfinitySocket.close();
    } catch {
      // ignore close errors
    }
    tikfinitySocket = null;
  }

  tikfinityUrl = targetUrl.trim() || DEFAULT_TIKFINITY_WS_URL;
  tikfinityConnected = false;
  tikfinityDesired = true;
  if (!isRetry) {
    tikfinityRetryAttempt = 0;
  }

  // Guard against SSRF / unsupported schemes — allow only ws:// or wss://
  let parsed: URL;
  try {
    parsed = new URL(tikfinityUrl);
  } catch {
    tikfinityDesired = false;
    broadcast({
      type: 'status:tikfinity',
      connected: false,
      reconnecting: false,
      url: tikfinityUrl,
      message: 'URL WebSocket tidak valid.',
    });
    return;
  }
  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    tikfinityDesired = false;
    broadcast({
      type: 'status:tikfinity',
      connected: false,
      reconnecting: false,
      url: tikfinityUrl,
      message: 'Gunakan protokol ws:// atau wss://.',
    });
    return;
  }

  try {
    const ws = new WebSocket(tikfinityUrl, { handshakeTimeout: 3000 });
    tikfinitySocket = ws;

    ws.on('open', () => {
      tikfinityConnected = true;
      tikfinityReconnecting = false;
      tikfinityRetryAttempt = 0;
      pushFeedItem({
        id: `tf-open-${Date.now()}`,
        type: 'system',
        user: 'TikFinity',
        text: `Terhubung ke ${tikfinityUrl}`,
        timestamp: Date.now(),
      });
      broadcast({
        type: 'status:tikfinity',
        connected: true,
        reconnecting: false,
        url: tikfinityUrl,
        message: 'Terhubung ke TikFinity.',
      });
      broadcast({ type: 'state:sync', payload: getSnapshot() });
    });

    ws.on('message', (rawBuf) => {
      try {
        const parsedMsg = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
        const normalized = normalizeIncomingTikFinityPayload(parsedMsg, 'tikfinity');
        if (normalized) {
          processGameEvent(normalized);
        }
      } catch {
        // Ignore non-JSON frames
      }
    });

    ws.on('error', () => {
      tikfinityConnected = false;
    });

    ws.on('close', () => {
      const wasConnected = tikfinityConnected;
      tikfinityConnected = false;
      if (wasConnected) {
        broadcast({
          type: 'status:tikfinity',
          connected: false,
          reconnecting: tikfinityDesired,
          url: tikfinityUrl,
          message: 'Koneksi TikFinity terputus.',
        });
      }
      if (tikfinityDesired) {
        scheduleTikFinityReconnect();
      }
    });
  } catch {
    tikfinityConnected = false;
    if (tikfinityDesired) {
      scheduleTikFinityReconnect();
    }
  }
}

// Client WebSocket connections
wss.on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'state:sync', payload: getSnapshot() }));

  socket.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString('utf8')) as { type?: string };
      if (msg.type === 'state:request') {
        socket.send(JSON.stringify({ type: 'state:sync', payload: getSnapshot() }));
      }
    } catch {
      // Ignore malformed messages
    }
  });
});

// Authoritative server clock & energy ticker (1 Hz)
let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(2, (now - lastTick) / 1000);
  lastTick = now;

  const prevMinutes = nightMinutes;
  nightMinutes = advanceNightClock(nightMinutes, dt * 0.25 * presets.clockSpeed);
  portalEnergy = drainEnergy(portalEnergy, dt, now < guardSleepEndsAt);

  // Wrapped past 05:00 dawn -> emit shift summary report
  if (prevMinutes > 200 && prevMinutes < 400 && nightMinutes >= 23 * 60) {
    generateDawnReport(now);
  }

  // Poll timer resolution & cleanup
  if (activePoll && !activePoll.resolved && now >= activePoll.endsAt) {
    finalizeActivePoll(now);
  } else if (activePoll && activePoll.resolved && pollClearAt > 0 && now >= pollClearAt) {
    activePoll = null;
    pollClearAt = 0;
    pollVoters.clear();
    broadcast({ type: 'poll:updated', poll: null, snapshot: getSnapshot(now) });
  }

  // Tap War timer resolution & cleanup
  if (activeTapWar && !activeTapWar.resolved && now >= activeTapWar.endsAt) {
    resolveTapWar(false, now);
  } else if (activeTapWar && activeTapWar.resolved && tapWarClearAt > 0 && now >= tapWarClearAt) {
    activeTapWar = null;
    tapWarClearAt = 0;
    broadcast({ type: 'tapwar:updated', tapWar: null, snapshot: getSnapshot(now) });
  }

  // Live Quiz timer resolution & cleanup
  if (activeQuiz && !activeQuiz.resolved && now >= activeQuiz.endsAt) {
    resolveQuiz(undefined, now);
  } else if (activeQuiz && activeQuiz.resolved && quizClearAt > 0 && now >= quizClearAt) {
    activeQuiz = null;
    quizClearAt = 0;
    activeQuizKeywords = [];
    activeQuizAnswer = '';
    broadcast({ type: 'quiz:updated', quiz: null, snapshot: getSnapshot(now) });
  }

  // Boss Battle timer resolution & cleanup
  if (activeBoss && !activeBoss.resolved && now >= activeBoss.endsAt) {
    resolveBossBattle(false, now);
  } else if (activeBoss && activeBoss.resolved && bossClearAt > 0 && now >= bossClearAt) {
    activeBoss = null;
    bossClearAt = 0;
    bossAttackers.clear();
    broadcast({ type: 'boss:updated', boss: null, snapshot: getSnapshot(now) });
  }

  // Sidang Warga Bandel timer resolution & cleanup
  if (activeTrial && !activeTrial.resolved && now >= activeTrial.endsAt) {
    finalizeActiveTrial(now);
  } else if (activeTrial && activeTrial.resolved && trialClearAt > 0 && now >= trialClearAt) {
    activeTrial = null;
    trialClearAt = 0;
    trialVoters.clear();
    broadcast({ type: 'trial:updated', trial: null, snapshot: getSnapshot(now) });
  }

  // Auto street food vendor cart pass-by during calm moments
  if (
    wss.clients.size > 0 &&
    !activeBoss &&
    !activeTrial &&
    now >= raidEndsAt &&
    now - lastVendorPassAt >= 58_000
  ) {
    lastVendorPassAt = now;
    const kind: VendorCartKind = vendorToggle;
    vendorToggle = vendorToggle === 'bakso' ? 'nasgor' : 'bakso';
    pushFeedItem({
      id: `vendor-auto-${now}`,
      type: 'system',
      user: kind === 'bakso' ? 'Abang Bakso' : 'Bang Nasgor',
      text:
        kind === 'bakso'
          ? 'Ting-ting! Gerobak Bakso Malang lewat depan pos!'
          : 'Tek-tek! Gerobak Nasi Goreng lewat depan portal!',
      timestamp: now,
    });
    broadcast({ type: 'vendor:pass', kind, snapshot: getSnapshot(now) });
  }

  // Auto Duet Pak Satpam × Bang Hansip during quiet spells
  if (
    presets.autoDuet &&
    wss.clients.size > 0 &&
    !activeBoss &&
    !activeTrial &&
    now >= raidEndsAt &&
    now - lastDuetAt >= 38_000 &&
    now - lastEventAt >= 10_000
  ) {
    lastDuetAt = now;
    const exchange = pickDuetExchange(
      {
        guardName: presets.guardName,
        weatherMode,
        securityStatus: resolveSecurityStatus({
          now,
          raidEndsAt,
          disturbanceEndsAt,
          guardSleepEndsAt,
          portalEnergy,
        }),
        nightMinutes,
        blackoutActive,
      },
      Math.random,
      now
    );
    broadcast({ type: 'duet:play', exchange, snapshot: getSnapshot(now) });
  }

  // Expire gift combo counter when window lapses
  if (giftCombo && now >= giftCombo.endsAt) {
    giftCombo = null;
  }

  // Auto-Demo idle filler so live screens never feel empty
  if (presets.autoDemo && wss.clients.size > 0 && now - lastEventAt >= 11_000) {
    const demoUser = SAMPLE_USERS[Math.floor(Math.random() * SAMPLE_USERS.length)];
    const demoComment = SAMPLE_COMMENTS[Math.floor(Math.random() * SAMPLE_COMMENTS.length)];
    processGameEvent({
      id: `autodemo-${now}`,
      source: 'simulator',
      timestamp: now,
      type: 'comment',
      username: demoUser.username,
      nickname: demoUser.nickname,
      comment: demoComment,
      shouldSpawnResident: true,
      ktp: pickKtpInspection(),
    });
  }

  if (wss.clients.size > 0) {
    broadcast({ type: 'state:sync', payload: getSnapshot(now) });
  }
}, 1000);

// --- REST Endpoints ---
app.get('/api/state', (_req, res) => {
  res.json(getSnapshot());
});

const handleWebhook = (req: express.Request, res: express.Response) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ ok: false, error: 'Payload JSON harus berupa objek.' });
    return;
  }
  const normalized = normalizeIncomingTikFinityPayload(body as Record<string, unknown>, 'webhook');
  if (!normalized) {
    res.status(400).json({ ok: false, error: 'Format event TikFinity tidak dikenali.' });
    return;
  }
  processGameEvent(normalized);
  res.json({ ok: true, event: normalized, snapshot: getSnapshot() });
};

app.post('/api/webhook/tikfinity', handleWebhook);
app.post('/api/event', handleWebhook);

app.post('/api/tikfinity/connect', (req, res) => {
  const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : DEFAULT_TIKFINITY_WS_URL;
  if (!/^wss?:\/\/(localhost|127\.0\.0\.1|\d{1,3}(\.\d{1,3}){3}|[a-zA-Z0-9.-]+)(:\d+)?(\/.*)?$/.test(rawUrl)) {
    res.status(400).json({ ok: false, error: 'Format URL WebSocket tidak valid.' });
    return;
  }
  connectTikFinityBridge(rawUrl);
  res.json({
    ok: true,
    url: tikfinityUrl,
    connected: tikfinityConnected,
    reconnecting: tikfinityReconnecting,
  });
});

app.post('/api/tikfinity/disconnect', (_req, res) => {
  disconnectTikFinityBridge();
  res.json({ ok: true, connected: false, reconnecting: false });
});

app.post('/api/simulate', (req, res) => {
  const payload = (req.body || {}) as ClientSimulatePayload;
  const action = payload.action;
  const now = Date.now();
  simCounter += 1;

  if (action === 'weather') {
    weatherMode = payload.weatherMode === 'rain' ? 'rain' : 'clear';
    pushFeedItem({
      id: `weather-${now}`,
      type: 'system',
      user: 'Cuaca',
      text:
        weatherMode === 'rain'
          ? 'Hujan rintik malam mulai turun di kompleks.'
          : 'Langit kembali cerah berbintang.',
      timestamp: now,
    });
    schedulePersist();
    const snap = getSnapshot(now);
    broadcast({ type: 'state:sync', payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'set_time') {
    const mins = Number(payload.nightMinutes);
    if (Number.isFinite(mins)) {
      nightMinutes = ((Math.floor(mins) % 1440) + 1440) % 1440;
    }
    const snap = getSnapshot(now);
    broadcast({ type: 'state:sync', payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'blackout') {
    const next = typeof payload.blackout === 'boolean' ? payload.blackout : !blackoutActive;
    blackoutActive = next;
    if (next) {
      portalEnergy = Math.min(portalEnergy, 5);
      pushFeedItem({
        id: `blackout-on-${now}`,
        type: 'system',
        user: 'PLN Padam',
        text: 'Listrik kompleks mati! Tap layar ramai-ramai untuk menyalakan genset!',
        timestamp: now,
      });
    } else {
      portalEnergy = Math.max(portalEnergy, 60);
      pushFeedItem({
        id: `blackout-off-${now}`,
        type: 'system',
        user: 'Genset ON',
        text: 'Listrik kembali menyala terang!',
        timestamp: now,
      });
    }
    const snap = getSnapshot(now);
    broadcast({ type: 'blackout:changed', active: blackoutActive, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'poll_start') {
    pollVoters.clear();
    pollClearAt = 0;
    activePoll = createPoll(
      payload.pollQuestion || 'Warga ini boleh masuk?',
      payload.pollOptionA || 'Boleh Masuk',
      payload.pollOptionB || 'Suruh Pulang',
      now,
      25_000
    );
    pushFeedItem({
      id: `poll-start-${now}`,
      type: 'system',
      user: 'Voting Live',
      text: `${activePoll.question} (Ketik 1: ${activePoll.optionA} / 2: ${activePoll.optionB})`,
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'poll:updated', poll: activePoll, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'poll_vote') {
    if (activePoll && !activePoll.resolved) {
      if (payload.vote === 'B') activePoll.votesB += 1;
      else activePoll.votesA += 1;
      const snap = getSnapshot(now);
      broadcast({ type: 'poll:updated', poll: activePoll, snapshot: snap });
      res.json({ ok: true, snapshot: snap });
      return;
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'poll_end') {
    if (activePoll && !activePoll.resolved) {
      finalizeActivePoll(now);
    } else {
      activePoll = null;
      pollClearAt = 0;
      broadcast({ type: 'poll:updated', poll: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'tapwar_tap') {
    if (activeTapWar && !activeTapWar.resolved) {
      activeTapWar.progress = Math.min(activeTapWar.goal, activeTapWar.progress + 2);
      if (activeTapWar.progress >= activeTapWar.goal) {
        resolveTapWar(true, now);
      } else {
        broadcast({ type: 'tapwar:updated', tapWar: activeTapWar, snapshot: getSnapshot(now) });
      }
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'quiz_start') {
    const q = pickQuizQuestion(lastQuizId);
    lastQuizId = q.id;
    activeQuizKeywords = q.keywords;
    activeQuizAnswer = q.answerDisplay;
    quizClearAt = 0;
    activeQuiz = {
      id: `quiz-${now}`,
      question: q.question,
      hint: q.hint,
      endsAt: now + 25_000,
      resolved: false,
    };
    pushFeedItem({
      id: `quiz-start-${now}`,
      type: 'system',
      user: 'Kuis Ronda',
      text: `Tebak cepat: ${q.question}`,
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'quiz:updated', quiz: activeQuiz, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'quiz_end') {
    if (activeQuiz && !activeQuiz.resolved) {
      resolveQuiz(undefined, now);
    } else {
      activeQuiz = null;
      quizClearAt = 0;
      activeQuizKeywords = [];
      activeQuizAnswer = '';
      broadcast({ type: 'quiz:updated', quiz: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'patrol') {
    pushFeedItem({
      id: `patrol-${now}`,
      type: 'system',
      user: 'Patroli 3D',
      text: 'Mobil patroli RT melintas mengecek keamanan kompleks!',
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'patrol:spawn', triggerUser: 'Pak RT', snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'fireworks') {
    pushFeedItem({
      id: `fw-${now}`,
      type: 'system',
      user: 'Kembang Api',
      text: 'Pesta kembang api meledak di langit kompleks!',
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'fireworks:burst', reason: 'manual' });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'chat_command' && payload.command) {
    const cmd: ChatCommandKind = payload.command;
    const sampleUser = SAMPLE_USERS[simCounter % SAMPLE_USERS.length];
    const uname = (payload.username || sampleUser.username).replace(/^@/, '').trim().slice(0, 24) || sampleUser.username;
    const nick = payload.username ? uname : sampleUser.nickname;
    const pantun = cmd === 'pantun' ? pickPantun() : undefined;
    lastEventAt = now;
    if (cmd === 'kopi') {
      guardSleepEndsAt = 0;
      guardCoffeeEndsAt = Math.max(guardCoffeeEndsAt, now + 5500);
    }
    pushFeedItem({
      id: `cmd-sim-${now}`,
      type: 'system',
      user: nick,
      text: pantun ? `!pantun: "${pantun.slice(0, 56)}…"` : `Perintah !${cmd} dipicu!`,
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({
      type: 'command:triggered',
      command: cmd,
      username: uname,
      nickname: nick,
      pantun,
      snapshot: snap,
    });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'scenario' && payload.scenario && SCENARIO_CONFIGS[payload.scenario as ScenarioPresetKind]) {
    const sc = SCENARIO_CONFIGS[payload.scenario as ScenarioPresetKind];
    nightMinutes = sc.nightMinutes;
    weatherMode = sc.weatherMode;
    presets = {
      ...presets,
      ...sc.presets,
    };
    pushFeedItem({
      id: `sc-${now}`,
      type: 'system',
      user: 'Skenario',
      text: `Preset "${sc.label}" diaktifkan!`,
      timestamp: now,
    });
    schedulePersist();
    const snap = getSnapshot(now);
    broadcast({ type: 'state:sync', payload: snap });
    if (sc.fireworks) {
      broadcast({ type: 'fireworks:burst', reason: `scenario:${payload.scenario}` });
    }
    if (sc.patrol) {
      broadcast({ type: 'patrol:spawn', triggerUser: sc.label, snapshot: snap });
    }
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'presets' && payload.presets) {
    const p = payload.presets;
    const validThemes: VillageTheme[] = ['normal', 'agustusan', 'ramadan', 'kliwon'];
    const validUniforms: GuardUniform[] = ['satpam', 'hansip', 'batik', 'santai'];
    const validCams: CameraPreset[] = ['normal', 'guard', 'gate', 'aerial'];
    presets = {
      clockSpeed:
        p.clockSpeed === 1 || p.clockSpeed === 2 || p.clockSpeed === 4
          ? p.clockSpeed
          : presets.clockSpeed,
      milestoneStep:
        p.milestoneStep === 25 || p.milestoneStep === 50 || p.milestoneStep === 100
          ? p.milestoneStep
          : presets.milestoneStep,
      defaultWeather:
        p.defaultWeather === 'rain' || p.defaultWeather === 'clear'
          ? p.defaultWeather
          : presets.defaultWeather,
      profanityFilter:
        typeof p.profanityFilter === 'boolean' ? p.profanityFilter : presets.profanityFilter,
      directorMode: typeof p.directorMode === 'boolean' ? p.directorMode : presets.directorMode,
      theme: validThemes.includes(p.theme as VillageTheme) ? (p.theme as VillageTheme) : presets.theme,
      boardMessage:
        typeof p.boardMessage === 'string'
          ? p.boardMessage.trim().slice(0, 48)
          : presets.boardMessage,
      autoDemo: typeof p.autoDemo === 'boolean' ? p.autoDemo : presets.autoDemo,
      tickerText:
        typeof p.tickerText === 'string'
          ? p.tickerText.trim().slice(0, 120)
          : presets.tickerText,
      guardName:
        typeof p.guardName === 'string' && p.guardName.trim()
          ? p.guardName.trim().slice(0, 20)
          : presets.guardName,
      guardUniform: validUniforms.includes(p.guardUniform as GuardUniform)
        ? (p.guardUniform as GuardUniform)
        : presets.guardUniform,
      cameraPreset: validCams.includes(p.cameraPreset as CameraPreset)
        ? (p.cameraPreset as CameraPreset)
        : presets.cameraPreset,
      guardAutoReply:
        typeof p.guardAutoReply === 'boolean' ? p.guardAutoReply : presets.guardAutoReply,
      autoDuet: typeof p.autoDuet === 'boolean' ? p.autoDuet : presets.autoDuet,
      ttsSmartSave:
        typeof p.ttsSmartSave === 'boolean' ? p.ttsSmartSave : presets.ttsSmartSave,
    };
    schedulePersist();
    const snap = getSnapshot(now);
    broadcast({ type: 'state:sync', payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'boss_start') {
    const kind: BossKind = payload.bossKind === 'penunggu_pohon' ? 'penunggu_pohon' : 'maling_jumbo';
    bossAttackers.clear();
    bossClearAt = 0;
    activeBoss = createBossBattle(kind, now, 100, 45_000);
    pushFeedItem({
      id: `boss-start-${now}`,
      type: 'system',
      user: 'BOSS MUNCUL!',
      text: `${activeBoss.name} hadir di depan portal! Serang bareng!`,
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'boss:updated', boss: activeBoss, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'boss_hit') {
    if (!activeBoss || activeBoss.resolved) {
      res.json({ ok: true, snapshot: getSnapshot(now) });
      return;
    }
    const attacker = (payload.username || 'Warga Kompak').replace(/^@/, '').trim().slice(0, 24) || 'Warga Kompak';
    const dmg = Math.max(1, Math.min(100, Math.round(payload.bossDamage ?? 25)));
    const hit = hitActiveBoss(dmg, attacker, now);
    if (hit.won) {
      resolveBossBattle(true, now);
    } else if (hit.updated) {
      broadcast({ type: 'boss:updated', boss: activeBoss, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'boss_end') {
    if (activeBoss && !activeBoss.resolved) {
      resolveBossBattle(false, now);
    } else {
      activeBoss = null;
      bossClearAt = 0;
      bossAttackers.clear();
      broadcast({ type: 'boss:updated', boss: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'trial_start') {
    const sampleUser = SAMPLE_USERS[simCounter % SAMPLE_USERS.length];
    const defendant =
      (payload.username || sampleUser.nickname).replace(/^@/, '').trim().slice(0, 22) ||
      sampleUser.nickname;
    trialVoters.clear();
    trialClearAt = 0;
    activeTrial = createTrial(defendant, undefined, now, 24_000);
    pushFeedItem({
      id: `trial-start-${now}`,
      type: 'system',
      user: 'Sidang Warga',
      text: `${activeTrial.defendantName} disidang: ${activeTrial.offense}`,
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'trial:updated', trial: activeTrial, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'trial_vote') {
    if (activeTrial && !activeTrial.resolved) {
      const verdict: TrialVerdict =
        payload.trialVerdict === 'kopi' || payload.trialVerdict === 'bebas'
          ? payload.trialVerdict
          : 'pushup';
      activeTrial.votes[verdict] += 1;
      const snap = getSnapshot(now);
      broadcast({ type: 'trial:updated', trial: activeTrial, snapshot: snap });
      res.json({ ok: true, snapshot: snap });
      return;
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'trial_end') {
    if (activeTrial && !activeTrial.resolved) {
      finalizeActiveTrial(now);
    } else {
      activeTrial = null;
      trialClearAt = 0;
      trialVoters.clear();
      broadcast({ type: 'trial:updated', trial: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'vendor_pass') {
    const kind: VendorCartKind = payload.vendorKind === 'nasgor' ? 'nasgor' : 'bakso';
    lastVendorPassAt = now;
    pushFeedItem({
      id: `vendor-sim-${now}`,
      type: 'system',
      user: kind === 'bakso' ? 'Abang Bakso' : 'Bang Nasgor',
      text:
        kind === 'bakso'
          ? 'Ting-ting! Gerobak Bakso Malang melintas!'
          : 'Tek-tek! Gerobak Nasi Goreng melintas!',
      timestamp: now,
    });
    const snap = getSnapshot(now);
    broadcast({ type: 'vendor:pass', kind, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'duet_now') {
    lastDuetAt = now;
    const exchange = pickDuetExchange(
      {
        guardName: presets.guardName,
        weatherMode,
        securityStatus: resolveSecurityStatus({
          now,
          raidEndsAt,
          disturbanceEndsAt,
          guardSleepEndsAt,
          portalEnergy,
        }),
        nightMinutes,
        blackoutActive,
      },
      Math.random,
      now
    );
    const snap = getSnapshot(now);
    broadcast({ type: 'duet:play', exchange, snapshot: snap });
    res.json({ ok: true, exchange, snapshot: snap });
    return;
  }

  if (action === 'dawn_report') {
    generateDawnReport(now);
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  if (action === 'dismiss_dawn_report') {
    dawnReport = null;
    const snap = getSnapshot(now);
    broadcast({ type: 'state:sync', payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }

  if (action === 'reset') {
    nightMinutes = 23 * 60;
    portalEnergy = 78;
    blackoutActive = false;
    weatherMode = presets.defaultWeather;
    totalPassed = 0;
    totalLikes = 0;
    totalDisturbances = 0;
    totalRaids = 0;
    shiftCoins = 0;
    giftCombo = null;
    activePoll = null;
    pollClearAt = 0;
    pollVoters.clear();
    activeTapWar = null;
    tapWarClearAt = 0;
    activeQuiz = null;
    quizClearAt = 0;
    activeQuizKeywords = [];
    activeQuizAnswer = '';
    activeBoss = null;
    bossClearAt = 0;
    bossAttackers.clear();
    activeTrial = null;
    trialClearAt = 0;
    trialVoters.clear();
    dawnReport = null;
    raidEndsAt = 0;
    disturbanceEndsAt = 0;
    guardSleepEndsAt = 0;
    guardCoffeeEndsAt = 0;
    spotlightEndsAt = 0;
    if (!payload.keepLeaderboard) {
      leaderboard = DEFAULT_LEADERBOARD.map((e) => ({ ...e }));
    }
    recentEvents = [
      {
        id: `reset-${now}`,
        type: 'system',
        user: 'Pos Ronda',
        text: payload.keepLeaderboard
          ? 'Shift malam baru dimulai pukul 23:00 (Top Sultan dipertahankan).'
          : 'Malam baru dimulai ulang pukul 23:00.',
        timestamp: now,
      },
    ];
    schedulePersist();
    broadcast({ type: 'state:sync', payload: getSnapshot(now) });
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }

  const pick = SAMPLE_USERS[simCounter % SAMPLE_USERS.length];
  const username = (payload.username || pick.username).replace(/^@/, '').trim().slice(0, 24) || pick.username;
  const nickname = payload.username ? username : pick.nickname;
  const id = `sim-${now}-${simCounter}`;

  let event: TikTokGameEvent | null = null;

  if (action === 'comment') {
    const comment =
      (payload.comment || '').trim().slice(0, 90) ||
      SAMPLE_COMMENTS[simCounter % SAMPLE_COMMENTS.length];
    event = {
      id,
      source: 'simulator',
      timestamp: now,
      type: 'comment',
      username,
      nickname,
      comment,
      shouldSpawnResident: true,
      ktp: pickKtpInspection(),
    };
  } else if (action === 'like') {
    event = {
      id,
      source: 'simulator',
      timestamp: now,
      type: 'like',
      username,
      nickname,
      likes: 10,
    };
  } else if (action === 'follow' || action === 'share' || action === 'join') {
    event = {
      id,
      source: 'simulator',
      timestamp: now,
      type: action,
      username,
      nickname,
    };
  } else if (action === 'gift_small') {
    const effect = payload.smallEffect || pickSmallGiftEffect();
    event = {
      id,
      source: 'simulator',
      timestamp: now,
      type: 'gift',
      username,
      nickname,
      giftName: effect === 'coffee' ? 'Kopi Susu' : 'Mawar',
      coins: effect === 'coffee' ? 5 : 1,
      tier: 'small',
      smallEffect: effect,
    };
  } else if (action === 'gift_medium') {
    const disturbance = payload.disturbance || pickRandomDisturbance();
    event = {
      id,
      source: 'simulator',
      timestamp: now,
      type: 'gift',
      username,
      nickname,
      giftName: 'Donat Malam',
      coins: 30,
      tier: 'medium',
      disturbance,
    };
  } else if (action === 'gift_large') {
    event = {
      id,
      source: 'simulator',
      timestamp: now,
      type: 'gift',
      username,
      nickname,
      giftName: 'Singa Sultan',
      coins: 500,
      tier: 'large',
    };
  }

  if (!event) {
    res.status(400).json({ ok: false, error: 'Aksi simulasi tidak dikenal.' });
    return;
  }

  processGameEvent(event);
  res.json({ ok: true, event, snapshot: getSnapshot(now) });
});

app.post('/api/duet', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'local';
  const now = Date.now();
  const securityStatus = resolveSecurityStatus({
    now,
    raidEndsAt,
    disturbanceEndsAt,
    guardSleepEndsAt,
    portalEnergy,
  });
  const fallback = pickDuetExchange(
    {
      guardName: presets.guardName || 'Pak Satpam',
      weatherMode,
      securityStatus,
      nightMinutes,
      blackoutActive,
    },
    Math.random,
    now
  );

  if (!checkReplyRateLimit(clientIp) || !process.env.GEMINI_API_KEY || now < replyModelCooldownUntil) {
    res.json({ ok: true, exchange: fallback, source: 'rule' });
    return;
  }

  const guard = presets.guardName || 'Pak Satpam';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const requestPromise = textAi.interactions.create(
      {
        model: 'gemini-helium',
        system_instruction: `Tulis dialog komedi singkat 2 baris antara ${guard} (senior, kalem) dan Bang Hansip (ceria, jenaka) saat ronda malam di pos kompleks Griya Asri RT 04. Balas HANYA format JSON: {"satpam":"...","hansip":"..."}. Masing-masing maksimal 13 kata, bahasa Indonesia santai, tanpa emoji, tanpa hashtag.`,
        input: `Cuaca: ${weatherMode === 'rain' ? 'gerimis malam' : 'cerah'}, status: ${securityStatus}. Buat celetukan baru.`,
        store: false,
      },
      { maxRetries: 0, timeout: 2200 }
    );
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error('Duet timeout') as Error & { status?: number };
        err.status = 429;
        reject(err);
      }, 2400);
    });
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    clearTimeout(timer);
    const rawText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.json({ ok: true, exchange: fallback, source: 'rule' });
      return;
    }
    const parsed = JSON.parse(jsonMatch[0]) as { satpam?: string; hansip?: string };
    const sLine = sanitizeForSpeech(String(parsed.satpam || ''), 120);
    const hLine = sanitizeForSpeech(String(parsed.hansip || ''), 120);
    if (!sLine || !hLine) {
      res.json({ ok: true, exchange: fallback, source: 'rule' });
      return;
    }
    const exchange: DuetExchange = {
      id: `duet-ai-${now}`,
      topic: 'ai_banter',
      lines: [
        { speaker: 'satpam', text: sLine },
        { speaker: 'hansip', text: hLine },
      ],
    };
    res.json({ ok: true, exchange, source: 'ai' });
  } catch (err: unknown) {
    if (timer) clearTimeout(timer);
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: number }).status)
        : 500;
    const msg = err instanceof Error ? err.message : '';
    if (status === 429 || status === 403 || status === 503 || /timeout|timed out|abort/i.test(msg)) {
      replyModelCooldownUntil = Date.now() + 3 * 60_000;
    }
    res.json({ ok: true, exchange: fallback, source: 'rule' });
  }
});

app.post('/api/guard-reply', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'local';
  const rawComment = typeof req.body?.comment === 'string' ? req.body.comment : '';
  const rawNickname = typeof req.body?.nickname === 'string' ? req.body.nickname : 'warga';
  const isVip = Boolean(req.body?.isVip);
  const safeComment = sanitizeForSpeech(
    presets.profanityFilter ? censorProfanity(rawComment) : rawComment,
    140
  );
  const safeNick = sanitizeForSpeech(rawNickname, 24) || 'warga';
  if (!safeComment) {
    res.status(400).json({ ok: false, error: 'Komentar kosong.' });
    return;
  }

  const now = Date.now();
  const isSleeping = now < guardSleepEndsAt;
  const isCoffee = now < guardCoffeeEndsAt;
  const securityStatus = resolveSecurityStatus({
    now,
    raidEndsAt,
    disturbanceEndsAt,
    guardSleepEndsAt,
    portalEnergy,
  });
  const ctx = {
    guardName: presets.guardName || 'Pak Satpam',
    weatherMode,
    securityStatus,
    blackoutActive,
    isSleeping,
    isCoffee,
  };
  const baseFallback = buildGuardCommentReply(safeComment, safeNick, ctx);
  const fallbackReply = isVip ? `Siap Sultan ${safeNick}! ${baseFallback}` : baseFallback;

  if (!checkReplyRateLimit(clientIp) || !process.env.GEMINI_API_KEY || now < replyModelCooldownUntil) {
    res.json({ ok: true, reply: fallbackReply, source: 'rule' });
    return;
  }

  const hh = String(Math.floor(nightMinutes / 60) % 24).padStart(2, '0');
  const mm = String(Math.floor(nightMinutes % 60)).padStart(2, '0');
  const moodDesc = blackoutActive
    ? 'listrik kompleks sedang padam'
    : isSleeping
      ? 'sedang sedikit mengantuk'
      : isCoffee
        ? 'sedang minum kopi hangat'
        : `status keamanan ${securityStatus}`;
  const weatherDesc = weatherMode === 'rain' ? 'gerimis malam' : 'cerah berbulan sabit';

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const requestPromise = textAi.interactions.create(
      {
        model: 'gemini-helium',
        system_instruction: `Kamu adalah ${ctx.guardName}, satpam pos ronda kompleks Griya Asri RT 04 di siaran langsung TikTok malam. Jawab komentar penonton dalam bahasa Indonesia santai, ramah, hangat, dan agak jenaka.${isVip ? ' Penonton ini adalah Sultan VIP RT 04, sapa dengan hormat dan antusias ekstra!' : ''} WAJIB maksimal 1 kalimat singkat (maksimal 18 kata), sebut nama penonton, tanpa emoji, tanpa hashtag, tanpa tanda kutip. Jangan pernah menyebut dirimu AI.`,
        input: `Jam ${hh}:${mm}, cuaca ${weatherDesc}, kondisi: ${moodDesc}. Komentar dari ${safeNick}: "${safeComment}". Balas langsung sebagai ${ctx.guardName}:`,
        store: false,
      },
      { maxRetries: 0, timeout: 2200 }
    );
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error('Guard reply timeout') as Error & { status?: number };
        err.status = 429;
        reject(err);
      }, 2400);
    });
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    clearTimeout(timer);

    const rawAiText = typeof interaction.output_text === 'string' ? interaction.output_text : '';
    const cleaned = sanitizeForSpeech(
      presets.profanityFilter ? censorProfanity(rawAiText) : rawAiText,
      165
    ).replace(/^"+|"+$/g, '');

    if (!cleaned) {
      res.json({ ok: true, reply: fallbackReply, source: 'rule' });
      return;
    }
    res.json({ ok: true, reply: cleaned, source: 'ai' });
  } catch (err: unknown) {
    if (timer) clearTimeout(timer);
    const status =
      typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: number }).status)
        : 500;
    const msg = err instanceof Error ? err.message : '';
    if (status === 429 || status === 403 || status === 503 || /timeout|timed out|abort/i.test(msg)) {
      replyModelCooldownUntil = Date.now() + 3 * 60_000;
    }
    res.json({ ok: true, reply: fallbackReply, source: 'rule' });
  }
});

app.post('/api/tts', async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || 'local';
  if (!checkTtsRateLimit(clientIp)) {
    res.status(429).json({
      ok: false,
      fallback: 'browser',
      code: 'RATE_LIMIT',
      error: 'Terlalu banyak permintaan suara dalam waktu singkat. Coba sebentar lagi.',
    });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
  const text = sanitizeForSpeech(rawText, MAX_TTS_TEXT_LENGTH);
  if (!text) {
    res.status(400).json({ ok: false, code: 'INVALID_TEXT', error: 'Teks TTS tidak boleh kosong.' });
    return;
  }

  const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice : 'Charon';
  const voice: TtsVoice = ALLOWED_TTS_VOICES.includes(rawVoice as TtsVoice)
    ? (rawVoice as TtsVoice)
    : 'Charon';

  const rawStyle = typeof req.body?.style === 'string' ? req.body.style.trim() : '';
  const style = (rawStyle || 'Warm, natural Indonesian speaker with lively expression').slice(
    0,
    160
  );
  const priority =
    req.body?.priority === 'high' || req.body?.priority === 'low' ? req.body.priority : 'normal';
  const smartSave = req.body?.smartSave !== false;

  const cacheKey = `${voice}::${style}::${text}`;
  const normalizedKey = `${voice}::${normalizeTtsCachePhrase(text)}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.json({
      ok: true,
      audio: cached.data,
      mimeType: cached.mimeType,
      cached: true,
    });
    return;
  }

  // Reuse cached audio for normalized duplicate phrasing before hitting disk/API
  const mappedKey = ttsNormalizedCache.get(normalizedKey);
  if (mappedKey) {
    const normCached = ttsCache.get(mappedKey) || readTtsDiskCache(mappedKey);
    if (normCached) {
      ttsCache.set(cacheKey, normCached);
      res.json({
        ok: true,
        audio: normCached.data,
        mimeType: normCached.mimeType,
        cached: true,
      });
      return;
    }
  }

  // Check persistent disk cache before hitting Gemini API quota
  const diskCached = readTtsDiskCache(cacheKey) || readTtsDiskCache(normalizedKey);
  if (diskCached) {
    ttsCache.set(cacheKey, diskCached);
    ttsNormalizedCache.set(normalizedKey, cacheKey);
    res.json({
      ok: true,
      audio: diskCached.data,
      mimeType: diskCached.mimeType,
      cached: true,
    });
    return;
  }

  // Mode Hemat Kuota: skip fresh Gemini API requests for low-priority items
  if (smartSave && priority === 'low') {
    res.status(200).json({
      ok: false,
      fallback: 'browser',
      code: 'SMART_SAVE',
      error: 'Mode Hemat Kuota aktif — melewati panggilan API prioritas rendah.',
    });
    return;
  }

  if (!process.env.GEMINI_API_KEY) {
    res.status(200).json({
      ok: false,
      fallback: 'browser',
      code: 'NO_KEY',
      error: 'GEMINI_API_KEY belum tersedia di server. Beralih otomatis ke suara Browser.',
    });
    return;
  }

  const now = Date.now();
  const candidateModels = (
    ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const
  ).filter((m) => now >= ttsModelCooldownUntil[m]);

  if (candidateModels.length === 0) {
    res.status(200).json({
      ok: false,
      fallback: 'browser',
      code: 'QUOTA_EXCEEDED',
      error: 'Kuota TTS Gemini sedang penuh. Beralih otomatis ke suara Browser.',
    });
    return;
  }

  let lastStatus = 500;
  let lastMsg = '';

  for (const model of candidateModels) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const requestPromise = audioAi.interactions.create(
        {
          model,
          input: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'id-ID',
                voice,
              },
            ],
          },
          store: false,
        },
        {
          maxRetries: 0,
          timeout: 8000,
        }
      );

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(`TTS timeout on ${model}`) as Error & { status?: number };
          timeoutErr.status = 429;
          reject(timeoutErr);
        }, 8500);
      });

      const interaction = await Promise.race([requestPromise, timeoutPromise]);
      clearTimeout(timer);

      const audio = interaction.output_audio;
      if (!audio?.data) {
        lastStatus = 502;
        lastMsg = 'Empty audio output';
        continue;
      }

      const mimeType = audio.mime_type || 'audio/wav';
      ttsCache.set(cacheKey, { data: audio.data, mimeType });
      ttsNormalizedCache.set(normalizedKey, cacheKey);
      writeTtsDiskCache(cacheKey, audio.data);
      writeTtsDiskCache(normalizedKey, audio.data);
      if (ttsCache.size > TTS_CACHE_MAX) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }

      res.json({
        ok: true,
        audio: audio.data,
        mimeType,
        model,
        cached: false,
      });
      return;
    } catch (err: unknown) {
      if (timer) clearTimeout(timer);
      const msg = err instanceof Error ? err.message : String(err);
      const statusCandidate =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status?: number }).status!
          : 500;
      lastStatus = statusCandidate;
      lastMsg = msg;

      const isQuota =
        statusCandidate === 429 || /RESOURCE_EXHAUSTED|quota|rate limit|timeout/i.test(msg);
      if (isQuota) {
        console.warn(`[TTS] Quota/cooldown on ${model}, switching to fallback.`);
        ttsModelCooldownUntil[model] = Date.now() + TTS_MODEL_COOLDOWN_MS;
        continue;
      }

      console.error(`[TTS] Gemini (${model}) error:`, statusCandidate, msg);

      if (
        statusCandidate === 403 ||
        statusCandidate === 400 ||
        /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)
      ) {
        break;
      }
    }
  }

  let code = 'UPSTREAM_ERROR';
  let userError = 'Gagal menghasilkan suara AI. Beralih ke suara Browser.';
  if (
    lastStatus === 403 ||
    lastStatus === 400 ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(lastMsg)
  ) {
    code = 'INVALID_KEY';
    userError = 'Kunci API Gemini tidak valid atau ditolak. Beralih ke suara Browser.';
  } else if (
    lastStatus === 429 ||
    /RESOURCE_EXHAUSTED|quota|rate limit|timeout/i.test(lastMsg)
  ) {
    code = 'QUOTA_EXCEEDED';
    userError = 'Kuota TTS Gemini sedang penuh. Beralih otomatis ke suara Browser.';
  }

  res.status(200).json({
    ok: false,
    fallback: 'browser',
    code,
    error: userError,
  });
});

async function start(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/vite-hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Pos Ronda Malam server listening on http://localhost:${PORT}`);
    console.log(`WebSocket clients: ws://localhost:${PORT}/ws`);
    console.log(`TikFinity Webhook: POST http://localhost:${PORT}/api/webhook/tikfinity`);
  });

  if (process.env.TIKFINITY_WS_URL) {
    connectTikFinityBridge(process.env.TIKFINITY_WS_URL);
  }
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
