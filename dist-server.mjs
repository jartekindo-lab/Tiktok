// server.ts
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import WebSocket, { WebSocketServer } from "ws";
import { GoogleGenAI } from "@google/genai";

// src/game/rules.ts
var SPAWN_KEYWORDS = [
  "assalamualaikum",
  "assalamu",
  "salam",
  "lewat pak",
  "lewat",
  "permisi",
  "punten",
  "misi pak",
  "misi",
  "buka pak",
  "numpang",
  "masuk pak",
  "pulang",
  "halo pak"
];
var SAMPLE_COMMENTS = [
  "Assalamualaikum Pak Satpam!",
  "Lewat pak, habis lembur",
  "Permisi pak, buka portal",
  "Punten pak mau beli mie",
  "Misi pak, paket kos no 7",
  "Assalamualaikum, ngopi dulu pak",
  "Buka pak, gerimis nih"
];
var SAMPLE_USERS = [
  { username: "mas_budi_ojol", nickname: "Budi Ojol" },
  { username: "mbak_siti_kos", nickname: "Siti Kos B" },
  { username: "dika_lembur", nickname: "Dika Gaming" },
  { username: "rizky_seblak", nickname: "Rizky Seblak" },
  { username: "nina_skripsi", nickname: "Nina Skripsi" },
  { username: "pak_rt_sultan", nickname: "Pak RT Sultan" },
  { username: "tante_yuli", nickname: "Tante Yuli" },
  { username: "arief_begadang", nickname: "Arief Begadang" }
];
var KTP_INSPECTIONS = [
  {
    kind: "ok",
    label: "KTP Asli \u2713",
    guardReply: "Oke sip, monggo!",
    extraWaitSec: 0.9,
    isWarning: false
  },
  {
    kind: "lembur",
    label: "Kartu Lembur",
    guardReply: "Capek ya, hati-hati!",
    extraWaitSec: 1.1,
    isWarning: false
  },
  {
    kind: "cod",
    label: "Paket COD",
    guardReply: "Cepat ya mas kurir!",
    extraWaitSec: 1,
    isWarning: false
  },
  {
    kind: "missing",
    label: "Lupa KTP!",
    guardReply: "Waduh, besok bawa ya!",
    extraWaitSec: 2,
    isWarning: true
  },
  {
    kind: "expired",
    label: "KTP Lawas!",
    guardReply: "Foto masih SMP nih!",
    extraWaitSec: 1.9,
    isWarning: true
  }
];
function pickKtpInspection(rng = Math.random) {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * KTP_INSPECTIONS.length);
  return KTP_INSPECTIONS[idx];
}
function matchesSpawnKeyword(comment) {
  const normalized = comment.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return false;
  return SPAWN_KEYWORDS.some((kw) => normalized.includes(kw));
}
function classifyGiftTier(coins) {
  if (coins >= 100) return "large";
  if (coins >= 11) return "medium";
  return "small";
}
function pickRandomDisturbance(rng = Math.random) {
  const pool = ["cats", "nasgor", "pocong", "maling", "brong"];
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * pool.length);
  return pool[idx];
}
function pickSmallGiftEffect(rng = Math.random) {
  return rng() < 0.72 ? "sleep" : "coffee";
}
function clampEnergy(energy) {
  return Math.max(0, Math.min(100, Math.round(energy * 10) / 10));
}
function applyLikeEnergy(currentEnergy, likeCount) {
  const safeLikes = Math.max(1, Math.min(50, Math.floor(likeCount)));
  return clampEnergy(currentEnergy + safeLikes * 3.5);
}
function resolveLikeMilestone(prevLikes, nextLikes, step = 50) {
  const safeStep = Math.max(10, Math.floor(step));
  const prevBucket = Math.floor(Math.max(0, prevLikes) / safeStep);
  const nextBucket = Math.floor(Math.max(0, nextLikes) / safeStep);
  return {
    crossed: nextBucket > prevBucket,
    milestone: nextBucket * safeStep,
    nextMilestoneLikes: (nextBucket + 1) * safeStep
  };
}
function drainEnergy(currentEnergy, dtSeconds, isSleeping) {
  const rate = isSleeping ? 0.14 : 0.22;
  const floor = isSleeping ? 20 : 32;
  const next = currentEnergy - Math.max(0, dtSeconds) * rate;
  return clampEnergy(Math.max(Math.min(currentEnergy, floor), next));
}
function advanceNightClock(currentMinutes, deltaMinutes) {
  const START = 23 * 60;
  const END_OFFSET = 6 * 60;
  const offsetFromStart = ((currentMinutes - START) % 1440 + 1440) % 1440;
  const nextOffset = (offsetFromStart + deltaMinutes) % END_OFFSET;
  return (START + nextOffset) % 1440;
}
function updateLeaderboard(current, username, nickname, coins, giftName, limit = 3) {
  const cleanUser = username.trim() || "warga_misterius";
  const cleanCoins = Math.max(0, Math.floor(coins));
  if (cleanCoins <= 0) return current.slice(0, limit);
  const map = /* @__PURE__ */ new Map();
  for (const entry of current) {
    map.set(entry.username.toLowerCase(), { ...entry });
  }
  const key = cleanUser.toLowerCase();
  const existing = map.get(key);
  if (existing) {
    existing.coins += cleanCoins;
    existing.nickname = nickname || existing.nickname;
    existing.lastGift = giftName || existing.lastGift;
  } else {
    map.set(key, {
      username: cleanUser,
      nickname: nickname || cleanUser,
      coins: cleanCoins,
      lastGift: giftName || "Gift"
    });
  }
  return Array.from(map.values()).sort((a, b) => b.coins - a.coins || a.username.localeCompare(b.username)).slice(0, limit);
}
function resolveSecurityStatus(params) {
  if (params.now < params.raidEndsAt) return "Kacau";
  if (params.now < params.disturbanceEndsAt || params.now < params.guardSleepEndsAt || params.portalEnergy < 28) {
    return "Waspada";
  }
  return "Aman";
}
function addEventIdIfNew(seenIds, id, maxSize = 200) {
  if (seenIds.has(id)) return false;
  seenIds.add(id);
  if (seenIds.size > maxSize) {
    const oldest = seenIds.values().next().value;
    if (oldest !== void 0) seenIds.delete(oldest);
  }
  return true;
}
function normalizeIncomingTikFinityPayload(raw, source, now = Date.now(), rng = Math.random) {
  const rawEvent = String(raw.event || raw.type || "").toLowerCase();
  const data = raw.data && typeof raw.data === "object" && !Array.isArray(raw.data) ? raw.data : raw;
  const username = String(
    data.uniqueId || data.username || data.user || data.userId || "penonton_live"
  ).replace(/^@/, "").slice(0, 24);
  const nickname = String(data.nickname || data.displayName || username).slice(0, 24);
  const eventId = String(
    data.msgId || data.eventId || raw.id || `${source}-${now}-${Math.floor(rng() * 1e6)}`
  );
  if (rawEvent === "chat" || rawEvent === "comment" || typeof data.comment === "string") {
    const comment = String(data.comment || data.text || data.message || "Assalamualaikum pak!").slice(
      0,
      90
    );
    const shouldSpawn = matchesSpawnKeyword(comment) || source === "simulator";
    return {
      id: eventId,
      source,
      timestamp: now,
      type: "comment",
      username,
      nickname,
      comment,
      shouldSpawnResident: shouldSpawn,
      ktp: shouldSpawn ? pickKtpInspection(rng) : void 0
    };
  }
  if (rawEvent === "like" || typeof data.likeCount === "number" || typeof data.likes === "number") {
    const likes = Math.max(1, Math.min(50, Number(data.likeCount || data.likes || 5)));
    return {
      id: eventId,
      source,
      timestamp: now,
      type: "like",
      username,
      nickname,
      likes: Number.isFinite(likes) ? likes : 5
    };
  }
  if (rawEvent === "gift" || typeof data.diamondCount === "number" || typeof data.coins === "number" || typeof data.giftName === "string") {
    if (data.giftType === 1 && data.repeatEnd === false) {
      return null;
    }
    const repeatCount = Math.max(1, Number(data.repeatCount || 1));
    const unitCoins = Math.max(
      1,
      Number(data.coins || data.diamondCount || data.giftValue || 1)
    );
    const coins = Math.round(unitCoins * (data.coins ? 1 : repeatCount));
    const giftName = String(
      data.giftName || data.gift || (coins >= 100 ? "Topi Sultan" : coins >= 11 ? "Donat" : "Mawar")
    ).slice(0, 28);
    const tier = classifyGiftTier(coins);
    return {
      id: eventId,
      source,
      timestamp: now,
      type: "gift",
      username,
      nickname,
      giftName,
      coins,
      tier,
      smallEffect: tier === "small" ? pickSmallGiftEffect(rng) : void 0,
      disturbance: tier === "medium" ? pickRandomDisturbance(rng) : void 0
    };
  }
  return null;
}

