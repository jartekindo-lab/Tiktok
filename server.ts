import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import WebSocket, { WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import {
  SAMPLE_COMMENTS,
  SAMPLE_USERS,
  addEventIdIfNew,
  advanceNightClock,
  applyLikeEnergy,
  drainEnergy,
  normalizeIncomingTikFinityPayload,
  pickKtpInspection,
  pickRandomDisturbance,
  pickSmallGiftEffect,
  resolveLikeMilestone,
  resolveSecurityStatus,
  updateLeaderboard,
} from './src/game/rules';
import {
  ALLOWED_TTS_VOICES,
  MAX_TTS_TEXT_LENGTH,
  sanitizeForSpeech,
  type TtsVoice,
} from './src/game/ttsScripts';
import type {
  ClientSimulatePayload,
  EventFeedItem,
  NightRecords,
  ServerGameSnapshot,
  ServerWsMessage,
  SultanEntry,
  TikTokGameEvent,
  WeatherMode,
} from './src/game/types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_TIKFINITY_WS_URL = process.env.TIKFINITY_WS_URL || 'ws://127.0.0.1:21213/';
const MILESTONE_STEP = 50;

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

const ttsCache = new Map<string, { data: string; mimeType: string }>();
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
let totalPassed = 0;
let totalLikes = 0;
let records: NightRecords = {
  bestPassed: 0,
  bestLikes: 0,
  totalSessions: 1,
};
let leaderboard: SultanEntry[] = DEFAULT_LEADERBOARD.map((e) => ({ ...e }));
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
      records: NightRecords;
      weatherMode: WeatherMode;
      totalPassed: number;
      totalLikes: number;
    }>;
    if (Array.isArray(raw.leaderboard) && raw.leaderboard.length > 0) {
      leaderboard = raw.leaderboard.slice(0, 3).map((e) => ({
        username: String(e.username || 'warga'),
        nickname: String(e.nickname || e.username || 'Warga'),
        coins: Math.max(0, Number(e.coins || 0)),
        lastGift: String(e.lastGift || 'Gift'),
      }));
    }
    if (raw.records && typeof raw.records === 'object') {
      records = {
        bestPassed: Math.max(0, Number(raw.records.bestPassed || 0)),
        bestLikes: Math.max(0, Number(raw.records.bestLikes || 0)),
        totalSessions: Math.max(1, Number(raw.records.totalSessions || 1) + 1),
      };
    }
    if (raw.weatherMode === 'rain' || raw.weatherMode === 'clear') {
      weatherMode = raw.weatherMode;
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
      const payload = {
        leaderboard,
        records,
        weatherMode,
        totalPassed,
        totalLikes,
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
  const nextMilestoneLikes = (Math.floor(totalLikes / MILESTONE_STEP) + 1) * MILESTONE_STEP;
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
    totalPassed,
    totalLikes,
    milestoneStep: MILESTONE_STEP,
    nextMilestoneLikes,
    spotlightEndsAt,
    records,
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

function processGameEvent(event: TikTokGameEvent): void {
  if (!addEventIdIfNew(seenEventIds, event.id, 300)) {
    return;
  }

  const now = event.timestamp || Date.now();
  let milestoneHit: { milestone: number; triggerUser: string } | null = null;

  if (event.type === 'comment') {
    const comment = event.comment || 'Assalamualaikum pak!';
    if (event.shouldSpawnResident && !event.ktp) {
      event.ktp = pickKtpInspection();
    }
    const ktpTag = event.ktp ? ` [${event.ktp.label}]` : '';
    pushFeedItem({
      id: event.id,
      type: 'comment',
      user: event.nickname,
      text: `${comment}${ktpTag}`,
      timestamp: now,
    });
    if (event.shouldSpawnResident) {
      totalPassed += 1;
      if (totalPassed > records.bestPassed) records.bestPassed = totalPassed;
    }
  } else if (event.type === 'like') {
    const likes = event.likes || 5;
    const prevLikes = totalLikes;
    totalLikes += likes;
    if (totalLikes > records.bestLikes) records.bestLikes = totalLikes;
    portalEnergy = applyLikeEnergy(portalEnergy, likes);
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

    const ms = resolveLikeMilestone(prevLikes, totalLikes, MILESTONE_STEP);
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
    leaderboard = updateLeaderboard(leaderboard, event.username, event.nickname, coins, giftName, 3);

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
    } else {
      raidEndsAt = Math.max(raidEndsAt, now + 10000);
      guardSleepEndsAt = 0;
      portalEnergy = Math.min(100, Math.round((portalEnergy + 20) * 10) / 10);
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

  // Advance 1 game minute every ~4 real seconds so night shift progresses smoothly
  nightMinutes = advanceNightClock(nightMinutes, dt * 0.25);
  portalEnergy = drainEnergy(portalEnergy, dt, now < guardSleepEndsAt);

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

  if (action === 'reset') {
    nightMinutes = 23 * 60;
    portalEnergy = 78;
    totalPassed = 0;
    totalLikes = 0;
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

  const cacheKey = `${voice}::${style}::${text}`;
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

  // Check persistent disk cache before hitting Gemini API quota
  const diskCached = readTtsDiskCache(cacheKey);
  if (diskCached) {
    ttsCache.set(cacheKey, diskCached);
    res.json({
      ok: true,
      audio: diskCached.data,
      mimeType: diskCached.mimeType,
      cached: true,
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
      writeTtsDiskCache(cacheKey, audio.data);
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