// src/game/ttsScripts.ts
var ALLOWED_TTS_VOICES = [
  "Charon",
  "Puck",
  "Kore",
  "Fenrir",
  "Zephyr"
];
var MAX_TTS_TEXT_LENGTH = 220;
function sanitizeForSpeech(raw, maxLen = 140) {
  return raw.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ").replace(/@+/g, "").replace(/_/g, " ").replace(/[~^*|`<>[\]{}]/g, " ").replace(/([!?.]){2,}/g, "$1").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var DEFAULT_TIKFINITY_WS_URL = process.env.TIKFINITY_WS_URL || "ws://127.0.0.1:21213/";
var MILESTONE_STEP = 50;
var DATA_DIR = path.resolve(__dirname, "data");
var STATE_FILE = path.join(DATA_DIR, "ronda-state.json");
var TTS_CACHE_DIR = path.join(DATA_DIR, "tts-cache");
function ensureDataDirs() {
  try {
    fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
  } catch {
  }
}
ensureDataDirs();
var audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 9e3,
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var ttsCache = /* @__PURE__ */ new Map();
var TTS_CACHE_MAX = 120;
var ttsRateBuckets = /* @__PURE__ */ new Map();
var TTS_MODEL_COOLDOWN_MS = 10 * 6e4;
var ttsModelCooldownUntil = {
  "gemini-3.8-flash-lite-tts": 0,
  "gemini-3.8-flash-tts": 0
};
function ttsDiskKey(cacheKey) {
  return crypto.createHash("sha1").update(cacheKey).digest("hex");
}
function readTtsDiskCache(cacheKey) {
  try {
    const file = path.join(TTS_CACHE_DIR, `${ttsDiskKey(cacheKey)}.wav`);
    if (!fs.existsSync(file)) return null;
    const buf = fs.readFileSync(file);
    if (buf.length < 44) return null;
    return { data: buf.toString("base64"), mimeType: "audio/wav" };
  } catch {
    return null;
  }
}
function writeTtsDiskCache(cacheKey, base64Data) {
  try {
    const file = path.join(TTS_CACHE_DIR, `${ttsDiskKey(cacheKey)}.wav`);
    fs.writeFileSync(file, Buffer.from(base64Data, "base64"));
  } catch {
  }
}
function checkTtsRateLimit(ip, now = Date.now()) {
  const windowMs = 1e4;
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
var DEFAULT_LEADERBOARD = [
  { username: "pak_rt_sultan", nickname: "Pak RT Sultan", coins: 120, lastGift: "Topi Sultan" },
  { username: "mbak_siti_kos", nickname: "Siti Kos B", coins: 45, lastGift: "Donat" },
  { username: "mas_budi_ojol", nickname: "Budi Ojol", coins: 15, lastGift: "Kopi" }
];
var nightMinutes = 23 * 60;
var portalEnergy = 78;
var weatherMode = "clear";
var totalPassed = 0;
var totalLikes = 0;
var records = {
  bestPassed: 0,
  bestLikes: 0,
  totalSessions: 1
};
var leaderboard = DEFAULT_LEADERBOARD.map((e) => ({ ...e }));
var recentEvents = [
  {
    id: "boot-1",
    type: "system",
    user: "Pos Ronda",
    text: "Shift malam dimulai. Portal dijaga Pak Satpam.",
    timestamp: Date.now()
  }
];
var raidEndsAt = 0;
var disturbanceEndsAt = 0;
var guardSleepEndsAt = 0;
var guardCoffeeEndsAt = 0;
var spotlightEndsAt = 0;
var tikfinityUrl = DEFAULT_TIKFINITY_WS_URL;
var tikfinityConnected = false;
var tikfinityReconnecting = false;
var tikfinityDesired = false;
var tikfinityRetryAttempt = 0;
var tikfinityRetryTimer = null;
var tikfinitySocket = null;
var seenEventIds = /* @__PURE__ */ new Set();
var simCounter = 0;
var persistTimer = null;
function loadPersistedState() {
  try {
    if (!fs.existsSync(STATE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    if (Array.isArray(raw.leaderboard) && raw.leaderboard.length > 0) {
      leaderboard = raw.leaderboard.slice(0, 3).map((e) => ({
        username: String(e.username || "warga"),
        nickname: String(e.nickname || e.username || "Warga"),
        coins: Math.max(0, Number(e.coins || 0)),
        lastGift: String(e.lastGift || "Gift")
      }));
    }
    if (raw.records && typeof raw.records === "object") {
      records = {
        bestPassed: Math.max(0, Number(raw.records.bestPassed || 0)),
        bestLikes: Math.max(0, Number(raw.records.bestLikes || 0)),
        totalSessions: Math.max(1, Number(raw.records.totalSessions || 1) + 1)
      };
    }
    if (raw.weatherMode === "rain" || raw.weatherMode === "clear") {
      weatherMode = raw.weatherMode;
    }
    if (typeof raw.totalPassed === "number") totalPassed = Math.max(0, Math.floor(raw.totalPassed));
    if (typeof raw.totalLikes === "number") totalLikes = Math.max(0, Math.floor(raw.totalLikes));
  } catch {
  }
}
function schedulePersist() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const payload = {
        leaderboard,
        records,
        weatherMode,
        totalPassed,
        totalLikes
      };
      const tmpFile = `${STATE_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), "utf8");
      fs.renameSync(tmpFile, STATE_FILE);
    } catch {
    }
  }, 800);
}
loadPersistedState();
var app = express();
app.use(express.json({ limit: "256kb" }));
function getSnapshot(now = Date.now()) {
  const nextMilestoneLikes = (Math.floor(totalLikes / MILESTONE_STEP) + 1) * MILESTONE_STEP;
  return {
    nightMinutes,
    portalEnergy,
    securityStatus: resolveSecurityStatus({
      now,
      raidEndsAt,
      disturbanceEndsAt,
      guardSleepEndsAt,
      portalEnergy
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
    guardCoffeeEndsAt
  };
}
function pushFeedItem(item) {
  recentEvents = [item, ...recentEvents].slice(0, 14);
}
var server = http.createServer(app);
var wss = new WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => {
  try {
    const pathname = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`).pathname;
    if (pathname === "/ws") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    }
  } catch {
    socket.destroy();
  }
});
function broadcast(msg) {
  const serialized = JSON.stringify(msg);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}
function processGameEvent(event) {
  if (!addEventIdIfNew(seenEventIds, event.id, 300)) {
    return;
  }
  const now = event.timestamp || Date.now();
  let milestoneHit = null;
  if (event.type === "comment") {
    const comment = event.comment || "Assalamualaikum pak!";
    if (event.shouldSpawnResident && !event.ktp) {
      event.ktp = pickKtpInspection();
    }
    const ktpTag = event.ktp ? ` [${event.ktp.label}]` : "";
    pushFeedItem({
      id: event.id,
      type: "comment",
      user: event.nickname,
      text: `${comment}${ktpTag}`,
      timestamp: now
    });
    if (event.shouldSpawnResident) {
      totalPassed += 1;
      if (totalPassed > records.bestPassed) records.bestPassed = totalPassed;
    }
  } else if (event.type === "like") {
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
      type: "like",
      user: event.nickname,
      text: wasSleeping ? `Tap ${likes}x membangunkan Pak Satpam!` : `Tap ${likes}x mengisi energi portal`,
      timestamp: now
    });
    const ms = resolveLikeMilestone(prevLikes, totalLikes, MILESTONE_STEP);
    if (ms.crossed) {
      spotlightEndsAt = now + 1e4;
      guardCoffeeEndsAt = Math.max(guardCoffeeEndsAt, now + 6e3);
      portalEnergy = Math.min(100, Math.round((portalEnergy + 18) * 10) / 10);
      pushFeedItem({
        id: `ms-${ms.milestone}-${now}`,
        type: "system",
        user: "Milestone!",
        text: `Target ${ms.milestone} like tercapai! Lampu sorot & kopi gratis aktif!`,
        timestamp: now
      });
      milestoneHit = { milestone: ms.milestone, triggerUser: event.nickname };
    }
  } else if (event.type === "gift") {
    const coins = event.coins || 1;
    const giftName = event.giftName || "Gift";
    leaderboard = updateLeaderboard(leaderboard, event.username, event.nickname, coins, giftName, 3);
    if (event.tier === "small") {
      const effect = event.smallEffect || "sleep";
      if (effect === "sleep") {
        guardSleepEndsAt = Math.max(guardSleepEndsAt, now + 9500);
        guardCoffeeEndsAt = 0;
        pushFeedItem({
          id: event.id,
          type: "gift",
          user: event.nickname,
          text: `Kirim ${giftName} (${coins} koin) \u2014 Pak Satpam ngantuk!`,
          timestamp: now,
          tier: "small"
        });
      } else {
        guardSleepEndsAt = 0;
        guardCoffeeEndsAt = now + 7500;
        portalEnergy = Math.min(100, Math.round((portalEnergy + 14) * 10) / 10);
        pushFeedItem({
          id: event.id,
          type: "gift",
          user: event.nickname,
          text: `Lempar ${giftName} (${coins} koin) \u2014 Ngopi santai!`,
          timestamp: now,
          tier: "small"
        });
      }
    } else if (event.tier === "medium") {
      const kind = event.disturbance || pickRandomDisturbance();
      event.disturbance = kind;
      disturbanceEndsAt = Math.max(disturbanceEndsAt, now + 8500);
      const label = kind === "cats" ? "Dua kucing berantem melintas!" : kind === "nasgor" ? "Gerobak nasi goreng tek-tek lewat!" : kind === "maling" ? "Maling ayam kabur lewat pos!" : kind === "brong" ? "Motor knalpot brong ngebut!" : "Pocong nyasar lompat-lompat!";
      pushFeedItem({
        id: event.id,
        type: "gift",
        user: event.nickname,
        text: `${giftName} (${coins} koin) \u2014 ${label}`,
        timestamp: now,
        tier: "medium"
      });
    } else {
      raidEndsAt = Math.max(raidEndsAt, now + 1e4);
      guardSleepEndsAt = 0;
      portalEnergy = Math.min(100, Math.round((portalEnergy + 20) * 10) / 10);
      pushFeedItem({
        id: event.id,
        type: "gift",
        user: event.nickname,
        text: `${giftName} (${coins} koin) \u2014 RAZIA GABUNGAN!`,
        timestamp: now,
        tier: "large"
      });
    }
  }
  schedulePersist();
  const snap = getSnapshot(now);
  broadcast({
    type: "tiktok:event",
    event,
    snapshot: snap
  });
  if (milestoneHit) {
    broadcast({
      type: "milestone:reached",
      milestone: milestoneHit.milestone,
      triggerUser: milestoneHit.triggerUser,
      snapshot: snap
    });
  }
}
function clearTikFinityRetry() {
  if (tikfinityRetryTimer) {
    clearTimeout(tikfinityRetryTimer);
    tikfinityRetryTimer = null;
  }
}
function scheduleTikFinityReconnect() {
  if (!tikfinityDesired || tikfinityRetryTimer) return;
  const delayMs = Math.min(3e4, 2e3 * Math.pow(1.6, tikfinityRetryAttempt));
  tikfinityRetryAttempt += 1;
  tikfinityReconnecting = true;
  broadcast({
    type: "status:tikfinity",
    connected: false,
    reconnecting: true,
    url: tikfinityUrl,
    message: `Mencoba sambung ulang TikFinity dalam ${Math.round(delayMs / 1e3)}d...`
  });
  tikfinityRetryTimer = setTimeout(() => {
    tikfinityRetryTimer = null;
    if (tikfinityDesired) {
      connectTikFinityBridge(tikfinityUrl, true);
    }
  }, delayMs);
}
function disconnectTikFinityBridge() {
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
    }
    tikfinitySocket = null;
  }
  broadcast({
    type: "status:tikfinity",
    connected: false,
    reconnecting: false,
    url: tikfinityUrl,
    message: "Koneksi TikFinity diputuskan."
  });
  broadcast({ type: "state:sync", payload: getSnapshot() });
}
function connectTikFinityBridge(targetUrl, isRetry = false) {
  clearTikFinityRetry();
  if (tikfinitySocket) {
    try {
      tikfinitySocket.removeAllListeners();
      tikfinitySocket.close();
    } catch {
    }
    tikfinitySocket = null;
  }
  tikfinityUrl = targetUrl.trim() || DEFAULT_TIKFINITY_WS_URL;
  tikfinityConnected = false;
  tikfinityDesired = true;
  if (!isRetry) {
    tikfinityRetryAttempt = 0;
  }
  let parsed;
  try {
    parsed = new URL(tikfinityUrl);
  } catch {
    tikfinityDesired = false;
    broadcast({
      type: "status:tikfinity",
      connected: false,
      reconnecting: false,
      url: tikfinityUrl,
      message: "URL WebSocket tidak valid."
    });
    return;
  }
  if (parsed.protocol !== "ws:" && parsed.protocol !== "wss:") {
    tikfinityDesired = false;
    broadcast({
      type: "status:tikfinity",
      connected: false,
      reconnecting: false,
      url: tikfinityUrl,
      message: "Gunakan protokol ws:// atau wss://."
    });
    return;
  }
  try {
    const ws = new WebSocket(tikfinityUrl, { handshakeTimeout: 3e3 });
    tikfinitySocket = ws;
    ws.on("open", () => {
      tikfinityConnected = true;
      tikfinityReconnecting = false;
      tikfinityRetryAttempt = 0;
      pushFeedItem({
        id: `tf-open-${Date.now()}`,
        type: "system",
        user: "TikFinity",
        text: `Terhubung ke ${tikfinityUrl}`,
        timestamp: Date.now()
      });
      broadcast({
        type: "status:tikfinity",
        connected: true,
        reconnecting: false,
        url: tikfinityUrl,
        message: "Terhubung ke TikFinity."
      });
      broadcast({ type: "state:sync", payload: getSnapshot() });
    });
    ws.on("message", (rawBuf) => {
      try {
        const parsedMsg = JSON.parse(rawBuf.toString("utf8"));
        const normalized = normalizeIncomingTikFinityPayload(parsedMsg, "tikfinity");
        if (normalized) {
          processGameEvent(normalized);
        }
      } catch {
      }
    });
    ws.on("error", () => {
      tikfinityConnected = false;
    });
    ws.on("close", () => {
      const wasConnected = tikfinityConnected;
      tikfinityConnected = false;
      if (wasConnected) {
        broadcast({
          type: "status:tikfinity",
          connected: false,
          reconnecting: tikfinityDesired,
          url: tikfinityUrl,
          message: "Koneksi TikFinity terputus."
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
wss.on("connection", (socket) => {
  socket.send(JSON.stringify({ type: "state:sync", payload: getSnapshot() }));
  socket.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString("utf8"));
      if (msg.type === "state:request") {
        socket.send(JSON.stringify({ type: "state:sync", payload: getSnapshot() }));
      }
    } catch {
    }
  });
});
var lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(2, (now - lastTick) / 1e3);
  lastTick = now;
  nightMinutes = advanceNightClock(nightMinutes, dt * 0.25);
  portalEnergy = drainEnergy(portalEnergy, dt, now < guardSleepEndsAt);
  if (wss.clients.size > 0) {
    broadcast({ type: "state:sync", payload: getSnapshot(now) });
  }
}, 1e3);
app.get("/api/state", (_req, res) => {
  res.json(getSnapshot());
});
var handleWebhook = (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ ok: false, error: "Payload JSON harus berupa objek." });
    return;
  }
  const normalized = normalizeIncomingTikFinityPayload(body, "webhook");
  if (!normalized) {
    res.status(400).json({ ok: false, error: "Format event TikFinity tidak dikenali." });
    return;
  }
  processGameEvent(normalized);
  res.json({ ok: true, event: normalized, snapshot: getSnapshot() });
};
app.post("/api/webhook/tikfinity", handleWebhook);
app.post("/api/event", handleWebhook);
app.post("/api/tikfinity/connect", (req, res) => {
  const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : DEFAULT_TIKFINITY_WS_URL;
  if (!/^wss?:\/\/(localhost|127\.0\.0\.1|\d{1,3}(\.\d{1,3}){3}|[a-zA-Z0-9.-]+)(:\d+)?(\/.*)?$/.test(rawUrl)) {
    res.status(400).json({ ok: false, error: "Format URL WebSocket tidak valid." });
    return;
  }
  connectTikFinityBridge(rawUrl);
  res.json({
    ok: true,
    url: tikfinityUrl,
    connected: tikfinityConnected,
    reconnecting: tikfinityReconnecting
  });
});
app.post("/api/tikfinity/disconnect", (_req, res) => {
  disconnectTikFinityBridge();
  res.json({ ok: true, connected: false, reconnecting: false });
});
app.post("/api/simulate", (req, res) => {
  const payload = req.body || {};
  const action = payload.action;
  const now = Date.now();
  simCounter += 1;
  if (action === "weather") {
    weatherMode = payload.weatherMode === "rain" ? "rain" : "clear";
    pushFeedItem({
      id: `weather-${now}`,
      type: "system",
      user: "Cuaca",
      text: weatherMode === "rain" ? "Hujan rintik malam mulai turun di kompleks." : "Langit kembali cerah berbintang.",
      timestamp: now
    });
    schedulePersist();
    const snap = getSnapshot(now);
    broadcast({ type: "state:sync", payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "set_time") {
    const mins = Number(payload.nightMinutes);
    if (Number.isFinite(mins)) {
      nightMinutes = (Math.floor(mins) % 1440 + 1440) % 1440;
    }
    const snap = getSnapshot(now);
    broadcast({ type: "state:sync", payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "reset") {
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
        type: "system",
        user: "Pos Ronda",
        text: payload.keepLeaderboard ? "Shift malam baru dimulai pukul 23:00 (Top Sultan dipertahankan)." : "Malam baru dimulai ulang pukul 23:00.",
        timestamp: now
      }
    ];
    schedulePersist();
    broadcast({ type: "state:sync", payload: getSnapshot(now) });
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  const pick = SAMPLE_USERS[simCounter % SAMPLE_USERS.length];
  const username = (payload.username || pick.username).replace(/^@/, "").trim().slice(0, 24) || pick.username;
  const nickname = payload.username ? username : pick.nickname;
  const id = `sim-${now}-${simCounter}`;
  let event = null;
  if (action === "comment") {
    const comment = (payload.comment || "").trim().slice(0, 90) || SAMPLE_COMMENTS[simCounter % SAMPLE_COMMENTS.length];
    event = {
      id,
      source: "simulator",
      timestamp: now,
      type: "comment",
      username,
      nickname,
      comment,
      shouldSpawnResident: true,
      ktp: pickKtpInspection()
    };
  } else if (action === "like") {
    event = {
      id,
      source: "simulator",
      timestamp: now,
      type: "like",
      username,
      nickname,
      likes: 10
    };
  } else if (action === "gift_small") {
    const effect = payload.smallEffect || pickSmallGiftEffect();
    event = {
      id,
      source: "simulator",
      timestamp: now,
      type: "gift",
      username,
      nickname,
      giftName: effect === "coffee" ? "Kopi Susu" : "Mawar",
      coins: effect === "coffee" ? 5 : 1,
      tier: "small",
      smallEffect: effect
    };
  } else if (action === "gift_medium") {
    const disturbance = payload.disturbance || pickRandomDisturbance();
    event = {
      id,
      source: "simulator",
      timestamp: now,
      type: "gift",
      username,
      nickname,
      giftName: "Donat Malam",
      coins: 30,
      tier: "medium",
      disturbance
    };
  } else if (action === "gift_large") {
    event = {
      id,
      source: "simulator",
      timestamp: now,
      type: "gift",
      username,
      nickname,
      giftName: "Singa Sultan",
      coins: 500,
      tier: "large"
    };
  }
  if (!event) {
    res.status(400).json({ ok: false, error: "Aksi simulasi tidak dikenal." });
    return;
  }
  processGameEvent(event);
  res.json({ ok: true, event, snapshot: getSnapshot(now) });
});
app.post("/api/tts", async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || "local";
  if (!checkTtsRateLimit(clientIp)) {
    res.status(429).json({
      ok: false,
      fallback: "browser",
      code: "RATE_LIMIT",
      error: "Terlalu banyak permintaan suara dalam waktu singkat. Coba sebentar lagi."
    });
    return;
  }
  const rawText = typeof req.body?.text === "string" ? req.body.text : "";
  const text = sanitizeForSpeech(rawText, MAX_TTS_TEXT_LENGTH);
  if (!text) {
    res.status(400).json({ ok: false, code: "INVALID_TEXT", error: "Teks TTS tidak boleh kosong." });
    return;
  }
  const rawVoice = typeof req.body?.voice === "string" ? req.body.voice : "Charon";
  const voice = ALLOWED_TTS_VOICES.includes(rawVoice) ? rawVoice : "Charon";
  const rawStyle = typeof req.body?.style === "string" ? req.body.style.trim() : "";
  const style = (rawStyle || "Warm, natural Indonesian speaker with lively expression").slice(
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
      cached: true
    });
    return;
  }
  const diskCached = readTtsDiskCache(cacheKey);
  if (diskCached) {
    ttsCache.set(cacheKey, diskCached);
    res.json({
      ok: true,
      audio: diskCached.data,
      mimeType: diskCached.mimeType,
      cached: true
    });
    return;
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(200).json({
      ok: false,
      fallback: "browser",
      code: "NO_KEY",
      error: "GEMINI_API_KEY belum tersedia di server. Beralih otomatis ke suara Browser."
    });
    return;
  }
  const now = Date.now();
  const candidateModels = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"].filter((m) => now >= ttsModelCooldownUntil[m]);
  if (candidateModels.length === 0) {
    res.status(200).json({
      ok: false,
      fallback: "browser",
      code: "QUOTA_EXCEEDED",
      error: "Kuota TTS Gemini sedang penuh. Beralih otomatis ke suara Browser."
    });
    return;
  }
  let lastStatus = 500;
  let lastMsg = "";
  for (const model of candidateModels) {
    let timer;
    try {
      const requestPromise = audioAi.interactions.create(
        {
          model,
          input: [
            {
              type: "text",
              text,
              annotations: [
                {
                  type: "speech_metadata",
                  style
                }
              ]
            }
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [
              {
                language: "id-ID",
                voice
              }
            ]
          },
          store: false
        },
        {
          maxRetries: 0,
          timeout: 8e3
        }
      );
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(`TTS timeout on ${model}`);
          timeoutErr.status = 429;
          reject(timeoutErr);
        }, 8500);
      });
      const interaction = await Promise.race([requestPromise, timeoutPromise]);
      clearTimeout(timer);
      const audio = interaction.output_audio;
      if (!audio?.data) {
        lastStatus = 502;
        lastMsg = "Empty audio output";
        continue;
      }
      const mimeType = audio.mime_type || "audio/wav";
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
        cached: false
      });
      return;
    } catch (err) {
      if (timer) clearTimeout(timer);
      const msg = err instanceof Error ? err.message : String(err);
      const statusCandidate = typeof err?.status === "number" ? err.status : 500;
      lastStatus = statusCandidate;
      lastMsg = msg;
      const isQuota = statusCandidate === 429 || /RESOURCE_EXHAUSTED|quota|rate limit|timeout/i.test(msg);
      if (isQuota) {
        console.warn(`[TTS] Quota/cooldown on ${model}, switching to fallback.`);
        ttsModelCooldownUntil[model] = Date.now() + TTS_MODEL_COOLDOWN_MS;
        continue;
      }
      console.error(`[TTS] Gemini (${model}) error:`, statusCandidate, msg);
      if (statusCandidate === 403 || statusCandidate === 400 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        break;
      }
    }
  }
  let code = "UPSTREAM_ERROR";
  let userError = "Gagal menghasilkan suara AI. Beralih ke suara Browser.";
  if (lastStatus === 403 || lastStatus === 400 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(lastMsg)) {
    code = "INVALID_KEY";
    userError = "Kunci API Gemini tidak valid atau ditolak. Beralih ke suara Browser.";
  } else if (lastStatus === 429 || /RESOURCE_EXHAUSTED|quota|rate limit|timeout/i.test(lastMsg)) {
    code = "QUOTA_EXCEEDED";
    userError = "Kuota TTS Gemini sedang penuh. Beralih otomatis ke suara Browser.";
  }
  res.status(200).json({
    ok: false,
    fallback: "browser",
    code,
    error: userError
  });
});
async function start() {
  const isProd = process.env.NODE_ENV === "production";
  if (isProd) {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server, path: "/vite-hmr" }
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Pos Ronda Malam server listening on http://localhost:${PORT}`);
    console.log(`WebSocket clients: ws://localhost:${PORT}/ws`);
    console.log(`TikFinity Webhook: POST http://localhost:${PORT}/api/webhook/tikfinity`);
  });
  if (process.env.TIKFINITY_WS_URL) {
    connectTikFinityBridge(process.env.TIKFINITY_WS_URL);
  }
}
start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
