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
var DEFAULT_LIVE_PRESETS = {
  clockSpeed: 1,
  milestoneStep: 50,
  defaultWeather: "clear",
  profanityFilter: true,
  directorMode: true,
  theme: "normal",
  boardMessage: "",
  autoDemo: false,
  tickerText: "",
  guardName: "Pak Satpam",
  guardUniform: "satpam",
  cameraPreset: "normal",
  guardAutoReply: true,
  autoDuet: true,
  ttsSmartSave: true
};
var PANTUN_BANK = [
  "Beli gorengan di simpang tiga, jangan lupa bawa uang receh. Ronda malam harus siaga, biar kompleks aman dan kece!",
  "Minum kopi di pos ronda, angin malam berhembus pelan. Salam sapa buat semua warga, semoga rezeki selalu lancar jaya!",
  "Ada kucing naik genteng, lihat bulan terang benderang. Jangan lewat sambil bengong, tunjukkan KTP biar tenang!",
  "Jalan-jalan ke pasar baru, beli pisang goreng hangat. Buat warga yang lagi lembur, jaga kesehatan dan tetap semangat!"
];
function pickPantun(rng = Math.random) {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * PANTUN_BANK.length);
  return PANTUN_BANK[idx];
}
function parseChatCommand(comment) {
  const norm = comment.trim().toLowerCase();
  if (!norm.startsWith("!")) return null;
  const cmd = norm.split(/\s+/)[0];
  if (cmd === "!joget" || cmd === "!dance") return "joget";
  if (cmd === "!kopi" || cmd === "!ngopi") return "kopi";
  if (cmd === "!senter" || cmd === "!cek") return "senter";
  if (cmd === "!pantun") return "pantun";
  return null;
}
function resolveHallOfFameBadge(totalCoins) {
  if (totalCoins >= 500) return "Bos Ronda";
  if (totalCoins >= 200) return "Juragan Kopi";
  if (totalCoins >= 80) return "Penjaga Kompleks";
  return "Warga Teladan";
}
function updateHallOfFame(current, username, nickname, coins, limit = 10, avatarUrl) {
  const cleanUser = username.trim() || "warga_misterius";
  const cleanCoins = Math.max(0, Math.floor(coins));
  if (cleanCoins <= 0) return current.slice(0, limit);
  const map = /* @__PURE__ */ new Map();
  for (const e of current) {
    map.set(e.username.toLowerCase(), { ...e });
  }
  const key = cleanUser.toLowerCase();
  const prev = map.get(key);
  if (prev) {
    prev.totalCoins += cleanCoins;
    prev.totalGifts += 1;
    prev.nickname = nickname || prev.nickname;
    prev.badge = resolveHallOfFameBadge(prev.totalCoins);
    if (avatarUrl) prev.avatarUrl = avatarUrl;
  } else {
    map.set(key, {
      username: cleanUser,
      nickname: nickname || cleanUser,
      totalCoins: cleanCoins,
      totalGifts: 1,
      badge: resolveHallOfFameBadge(cleanCoins),
      avatarUrl
    });
  }
  return Array.from(map.values()).sort((a, b) => b.totalCoins - a.totalCoins || a.username.localeCompare(b.username)).slice(0, limit);
}
function computePosLevel(shiftCoins2, totalLikes2) {
  const score = Math.max(0, shiftCoins2) + Math.max(0, totalLikes2) * 1.5;
  if (score >= 450) return 3;
  if (score >= 220) return 2;
  if (score >= 90) return 1;
  return 0;
}
function nextGiftCombo(current, username, giftName, now = Date.now(), windowMs = 1e4) {
  if (current && now < current.endsAt) {
    return {
      count: current.count + 1,
      lastUser: username,
      lastGift: giftName,
      endsAt: now + windowMs
    };
  }
  return {
    count: 1,
    lastUser: username,
    lastGift: giftName,
    endsAt: now + windowMs
  };
}
var SCENARIO_CONFIGS = {
  start_live: {
    label: "Mulai Live",
    nightMinutes: 23 * 60,
    weatherMode: "clear",
    presets: {
      theme: "normal",
      clockSpeed: 1,
      cameraPreset: "normal",
      boardMessage: "Selamat Datang di Ronda!",
      tickerText: 'LIVE \xB7 Ketik "assalamualaikum" untuk lewat portal atau !joget / !pantun!',
      autoDemo: true
    }
  },
  hype: {
    label: "Momen Hype",
    nightMinutes: 0 * 60 + 30,
    weatherMode: "clear",
    presets: {
      theme: "agustusan",
      clockSpeed: 2,
      cameraPreset: "gate",
      boardMessage: "Ronda Hype! Tap Terus!",
      tickerText: "EVENT HYPE \xB7 Tap layar & kirim gift biar kembang api dan mobil patroli keluar!"
    },
    fireworks: true,
    patrol: true
  },
  sahur: {
    label: "Santai Sahur",
    nightMinutes: 3 * 60 + 15,
    weatherMode: "clear",
    presets: {
      theme: "ramadan",
      clockSpeed: 1,
      cameraPreset: "normal",
      boardMessage: "Sahur Bareng RT 04!",
      tickerText: "SAHUR \xB7 Ketik !pantun atau !kopi sambil nunggu bedug sahur berbunyi!",
      guardUniform: "batik"
    }
  },
  wrap_up: {
    label: "Tutup Shift",
    nightMinutes: 4 * 60 + 42,
    weatherMode: "clear",
    presets: {
      theme: "normal",
      clockSpeed: 1,
      cameraPreset: "aerial",
      boardMessage: "Terima Kasih Warga RT 04!",
      tickerText: "SUBUH \xB7 Shift malam hampir selesai! Terima kasih semua warga & Top Sultan!",
      autoDemo: false
    },
    fireworks: true
  }
};
var QUIZ_BANK = [
  {
    id: "q-nasgor",
    question: "Gerobak malam yang bunyinya tek-tek jual apa?",
    hint: "Pakai kecap & telur",
    answerDisplay: "Nasi Goreng",
    keywords: ["nasi goreng", "nasgor"]
  },
  {
    id: "q-kentongan",
    question: "Alat ronda dari bambu yang dipukul tung-tung?",
    hint: "Digantung di pos satpam",
    answerDisplay: "Kentongan",
    keywords: ["kentongan", "kentong", "kenthongan"]
  },
  {
    id: "q-pocong",
    question: "Hantu lokal yang jalannya lompat-lompat?",
    hint: "Pakai kain putih",
    answerDisplay: "Pocong",
    keywords: ["pocong", "mumi"]
  },
  {
    id: "q-kopi",
    question: "Minuman hitam biar Pak Satpam nggak ngantuk?",
    hint: "Diseruput hangat-hangat",
    answerDisplay: "Kopi",
    keywords: ["kopi", "coffee", "espresso"]
  },
  {
    id: "q-ayam",
    question: "Hewan berkokok jam subuh yang sering dimaling?",
    hint: "Kukuruyuk!",
    answerDisplay: "Ayam",
    keywords: ["ayam", "jago"]
  },
  {
    id: "q-senter",
    question: "Kalau kompleks mati lampu, Pak Satpam pakai apa?",
    hint: "Bisa menyorot jalan gelap",
    answerDisplay: "Senter",
    keywords: ["senter", "lampu senter", "flashlight"]
  },
  {
    id: "q-ojol",
    question: "Driver jaket hijau yang suka lewat malam-malam?",
    hint: "Antar makanan & paket",
    answerDisplay: "Ojol",
    keywords: ["ojol", "ojek online", "gojek", "grab"]
  },
  {
    id: "q-ktp",
    question: "Kartu wajib yang dicek Pak Satpam di portal?",
    hint: "Ada foto & NIK",
    answerDisplay: "KTP",
    keywords: ["ktp", "identitas"]
  }
];
function pickQuizQuestion(excludeId, rng = Math.random) {
  const pool = excludeId ? QUIZ_BANK.filter((q) => q.id !== excludeId) : QUIZ_BANK;
  const src = pool.length > 0 ? pool : QUIZ_BANK;
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * src.length);
  return src[idx];
}
function matchesQuizAnswer(comment, keywords) {
  const norm = comment.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!norm) return false;
  return keywords.some((kw) => norm.includes(kw.toLowerCase()));
}
function matchesCatchKeyword(comment) {
  const norm = comment.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  if (!norm) return false;
  return /\b(tangkap|kejar|sergap|tahan|pegang)\b/.test(norm);
}
function createTapWar(kind, now = Date.now(), goal = 10, durationMs = 1e4) {
  return {
    id: `tw-${kind}-${now}`,
    kind,
    targetLabel: kind === "maling" ? "Maling Ayam" : "Pocong Nyasar",
    progress: 0,
    goal: Math.max(3, Math.floor(goal)),
    endsAt: now + Math.max(5e3, durationMs),
    resolved: false
  };
}
var PROFANITY_LIST = [
  "anjing",
  "anjir",
  "babi",
  "bangsat",
  "kontol",
  "memek",
  "ngentot",
  "jembut",
  "pepek",
  "tolol",
  "goblok",
  "bajingan",
  "asu",
  "kampret",
  "pantek",
  "jancok",
  "jancuk",
  "puki",
  "tai"
];
var PROFANITY_REGEX = new RegExp(`\\b(${PROFANITY_LIST.join("|")})\\b`, "gi");
function censorProfanity(raw) {
  return raw.replace(PROFANITY_REGEX, (match) => `${match[0]}${"*".repeat(Math.max(2, match.length - 1))}`);
}
function parsePollVote(comment) {
  const norm = comment.trim().toLowerCase();
  if (!norm) return null;
  if (/^(#?1|!1|opsi\s*1|pilih\s*1|boleh|masuk|izinkan)\b/.test(norm)) return "A";
  if (/^(#?2|!2|opsi\s*2|pilih\s*2|tolak|pulang|usir)\b/.test(norm)) return "B";
  return null;
}
function createPoll(question, optionA, optionB, now = Date.now(), durationMs = 25e3) {
  return {
    id: `poll-${now}`,
    question: question.trim().slice(0, 72) || "Warga boleh masuk?",
    optionA: optionA.trim().slice(0, 26) || "Boleh Masuk",
    optionB: optionB.trim().slice(0, 26) || "Suruh Pulang",
    votesA: 0,
    votesB: 0,
    endsAt: now + Math.max(5e3, durationMs),
    resolved: false
  };
}
function resolvePollWinner(poll) {
  if (poll.votesA > poll.votesB) return "A";
  if (poll.votesB > poll.votesA) return "B";
  return "tie";
}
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
function updateLeaderboard(current, username, nickname, coins, giftName, limit = 3, avatarUrl) {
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
    if (avatarUrl) existing.avatarUrl = avatarUrl;
  } else {
    map.set(key, {
      username: cleanUser,
      nickname: nickname || cleanUser,
      coins: cleanCoins,
      lastGift: giftName || "Gift",
      avatarUrl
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
  const rawAvatar = data.profilePictureUrl || data.avatarUrl || data.avatar;
  const avatarUrl = typeof rawAvatar === "string" && /^https?:\/\//i.test(rawAvatar) ? rawAvatar.slice(0, 320) : void 0;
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
      ktp: shouldSpawn ? pickKtpInspection(rng) : void 0,
      avatarUrl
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
      likes: Number.isFinite(likes) ? likes : 5,
      avatarUrl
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
      disturbance: tier === "medium" ? pickRandomDisturbance(rng) : void 0,
      avatarUrl
    };
  }
  if (rawEvent === "follow" || rawEvent === "social") {
    return {
      id: eventId,
      source,
      timestamp: now,
      type: "follow",
      username,
      nickname,
      avatarUrl
    };
  }
  if (rawEvent === "share" || rawEvent === "repost") {
    return {
      id: eventId,
      source,
      timestamp: now,
      type: "share",
      username,
      nickname,
      avatarUrl
    };
  }
  if (rawEvent === "member" || rawEvent === "join" || rawEvent === "enter") {
    return {
      id: eventId,
      source,
      timestamp: now,
      type: "join",
      username,
      nickname,
      avatarUrl
    };
  }
  return null;
}
function pickReply(lines, rng) {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * lines.length);
  return lines[idx];
}
function buildGuardCommentReply(rawComment, nickname, ctx = {}, rng = Math.random) {
  const name = (nickname || "warga").replace(/[@_]+/g, " ").trim().slice(0, 22) || "warga";
  const guard = (ctx.guardName || "Pak Satpam").trim().slice(0, 20) || "Pak Satpam";
  const text = (rawComment || "").toLowerCase();
  if (ctx.blackoutActive) {
    return pickReply(
      [
        `Waduh ${name}, listrik lagi padam nih! Bantu tap layar biar genset nyala!`,
        `Sabar ya ${name}, lagi gelap gulita nih. Yuk ramaikan tap biar terang lagi!`
      ],
      rng
    );
  }
  if (/(assalam|salam|waalaik)/i.test(text)) {
    return pickReply(
      [
        `Waalaikumsalam ${name}! Alhamdulillah kompleks aman, monggo masuk ya!`,
        `Waalaikumsalam ${name}, selamat malam! ${guard} siap berjaga di portal.`
      ],
      rng
    );
  }
  if (/(halo|hai|hello|permisi|punten|spada|malam|met malam|selamat)/i.test(text)) {
    return pickReply(
      [
        `Halo ${name}! Selamat malam, silakan lewat, jangan lupa salam ya!`,
        `Eh ${name}! Malam ini kompleks tenang, monggo santai bareng di pos!`
      ],
      rng
    );
  }
  if (/(kopi|ngopi|teh|gorengan|makan|lapar|nasgor|mi|indomie|snack)/i.test(text)) {
    return pickReply(
      [
        `Wah denger ${name} sebut itu jadi ngiler! Kopi di pos masih hangat nih!`,
        `Asik ${name}! Kalau ada lebih, boleh dong titip ke pos ronda!`
      ],
      rng
    );
  }
  if (/(pocong|hantu|setan|kuntilanak|serem|takut|horor|angker)/i.test(text)) {
    return pickReply(
      [
        `Tenang ${name}, ada ${guard} bawa kentongan! Pocong lewat langsung saya suruh lapor!`,
        `Jangan takut ${name}, selama lampu pos terang, hantu juga males mampir!`
      ],
      rng
    );
  }
  if (/(maling|curi|rampok|bahaya|aman|razia)/i.test(text)) {
    return ctx.securityStatus === "Kacau" ? `Siaga ${name}! Lagi ramai nih, bantu pantau depan portal ya!` : `Aman terkendali ${name}! Mata ${guard} awas terus sampai subuh!`;
  }
  if (/(ngantuk|tidur|bobok|lelah|capek|begadang)/i.test(text)) {
    return pickReply(
      [
        `Jangan tidur dulu ${name}! Temani ${guard} ngopi biar kuat sampai subuh!`,
        `Sama ${name}, mata juga mulai berat nih. Ayo kirim kopi biar melek lagi!`
      ],
      rng
    );
  }
  if (/(hujan|gerimis|dingin|basah|petir|angin)/i.test(text)) {
    return pickReply(
      [
        `Iya ${name}, malam ini adem banget! Jangan lupa pakai jaket atau payung ya!`,
        `Hati-hati di jalan ${name}, aspal licin nih kalau lagi gerimis!`
      ],
      rng
    );
  }
  if (/(keren|mantap|ganteng|cakep|hebat|semangat|lucu|bagus|top)/i.test(text)) {
    return pickReply(
      [
        `Wah makasih ${name}! Jadi makin semangat nih ${guard} jaga kompleks!`,
        `Alhamdulillah, makasih pujiannya ${name}! Doain tetap sehat sampai subuh ya!`
      ],
      rng
    );
  }
  if (/(pantun|nyanyi|joget|goyang)/i.test(text)) {
    return pickReply(
      [
        `Siap ${name}! Ketik seru seru seperti !joget atau !pantun biar langsung saya gas!`,
        `Boleh banget ${name}! Tinggal komen !joget atau !pantun di kolom chat ya!`
      ],
      rng
    );
  }
  if (/(jam berapa|kapan|dimana|siapa|kenapa|gimana|berapa|apa|\?)/i.test(text)) {
    return pickReply(
      [
        `Pertanyaan mantap ${name}! Yang jelas malam ini pos ronda Griya Asri selalu siap!`,
        `Kalau soal itu, kata ${guard} tetap jaga keamanan dulu ya ${name}, biar tenang!`
      ],
      rng
    );
  }
  return pickReply(
    [
      `Siap ${name}! Pesan diterima jelas di pos ronda, makasih sudah mampir!`,
      `Mantap ${name}! Salam hangat dari ${guard} dan Bang Hansip di portal!`,
      `Oke ${name}, masuk catatan buku tamu ya! Tetap santai dan aman malam ini!`
    ],
    rng
  );
}
var KTP_ALAMAT_LIST = [
  "Blok A No. 04, Gang Melati",
  "Blok B No. 12, Dekat Warung",
  "Blok C No. 07, Ujung Portal",
  "Blok D No. 19, Seberang Pos",
  "Blok E No. 02, Depan Pohon",
  "Blok F No. 15, Belakang Mushola"
];
var KTP_PEKERJAAN_LIST = [
  "Penunggu WiFi Gratis",
  "Kolektor Kopi Sachet",
  "Admin Grup RT 04",
  "Kurir Gorengan Malam",
  "Warga Begadang Profesional",
  "Pengamat Pocong Lokal",
  "Juragan Token Listrik",
  "Pejuang Shift Malam"
];
function hashCode(input) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
function resolveResidentRank(visitCount = 1, totalCoins = 0, isVip = false) {
  if (isVip || totalCoins >= 120) {
    return {
      id: "sultan",
      label: "Sultan Kompleks",
      colorClass: "bg-amber-400 text-slate-950"
    };
  }
  if (totalCoins >= 30 || visitCount >= 6) {
    return {
      id: "rt",
      label: "Pak RT",
      colorClass: "bg-emerald-500 text-slate-950"
    };
  }
  if (visitCount >= 2 || totalCoins >= 5) {
    return {
      id: "kos",
      label: "Anak Kos",
      colorClass: "bg-sky-500 text-white"
    };
  }
  return {
    id: "baru",
    label: "Warga Baru",
    colorClass: "bg-slate-600 text-slate-100"
  };
}
function generateFunnyKtp(username, nickname, visitCount, ktp, isVip = false, id = `ktp-${Date.now()}`, avatarUrl, totalCoins = 0) {
  const safeUser = (username || "warga").replace(/^@/, "").slice(0, 24);
  const safeNick = (nickname || safeUser).slice(0, 24);
  const h = hashCode(safeUser.toLowerCase());
  const d1 = String(320401 + h % 89).padStart(6, "0");
  const d2 = String(100180 + h % 210815).padStart(6, "0");
  const d3 = String(1 + h % 9998).padStart(4, "0");
  const nik = `${d1}${d2}${d3}`;
  const alamat = KTP_ALAMAT_LIST[h % KTP_ALAMAT_LIST.length];
  const rank = resolveResidentRank(visitCount, totalCoins, isVip);
  const pekerjaan = isVip ? "Sultan Donatur RT 04" : KTP_PEKERJAAN_LIST[(h >>> 3) % KTP_PEKERJAAN_LIST.length];
  const resolvedKtp = ktp || {
    kind: "ok",
    label: "KTP Lengkap",
    guardReply: "Aman!",
    extraWaitSec: 0,
    isWarning: false
  };
  return {
    id,
    username: safeUser,
    nickname: safeNick,
    nik,
    alamat,
    pekerjaan,
    statusLabel: resolvedKtp.label,
    isWarning: resolvedKtp.isWarning,
    visitCount: Math.max(1, Math.floor(visitCount || 1)),
    isVip,
    rank,
    avatarUrl
  };
}
function matchesBossAttackKeyword(comment) {
  return /\b(serang|tangkap|pukul|gebuk|hajar|tembak|usir|gas)\b/i.test(comment || "");
}
function createBossBattle(kind, now = Date.now(), maxHp = 100, durationMs = 45e3) {
  const isMaling = kind === "maling_jumbo";
  return {
    id: `boss-${kind}-${now}`,
    kind,
    name: isMaling ? "Maling Jumbo" : "Penunggu Pohon",
    subtitle: isMaling ? "Karung Ayam Raksasa RT 04" : "Arwah Beringin Ujung Gang",
    hp: Math.max(1, Math.round(maxHp)),
    maxHp: Math.max(1, Math.round(maxHp)),
    endsAt: now + Math.max(1e4, durationMs),
    topAttacker: "",
    topDamage: 0,
    lastHitAt: 0,
    resolved: false,
    won: false
  };
}
function applyBossDamage(boss, damage, attackerName, now = Date.now(), attackerTotalDamage) {
  if (boss.resolved) return boss;
  const dmg = Math.max(0, Math.round(damage));
  if (dmg <= 0) return boss;
  const nextHp = Math.max(0, boss.hp - dmg);
  const candidateTotal = attackerTotalDamage !== void 0 ? attackerTotalDamage : dmg;
  const isNewTop = attackerName && candidateTotal >= boss.topDamage;
  const won = nextHp === 0;
  return {
    ...boss,
    hp: nextHp,
    topAttacker: isNewTop ? attackerName.slice(0, 24) : boss.topAttacker,
    topDamage: isNewTop ? candidateTotal : boss.topDamage,
    lastHitAt: now,
    resolved: won ? true : boss.resolved,
    won: won ? true : boss.won
  };
}
var DUET_EXCHANGES = [
  {
    topic: "kopi_malam",
    make: (g) => [
      { speaker: "satpam", text: `Bang Hansip, kopi saya kok cepet banget habis ya?` },
      { speaker: "hansip", text: `Waduh ${g}, tadi saya kira itu punya saya, habis enak banget!` }
    ]
  },
  {
    topic: "suara_pohon",
    make: (g) => [
      { speaker: "hansip", text: `Pak ${g}, barusan dengar suara kresek di pohon beringin nggak?` },
      { speaker: "satpam", text: `Ah tenang Bang, paling kucing RT sebelah lagi galau!` }
    ]
  },
  {
    topic: "gorengan",
    make: () => [
      { speaker: "satpam", text: `Malam ini paling pas ditemani bakwan anget sama cabai rawit nih.` },
      { speaker: "hansip", text: `Setuju Pak! Kalau ada warga lewat bawa gorengan, wajib lapor pos!` }
    ]
  },
  {
    topic: "ngantuk",
    make: (g) => [
      { speaker: "hansip", text: `Pak ${g}, mata saya udah mulai lima watt nih.` },
      { speaker: "satpam", text: `Jangan merem Bang! Nanti warga kirim kopi, melek bareng sampai subuh!` }
    ]
  },
  {
    topic: "gaji_sultan",
    make: () => [
      { speaker: "satpam", text: `Keren banget ya warga live malam ini, ramai terus di portal!` },
      { speaker: "hansip", text: `Iya Pak, semoga rezeki para sultan dan warga lancar terus ya!` }
    ]
  },
  {
    topic: "knalpot",
    make: () => [
      { speaker: "hansip", text: `Kalau ada motor knalpot brong lewat lagi, saya semprit dua kali Pak!` },
      { speaker: "satpam", text: `Boleh Bang, tapi jangan sambil minum kopi nanti keselek!` }
    ]
  },
  {
    topic: "sarung",
    make: (g) => [
      { speaker: "satpam", text: `Angin malam makin adem ya Bang, berasa di puncak nih.` },
      { speaker: "hansip", text: `Betul Pak ${g}, untung sarung saya rangkap dua biar nggak masuk angin.` }
    ]
  }
];
function pickDuetExchange(ctx = {}, rng = Math.random, now = Date.now()) {
  const guard = (ctx.guardName || "Pak Satpam").replace(/^pak\s+/i, "").trim().slice(0, 14) || "Satpam";
  if (ctx.weatherMode === "rain") {
    const rainLines = [
      { speaker: "satpam", text: "Hujan makin deres nih Bang, awas genteng pos bocor di pojok!" },
      { speaker: "hansip", text: "Aman Pak, ember udah saya taruh! Suasana jadi makin syahdu buat ngopi." }
    ];
    return {
      id: `duet-rain-${now}-${Math.floor(rng() * 999)}`,
      topic: "hujan",
      lines: rainLines
    };
  }
  if (ctx.blackoutActive) {
    return {
      id: `duet-blackout-${now}-${Math.floor(rng() * 999)}`,
      topic: "padam",
      lines: [
        { speaker: "hansip", text: "Gelap banget Pak, senter saya malah tinggal kedip-kedip!" },
        { speaker: "satpam", text: "Sabar Bang, warga lagi bantu tap layar buat nyalain genset!" }
      ]
    };
  }
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * DUET_EXCHANGES.length);
  const picked = DUET_EXCHANGES[idx];
  return {
    id: `duet-${picked.topic}-${now}-${Math.floor(rng() * 999)}`,
    topic: picked.topic,
    lines: picked.make(guard)
  };
}
var TRIAL_OFFENSES = [
  "Lupa bawa KTP & alasan beli seblak",
  "Lewat portal lupa ucap salam",
  "Ngaku kurir COD jam dua pagi",
  "Ngetawain Pak Satpam lagi ngantuk",
  "Parkir sendal jepit di tengah gang"
];
function createTrial(defendantName, offense, now = Date.now(), durationMs = 24e3, rng = Math.random) {
  const safeName = (defendantName || "Warga Bandel").replace(/^@/, "").trim().slice(0, 22) || "Warga Bandel";
  const pickedOffense = offense && offense.trim().slice(0, 64) || TRIAL_OFFENSES[Math.floor(Math.max(0, Math.min(0.9999, rng())) * TRIAL_OFFENSES.length)];
  return {
    id: `trial-${now}`,
    defendantName: safeName,
    offense: pickedOffense,
    votes: { pushup: 0, kopi: 0, bebas: 0 },
    endsAt: now + Math.max(6e3, durationMs),
    resolved: false
  };
}
function parseTrialVote(comment) {
  const norm = comment.trim().toLowerCase();
  if (!norm) return null;
  if (/^(#?1|!pushup|push\s*-?\s*up|squat)\b/.test(norm)) return "pushup";
  if (/^(#?2|!kopi|kopi\s*pahit|minum\s*kopi)\b/.test(norm)) return "kopi";
  if (/^(#?3|!bebas|bebas|bebasin|maafin|ampun)\b/.test(norm)) return "bebas";
  return null;
}
function resolveTrialVerdict(trial) {
  const { pushup, kopi, bebas } = trial.votes;
  if (pushup >= kopi && pushup >= bebas && pushup > 0) return "pushup";
  if (kopi >= pushup && kopi >= bebas && kopi > 0) return "kopi";
  if (bebas > pushup && bebas > kopi) return "bebas";
  return "pushup";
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
function normalizeTtsCachePhrase(raw) {
  return raw.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT || 3e3);
var DEFAULT_TIKFINITY_WS_URL = process.env.TIKFINITY_WS_URL || "ws://127.0.0.1:21213/";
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
var textAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 5500,
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var replyModelCooldownUntil = 0;
var replyRateBuckets = /* @__PURE__ */ new Map();
function checkReplyRateLimit(clientKey) {
  const now = Date.now();
  const windowMs = 6e4;
  const recent = (replyRateBuckets.get(clientKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 24) {
    replyRateBuckets.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  replyRateBuckets.set(clientKey, recent);
  return true;
}
var ttsCache = /* @__PURE__ */ new Map();
var ttsNormalizedCache = /* @__PURE__ */ new Map();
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
var blackoutActive = false;
var totalPassed = 0;
var totalLikes = 0;
var totalDisturbances = 0;
var totalRaids = 0;
var shiftCoins = 0;
var lastEventAt = Date.now();
var giftCombo = null;
var presets = { ...DEFAULT_LIVE_PRESETS };
var activePoll = null;
var pollClearAt = 0;
var pollVoters = /* @__PURE__ */ new Set();
var activeTapWar = null;
var tapWarClearAt = 0;
var activeQuiz = null;
var activeQuizKeywords = [];
var activeQuizAnswer = "";
var quizClearAt = 0;
var lastQuizId = "";
var dawnReport = null;
var shiftNumber = 1;
var records = {
  bestPassed: 0,
  bestLikes: 0,
  totalSessions: 1
};
var leaderboard = DEFAULT_LEADERBOARD.map((e) => ({ ...e }));
var hallOfFame = [
  {
    username: "pak_rt_sultan",
    nickname: "Pak RT Sultan",
    totalCoins: 120,
    totalGifts: 1,
    badge: "Penjaga Kompleks"
  },
  {
    username: "mbak_siti_kos",
    nickname: "Siti Kos B",
    totalCoins: 45,
    totalGifts: 1,
    badge: "Warga Teladan"
  },
  {
    username: "mas_budi_ojol",
    nickname: "Budi Ojol",
    totalCoins: 15,
    totalGifts: 1,
    badge: "Warga Teladan"
  }
];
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
var visitCounts = {};
var activeBoss = null;
var bossClearAt = 0;
var bossAttackers = /* @__PURE__ */ new Map();
var activeTrial = null;
var trialClearAt = 0;
var trialVoters = /* @__PURE__ */ new Set();
var lastDuetAt = Date.now();
var lastVendorPassAt = Date.now();
var vendorToggle = "bakso";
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
    if (raw.visitCounts && typeof raw.visitCounts === "object") {
      const next = {};
      for (const [k, v] of Object.entries(raw.visitCounts).slice(0, 400)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) next[k.toLowerCase().slice(0, 24)] = Math.floor(n);
      }
      visitCounts = next;
    }
    if (Array.isArray(raw.leaderboard) && raw.leaderboard.length > 0) {
      leaderboard = raw.leaderboard.slice(0, 3).map((e) => ({
        username: String(e.username || "warga"),
        nickname: String(e.nickname || e.username || "Warga"),
        coins: Math.max(0, Number(e.coins || 0)),
        lastGift: String(e.lastGift || "Gift"),
        avatarUrl: typeof e.avatarUrl === "string" ? e.avatarUrl : void 0
      }));
    }
    if (Array.isArray(raw.hallOfFame) && raw.hallOfFame.length > 0) {
      hallOfFame = raw.hallOfFame.slice(0, 10).map((e) => ({
        username: String(e.username || "warga"),
        nickname: String(e.nickname || e.username || "Warga"),
        totalCoins: Math.max(0, Number(e.totalCoins || 0)),
        totalGifts: Math.max(1, Number(e.totalGifts || 1)),
        badge: String(e.badge || "Warga Teladan"),
        avatarUrl: typeof e.avatarUrl === "string" ? e.avatarUrl : void 0
      }));
    }
    if (raw.records && typeof raw.records === "object") {
      records = {
        bestPassed: Math.max(0, Number(raw.records.bestPassed || 0)),
        bestLikes: Math.max(0, Number(raw.records.bestLikes || 0)),
        totalSessions: Math.max(1, Number(raw.records.totalSessions || 1) + 1)
      };
      shiftNumber = records.totalSessions;
    }
    if (raw.presets && typeof raw.presets === "object") {
      const p = raw.presets;
      const validThemes = ["normal", "agustusan", "ramadan", "kliwon"];
      const validUniforms = ["satpam", "hansip", "batik", "santai"];
      const validCams = ["normal", "guard", "gate", "aerial"];
      presets = {
        clockSpeed: p.clockSpeed === 2 || p.clockSpeed === 4 ? p.clockSpeed : 1,
        milestoneStep: p.milestoneStep === 25 || p.milestoneStep === 100 ? p.milestoneStep : 50,
        defaultWeather: p.defaultWeather === "rain" ? "rain" : "clear",
        profanityFilter: p.profanityFilter !== false,
        directorMode: p.directorMode !== false,
        theme: validThemes.includes(p.theme) ? p.theme : "normal",
        boardMessage: typeof p.boardMessage === "string" ? p.boardMessage.trim().slice(0, 48) : "",
        autoDemo: Boolean(p.autoDemo),
        tickerText: typeof p.tickerText === "string" ? p.tickerText.trim().slice(0, 120) : "",
        guardName: typeof p.guardName === "string" && p.guardName.trim() ? p.guardName.trim().slice(0, 20) : "Pak Satpam",
        guardUniform: validUniforms.includes(p.guardUniform) ? p.guardUniform : "satpam",
        cameraPreset: validCams.includes(p.cameraPreset) ? p.cameraPreset : "normal",
        guardAutoReply: p.guardAutoReply !== false,
        autoDuet: p.autoDuet !== false,
        ttsSmartSave: p.ttsSmartSave !== false
      };
    }
    if (raw.weatherMode === "rain" || raw.weatherMode === "clear") {
      weatherMode = raw.weatherMode;
    } else {
      weatherMode = presets.defaultWeather;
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
      const cappedVisits = {};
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
        visitCounts: cappedVisits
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
      portalEnergy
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
function finalizeActivePoll(now = Date.now()) {
  if (!activePoll || activePoll.resolved) return;
  activePoll.resolved = true;
  activePoll.winner = resolvePollWinner(activePoll);
  pollClearAt = now + 6e3;
  const winnerLabel = activePoll.winner === "A" ? activePoll.optionA : activePoll.winner === "B" ? activePoll.optionB : "Seri!";
  pushFeedItem({
    id: `poll-end-${now}`,
    type: "system",
    user: "Hasil Voting",
    text: `${activePoll.question} \u2192 ${winnerLabel} (${activePoll.votesA}-${activePoll.votesB})`,
    timestamp: now
  });
  const snap = getSnapshot(now);
  broadcast({ type: "poll:updated", poll: activePoll, snapshot: snap });
}
function resolveTapWar(won, now = Date.now()) {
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
      type: "system",
      user: "Berhasil!",
      text: `${activeTapWar.targetLabel} ketangkap \u2014 warga menang! (+20% energi portal)`,
      timestamp: now
    });
  } else {
    pushFeedItem({
      id: `tw-lose-${now}`,
      type: "system",
      user: "Lolos!",
      text: `${activeTapWar.targetLabel} kabur! Warga kurang kompak tap layar.`,
      timestamp: now
    });
  }
  tapWarClearAt = now + 5e3;
  const snap = getSnapshot(now);
  broadcast({ type: "tapwar:updated", tapWar: activeTapWar, snapshot: snap });
  if (won) {
    broadcast({ type: "fireworks:burst", reason: "tapwar_win" });
  }
}
function resolveQuiz(winnerName, now = Date.now()) {
  if (!activeQuiz || activeQuiz.resolved) return;
  activeQuiz.resolved = true;
  activeQuiz.answerDisplay = activeQuizAnswer;
  activeQuiz.winnerName = winnerName;
  quizClearAt = now + 6e3;
  if (winnerName) {
    pushFeedItem({
      id: `quiz-win-${now}`,
      type: "system",
      user: "Kuis Ronda",
      text: `${winnerName} benar! Jawaban: ${activeQuizAnswer} (+25 koin Sultan)`,
      timestamp: now
    });
  } else {
    pushFeedItem({
      id: `quiz-end-${now}`,
      type: "system",
      user: "Kuis Ronda",
      text: `Waktu habis! Jawabannya adalah: ${activeQuizAnswer}`,
      timestamp: now
    });
  }
  const snap = getSnapshot(now);
  broadcast({ type: "quiz:updated", quiz: activeQuiz, snapshot: snap });
  if (winnerName) {
    broadcast({ type: "fireworks:burst", reason: "quiz_win" });
  }
}
function generateDawnReport(now = Date.now()) {
  const newPassedRecord = totalPassed > 0 && totalPassed >= records.bestPassed;
  const newLikesRecord = totalLikes > 0 && totalLikes >= records.bestLikes;
  const report = {
    id: `dawn-${now}`,
    shiftNumber,
    totalPassed,
    totalLikes,
    totalDisturbances,
    totalRaids,
    topSultan: leaderboard[0] ? { ...leaderboard[0] } : null,
    newPassedRecord,
    newLikesRecord,
    generatedAt: now
  };
  dawnReport = report;
  pushFeedItem({
    id: `dawn-feed-${now}`,
    type: "system",
    user: "Subuh 05:00",
    text: `Shift #${shiftNumber} selesai: ${totalPassed} warga, ${totalLikes} like!`,
    timestamp: now
  });
  shiftNumber += 1;
  records.totalSessions = shiftNumber;
  schedulePersist();
  broadcast({ type: "dawn:report", report, snapshot: getSnapshot(now) });
  return report;
}
function resolveBossBattle(won, now) {
  if (!activeBoss || activeBoss.resolved) return;
  activeBoss = { ...activeBoss, resolved: true, won };
  bossClearAt = now + 5e3;
  if (won) {
    portalEnergy = Math.min(100, Math.round((portalEnergy + 25) * 10) / 10);
    if (activeBoss.topAttacker) {
      const topName = activeBoss.topAttacker;
      const topKey = topName.toLowerCase().replace(/\s+/g, "_").slice(0, 24);
      leaderboard = updateLeaderboard(leaderboard, topKey, topName, 100, "Juara Boss", 3);
      hallOfFame = updateHallOfFame(hallOfFame, topKey, topName, 100, 10);
    }
    pushFeedItem({
      id: `boss-win-${now}`,
      type: "system",
      user: "Boss Kalah!",
      text: `${activeBoss.name} dikalahkan! +25% Energi Portal${activeBoss.topAttacker ? ` \xB7 Bonus +100 koin untuk ${activeBoss.topAttacker}` : ""}!`,
      timestamp: now
    });
    broadcast({ type: "fireworks:burst", reason: `boss_win:${activeBoss.kind}` });
  } else {
    pushFeedItem({
      id: `boss-lose-${now}`,
      type: "system",
      user: "Boss Kabur!",
      text: `${activeBoss.name} lolos sebelum waktu habis!`,
      timestamp: now
    });
  }
  schedulePersist();
  broadcast({ type: "boss:updated", boss: activeBoss, snapshot: getSnapshot(now) });
}
function hitActiveBoss(damage, attackerName, now) {
  if (!activeBoss || activeBoss.resolved || damage <= 0) return { updated: false, won: false };
  const key = (attackerName || "warga").slice(0, 24);
  const prevTotal = bossAttackers.get(key) || 0;
  const nextTotal = prevTotal + Math.round(damage);
  bossAttackers.set(key, nextTotal);
  const nextBoss = applyBossDamage(activeBoss, damage, key, now, nextTotal);
  activeBoss = nextBoss;
  return { updated: true, won: Boolean(nextBoss.won) };
}
function finalizeActiveTrial(now = Date.now()) {
  if (!activeTrial || activeTrial.resolved) return;
  const verdict = resolveTrialVerdict(activeTrial);
  activeTrial = {
    ...activeTrial,
    resolved: true,
    verdict
  };
  trialClearAt = now + 5500;
  const verdictLabel = verdict === "pushup" ? "Hukuman Push-Up!" : verdict === "kopi" ? "Traktir Kopi Pahit!" : "Bebas Bersyarat!";
  pushFeedItem({
    id: `trial-end-${now}`,
    type: "system",
    user: "Ketok Palu!",
    text: `Sidang ${activeTrial.defendantName}: ${verdictLabel}`,
    timestamp: now
  });
  const snap = getSnapshot(now);
  broadcast({ type: "trial:updated", trial: activeTrial, snapshot: snap });
  if (verdict === "bebas") {
    broadcast({ type: "fireworks:burst", reason: "trial_bebas" });
  }
}
function processGameEvent(event) {
  if (!addEventIdIfNew(seenEventIds, event.id, 300)) {
    return;
  }
  const now = event.timestamp || Date.now();
  lastEventAt = now;
  const userKey = (event.username || event.nickname || "warga").toLowerCase().slice(0, 24);
  const isVip = leaderboard.slice(0, 3).some((e) => e.username.toLowerCase() === userKey);
  event.isVip = isVip;
  const userTotalCoins = hallOfFame.find((e) => e.username.toLowerCase() === userKey)?.totalCoins || 0;
  let milestoneHit = null;
  let blackoutChanged = null;
  let pollUpdated = false;
  let trialUpdated = false;
  let tapWarUpdated = false;
  let tapWarWonNow = false;
  let bossUpdated = false;
  let bossWonNow = false;
  let quizResolvedBy = null;
  let spawnPatrolBy = null;
  let fireworksBy = null;
  let triggeredCommand = null;
  let comboMilestone = null;
  if (event.type === "comment") {
    const rawComment = event.comment || "Assalamualaikum pak!";
    const comment = presets.profanityFilter ? censorProfanity(rawComment) : rawComment;
    event.comment = comment;
    visitCounts[userKey] = (visitCounts[userKey] || 0) + 1;
    event.visitCount = visitCounts[userKey];
    event.rank = resolveResidentRank(event.visitCount, userTotalCoins, isVip);
    const cmd = parseChatCommand(rawComment);
    if (cmd) {
      const pantun = cmd === "pantun" ? pickPantun() : void 0;
      triggeredCommand = { command: cmd, pantun };
      if (cmd === "kopi") {
        guardSleepEndsAt = 0;
        guardCoffeeEndsAt = Math.max(guardCoffeeEndsAt, now + 5500);
      }
      pushFeedItem({
        id: `cmd-${now}`,
        type: "system",
        user: event.nickname,
        text: pantun ? `Perintah !pantun: "${pantun.slice(0, 56)}\u2026"` : `Perintah !${cmd} dijalankan!`,
        timestamp: now
      });
    }
    if (activePoll && !activePoll.resolved) {
      const vote = parsePollVote(rawComment);
      const voterKey = event.username.toLowerCase();
      if (vote && !pollVoters.has(voterKey)) {
        pollVoters.add(voterKey);
        if (vote === "A") activePoll.votesA += 1;
        else activePoll.votesB += 1;
        pollUpdated = true;
      }
    }
    if (activeTrial && !activeTrial.resolved) {
      const verdict = parseTrialVote(rawComment);
      const voterKey = event.username.toLowerCase();
      if (verdict && !trialVoters.has(voterKey)) {
        trialVoters.add(voterKey);
        activeTrial.votes[verdict] += 1;
        trialUpdated = true;
      }
    }
    if (activeQuiz && !activeQuiz.resolved && matchesQuizAnswer(rawComment, activeQuizKeywords)) {
      leaderboard = updateLeaderboard(
        leaderboard,
        event.username,
        event.nickname,
        25,
        "Juara Kuis",
        3,
        event.avatarUrl
      );
      hallOfFame = updateHallOfFame(hallOfFame, event.username, event.nickname, 25, 10, event.avatarUrl);
      quizResolvedBy = { name: event.nickname };
    }
    if (activeTapWar && !activeTapWar.resolved && matchesCatchKeyword(rawComment)) {
      activeTapWar.progress = Math.min(activeTapWar.goal, activeTapWar.progress + 1);
      tapWarUpdated = true;
      if (activeTapWar.progress >= activeTapWar.goal) {
        tapWarWonNow = true;
      }
    }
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
    const ktpTag = event.ktp ? ` [${event.ktp.label}]` : "";
    pushFeedItem({
      id: event.id,
      type: "comment",
      user: isVip ? `VIP ${event.nickname}` : event.nickname,
      text: `${comment}${ktpTag}`,
      timestamp: now
    });
    if (event.shouldSpawnResident) {
      totalPassed += 1;
      if (totalPassed > records.bestPassed) records.bestPassed = totalPassed;
    }
  } else if (event.type === "follow" || event.type === "share" || event.type === "join") {
    if (event.type === "join") {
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
    if (event.type === "follow") {
      portalEnergy = Math.min(100, Math.round((portalEnergy + 2) * 10) / 10);
    } else if (event.type === "share") {
      portalEnergy = Math.min(100, Math.round((portalEnergy + 4) * 10) / 10);
    }
    pushFeedItem({
      id: event.id,
      type: "system",
      user: isVip ? `VIP ${event.nickname}` : event.nickname,
      text: event.type === "follow" ? "Baru saja follow! Resmi jadi warga tetap." : event.type === "share" ? "Membagikan live pos ronda ke tetangga!" : `Masuk ke pos ronda (kunjungan ke-${event.visitCount || 1}).`,
      timestamp: now
    });
  } else if (event.type === "like") {
    const likes = event.likes || 5;
    const prevLikes = totalLikes;
    totalLikes += likes;
    if (totalLikes > records.bestLikes) records.bestLikes = totalLikes;
    portalEnergy = applyLikeEnergy(portalEnergy, likes);
    if (activeTapWar && !activeTapWar.resolved) {
      const step = Math.min(3, Math.max(1, Math.floor(likes / 3)));
      activeTapWar.progress = Math.min(activeTapWar.goal, activeTapWar.progress + step);
      tapWarUpdated = true;
      if (activeTapWar.progress >= activeTapWar.goal) {
        tapWarWonNow = true;
      }
    }
    if (activeBoss && !activeBoss.resolved) {
      const dmg = Math.min(8, Math.max(2, Math.floor(likes / 2)));
      const hit = hitActiveBoss(dmg, event.nickname, now);
      if (hit.updated) bossUpdated = true;
      if (hit.won) bossWonNow = true;
    }
    if (blackoutActive && portalEnergy >= 25) {
      blackoutActive = false;
      blackoutChanged = false;
      pushFeedItem({
        id: `power-on-${now}`,
        type: "system",
        user: "Genset ON",
        text: `Tap layar ${event.nickname} menghidupkan kembali lampu kompleks!`,
        timestamp: now
      });
    }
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
    const ms = resolveLikeMilestone(prevLikes, totalLikes, presets.milestoneStep);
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
    giftCombo = nextGiftCombo(giftCombo, event.nickname, giftName, now, 1e4);
    if (giftCombo.count >= 3) {
      comboMilestone = { count: giftCombo.count, triggerUser: event.nickname };
      fireworksBy = event.nickname;
    }
    if (activeBoss && !activeBoss.resolved) {
      const dmg = Math.min(45, Math.max(4, Math.round(coins * 0.4)));
      const hit = hitActiveBoss(dmg, event.nickname, now);
      if (hit.updated) bossUpdated = true;
      if (hit.won) bossWonNow = true;
    }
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
      totalDisturbances += 1;
      const label = kind === "cats" ? "Dua kucing berantem melintas!" : kind === "nasgor" ? "Gerobak nasi goreng tek-tek lewat!" : kind === "maling" ? "Maling ayam kabur lewat pos!" : kind === "brong" ? "Motor knalpot brong ngebut!" : "Pocong nyasar lompat-lompat!";
      pushFeedItem({
        id: event.id,
        type: "gift",
        user: event.nickname,
        text: `${giftName} (${coins} koin) \u2014 ${label}`,
        timestamp: now,
        tier: "medium"
      });
      if (kind === "maling" || kind === "pocong") {
        activeTapWar = createTapWar(kind, now, 10, 1e4);
        tapWarClearAt = 0;
        tapWarUpdated = true;
      }
    } else {
      raidEndsAt = Math.max(raidEndsAt, now + 1e4);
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
  if (pollUpdated && activePoll) {
    broadcast({ type: "poll:updated", poll: activePoll, snapshot: snap });
  }
  if (trialUpdated && activeTrial) {
    broadcast({ type: "trial:updated", trial: activeTrial, snapshot: snap });
  }
  if (tapWarWonNow && activeTapWar) {
    resolveTapWar(true, now);
  } else if (tapWarUpdated && activeTapWar) {
    broadcast({ type: "tapwar:updated", tapWar: activeTapWar, snapshot: snap });
  }
  if (bossWonNow && activeBoss) {
    resolveBossBattle(true, now);
  } else if (bossUpdated && activeBoss) {
    broadcast({ type: "boss:updated", boss: activeBoss, snapshot: snap });
  }
  if (quizResolvedBy && activeQuiz) {
    resolveQuiz(quizResolvedBy.name, now);
  }
  if (spawnPatrolBy) {
    broadcast({ type: "patrol:spawn", triggerUser: spawnPatrolBy, snapshot: getSnapshot(now) });
  }
  if (fireworksBy) {
    broadcast({ type: "fireworks:burst", reason: `gift_large:${fireworksBy}` });
  }
  if (blackoutChanged !== null) {
    broadcast({ type: "blackout:changed", active: blackoutChanged, snapshot: snap });
  }
  if (triggeredCommand) {
    broadcast({
      type: "command:triggered",
      command: triggeredCommand.command,
      username: event.username,
      nickname: event.nickname,
      pantun: triggeredCommand.pantun,
      snapshot: snap
    });
  }
  if (comboMilestone) {
    broadcast({
      type: "combo:milestone",
      count: comboMilestone.count,
      triggerUser: comboMilestone.triggerUser,
      snapshot: snap
    });
  }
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
  const prevMinutes = nightMinutes;
  nightMinutes = advanceNightClock(nightMinutes, dt * 0.25 * presets.clockSpeed);
  portalEnergy = drainEnergy(portalEnergy, dt, now < guardSleepEndsAt);
  if (prevMinutes > 200 && prevMinutes < 400 && nightMinutes >= 23 * 60) {
    generateDawnReport(now);
  }
  if (activePoll && !activePoll.resolved && now >= activePoll.endsAt) {
    finalizeActivePoll(now);
  } else if (activePoll && activePoll.resolved && pollClearAt > 0 && now >= pollClearAt) {
    activePoll = null;
    pollClearAt = 0;
    pollVoters.clear();
    broadcast({ type: "poll:updated", poll: null, snapshot: getSnapshot(now) });
  }
  if (activeTapWar && !activeTapWar.resolved && now >= activeTapWar.endsAt) {
    resolveTapWar(false, now);
  } else if (activeTapWar && activeTapWar.resolved && tapWarClearAt > 0 && now >= tapWarClearAt) {
    activeTapWar = null;
    tapWarClearAt = 0;
    broadcast({ type: "tapwar:updated", tapWar: null, snapshot: getSnapshot(now) });
  }
  if (activeQuiz && !activeQuiz.resolved && now >= activeQuiz.endsAt) {
    resolveQuiz(void 0, now);
  } else if (activeQuiz && activeQuiz.resolved && quizClearAt > 0 && now >= quizClearAt) {
    activeQuiz = null;
    quizClearAt = 0;
    activeQuizKeywords = [];
    activeQuizAnswer = "";
    broadcast({ type: "quiz:updated", quiz: null, snapshot: getSnapshot(now) });
  }
  if (activeBoss && !activeBoss.resolved && now >= activeBoss.endsAt) {
    resolveBossBattle(false, now);
  } else if (activeBoss && activeBoss.resolved && bossClearAt > 0 && now >= bossClearAt) {
    activeBoss = null;
    bossClearAt = 0;
    bossAttackers.clear();
    broadcast({ type: "boss:updated", boss: null, snapshot: getSnapshot(now) });
  }
  if (activeTrial && !activeTrial.resolved && now >= activeTrial.endsAt) {
    finalizeActiveTrial(now);
  } else if (activeTrial && activeTrial.resolved && trialClearAt > 0 && now >= trialClearAt) {
    activeTrial = null;
    trialClearAt = 0;
    trialVoters.clear();
    broadcast({ type: "trial:updated", trial: null, snapshot: getSnapshot(now) });
  }
  if (wss.clients.size > 0 && !activeBoss && !activeTrial && now >= raidEndsAt && now - lastVendorPassAt >= 58e3) {
    lastVendorPassAt = now;
    const kind = vendorToggle;
    vendorToggle = vendorToggle === "bakso" ? "nasgor" : "bakso";
    pushFeedItem({
      id: `vendor-auto-${now}`,
      type: "system",
      user: kind === "bakso" ? "Abang Bakso" : "Bang Nasgor",
      text: kind === "bakso" ? "Ting-ting! Gerobak Bakso Malang lewat depan pos!" : "Tek-tek! Gerobak Nasi Goreng lewat depan portal!",
      timestamp: now
    });
    broadcast({ type: "vendor:pass", kind, snapshot: getSnapshot(now) });
  }
  if (presets.autoDuet && wss.clients.size > 0 && !activeBoss && !activeTrial && now >= raidEndsAt && now - lastDuetAt >= 38e3 && now - lastEventAt >= 1e4) {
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
          portalEnergy
        }),
        nightMinutes,
        blackoutActive
      },
      Math.random,
      now
    );
    broadcast({ type: "duet:play", exchange, snapshot: getSnapshot(now) });
  }
  if (giftCombo && now >= giftCombo.endsAt) {
    giftCombo = null;
  }
  if (presets.autoDemo && wss.clients.size > 0 && now - lastEventAt >= 11e3) {
    const demoUser = SAMPLE_USERS[Math.floor(Math.random() * SAMPLE_USERS.length)];
    const demoComment = SAMPLE_COMMENTS[Math.floor(Math.random() * SAMPLE_COMMENTS.length)];
    processGameEvent({
      id: `autodemo-${now}`,
      source: "simulator",
      timestamp: now,
      type: "comment",
      username: demoUser.username,
      nickname: demoUser.nickname,
      comment: demoComment,
      shouldSpawnResident: true,
      ktp: pickKtpInspection()
    });
  }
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
  if (action === "blackout") {
    const next = typeof payload.blackout === "boolean" ? payload.blackout : !blackoutActive;
    blackoutActive = next;
    if (next) {
      portalEnergy = Math.min(portalEnergy, 5);
      pushFeedItem({
        id: `blackout-on-${now}`,
        type: "system",
        user: "PLN Padam",
        text: "Listrik kompleks mati! Tap layar ramai-ramai untuk menyalakan genset!",
        timestamp: now
      });
    } else {
      portalEnergy = Math.max(portalEnergy, 60);
      pushFeedItem({
        id: `blackout-off-${now}`,
        type: "system",
        user: "Genset ON",
        text: "Listrik kembali menyala terang!",
        timestamp: now
      });
    }
    const snap = getSnapshot(now);
    broadcast({ type: "blackout:changed", active: blackoutActive, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "poll_start") {
    pollVoters.clear();
    pollClearAt = 0;
    activePoll = createPoll(
      payload.pollQuestion || "Warga ini boleh masuk?",
      payload.pollOptionA || "Boleh Masuk",
      payload.pollOptionB || "Suruh Pulang",
      now,
      25e3
    );
    pushFeedItem({
      id: `poll-start-${now}`,
      type: "system",
      user: "Voting Live",
      text: `${activePoll.question} (Ketik 1: ${activePoll.optionA} / 2: ${activePoll.optionB})`,
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "poll:updated", poll: activePoll, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "poll_vote") {
    if (activePoll && !activePoll.resolved) {
      if (payload.vote === "B") activePoll.votesB += 1;
      else activePoll.votesA += 1;
      const snap = getSnapshot(now);
      broadcast({ type: "poll:updated", poll: activePoll, snapshot: snap });
      res.json({ ok: true, snapshot: snap });
      return;
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "poll_end") {
    if (activePoll && !activePoll.resolved) {
      finalizeActivePoll(now);
    } else {
      activePoll = null;
      pollClearAt = 0;
      broadcast({ type: "poll:updated", poll: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "tapwar_tap") {
    if (activeTapWar && !activeTapWar.resolved) {
      activeTapWar.progress = Math.min(activeTapWar.goal, activeTapWar.progress + 2);
      if (activeTapWar.progress >= activeTapWar.goal) {
        resolveTapWar(true, now);
      } else {
        broadcast({ type: "tapwar:updated", tapWar: activeTapWar, snapshot: getSnapshot(now) });
      }
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "quiz_start") {
    const q = pickQuizQuestion(lastQuizId);
    lastQuizId = q.id;
    activeQuizKeywords = q.keywords;
    activeQuizAnswer = q.answerDisplay;
    quizClearAt = 0;
    activeQuiz = {
      id: `quiz-${now}`,
      question: q.question,
      hint: q.hint,
      endsAt: now + 25e3,
      resolved: false
    };
    pushFeedItem({
      id: `quiz-start-${now}`,
      type: "system",
      user: "Kuis Ronda",
      text: `Tebak cepat: ${q.question}`,
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "quiz:updated", quiz: activeQuiz, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "quiz_end") {
    if (activeQuiz && !activeQuiz.resolved) {
      resolveQuiz(void 0, now);
    } else {
      activeQuiz = null;
      quizClearAt = 0;
      activeQuizKeywords = [];
      activeQuizAnswer = "";
      broadcast({ type: "quiz:updated", quiz: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "patrol") {
    pushFeedItem({
      id: `patrol-${now}`,
      type: "system",
      user: "Patroli 3D",
      text: "Mobil patroli RT melintas mengecek keamanan kompleks!",
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "patrol:spawn", triggerUser: "Pak RT", snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "fireworks") {
    pushFeedItem({
      id: `fw-${now}`,
      type: "system",
      user: "Kembang Api",
      text: "Pesta kembang api meledak di langit kompleks!",
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "fireworks:burst", reason: "manual" });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "chat_command" && payload.command) {
    const cmd = payload.command;
    const sampleUser = SAMPLE_USERS[simCounter % SAMPLE_USERS.length];
    const uname = (payload.username || sampleUser.username).replace(/^@/, "").trim().slice(0, 24) || sampleUser.username;
    const nick = payload.username ? uname : sampleUser.nickname;
    const pantun = cmd === "pantun" ? pickPantun() : void 0;
    lastEventAt = now;
    if (cmd === "kopi") {
      guardSleepEndsAt = 0;
      guardCoffeeEndsAt = Math.max(guardCoffeeEndsAt, now + 5500);
    }
    pushFeedItem({
      id: `cmd-sim-${now}`,
      type: "system",
      user: nick,
      text: pantun ? `!pantun: "${pantun.slice(0, 56)}\u2026"` : `Perintah !${cmd} dipicu!`,
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({
      type: "command:triggered",
      command: cmd,
      username: uname,
      nickname: nick,
      pantun,
      snapshot: snap
    });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "scenario" && payload.scenario && SCENARIO_CONFIGS[payload.scenario]) {
    const sc = SCENARIO_CONFIGS[payload.scenario];
    nightMinutes = sc.nightMinutes;
    weatherMode = sc.weatherMode;
    presets = {
      ...presets,
      ...sc.presets
    };
    pushFeedItem({
      id: `sc-${now}`,
      type: "system",
      user: "Skenario",
      text: `Preset "${sc.label}" diaktifkan!`,
      timestamp: now
    });
    schedulePersist();
    const snap = getSnapshot(now);
    broadcast({ type: "state:sync", payload: snap });
    if (sc.fireworks) {
      broadcast({ type: "fireworks:burst", reason: `scenario:${payload.scenario}` });
    }
    if (sc.patrol) {
      broadcast({ type: "patrol:spawn", triggerUser: sc.label, snapshot: snap });
    }
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "presets" && payload.presets) {
    const p = payload.presets;
    const validThemes = ["normal", "agustusan", "ramadan", "kliwon"];
    const validUniforms = ["satpam", "hansip", "batik", "santai"];
    const validCams = ["normal", "guard", "gate", "aerial"];
    presets = {
      clockSpeed: p.clockSpeed === 1 || p.clockSpeed === 2 || p.clockSpeed === 4 ? p.clockSpeed : presets.clockSpeed,
      milestoneStep: p.milestoneStep === 25 || p.milestoneStep === 50 || p.milestoneStep === 100 ? p.milestoneStep : presets.milestoneStep,
      defaultWeather: p.defaultWeather === "rain" || p.defaultWeather === "clear" ? p.defaultWeather : presets.defaultWeather,
      profanityFilter: typeof p.profanityFilter === "boolean" ? p.profanityFilter : presets.profanityFilter,
      directorMode: typeof p.directorMode === "boolean" ? p.directorMode : presets.directorMode,
      theme: validThemes.includes(p.theme) ? p.theme : presets.theme,
      boardMessage: typeof p.boardMessage === "string" ? p.boardMessage.trim().slice(0, 48) : presets.boardMessage,
      autoDemo: typeof p.autoDemo === "boolean" ? p.autoDemo : presets.autoDemo,
      tickerText: typeof p.tickerText === "string" ? p.tickerText.trim().slice(0, 120) : presets.tickerText,
      guardName: typeof p.guardName === "string" && p.guardName.trim() ? p.guardName.trim().slice(0, 20) : presets.guardName,
      guardUniform: validUniforms.includes(p.guardUniform) ? p.guardUniform : presets.guardUniform,
      cameraPreset: validCams.includes(p.cameraPreset) ? p.cameraPreset : presets.cameraPreset,
      guardAutoReply: typeof p.guardAutoReply === "boolean" ? p.guardAutoReply : presets.guardAutoReply,
      autoDuet: typeof p.autoDuet === "boolean" ? p.autoDuet : presets.autoDuet,
      ttsSmartSave: typeof p.ttsSmartSave === "boolean" ? p.ttsSmartSave : presets.ttsSmartSave
    };
    schedulePersist();
    const snap = getSnapshot(now);
    broadcast({ type: "state:sync", payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "boss_start") {
    const kind = payload.bossKind === "penunggu_pohon" ? "penunggu_pohon" : "maling_jumbo";
    bossAttackers.clear();
    bossClearAt = 0;
    activeBoss = createBossBattle(kind, now, 100, 45e3);
    pushFeedItem({
      id: `boss-start-${now}`,
      type: "system",
      user: "BOSS MUNCUL!",
      text: `${activeBoss.name} hadir di depan portal! Serang bareng!`,
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "boss:updated", boss: activeBoss, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "boss_hit") {
    if (!activeBoss || activeBoss.resolved) {
      res.json({ ok: true, snapshot: getSnapshot(now) });
      return;
    }
    const attacker = (payload.username || "Warga Kompak").replace(/^@/, "").trim().slice(0, 24) || "Warga Kompak";
    const dmg = Math.max(1, Math.min(100, Math.round(payload.bossDamage ?? 25)));
    const hit = hitActiveBoss(dmg, attacker, now);
    if (hit.won) {
      resolveBossBattle(true, now);
    } else if (hit.updated) {
      broadcast({ type: "boss:updated", boss: activeBoss, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "boss_end") {
    if (activeBoss && !activeBoss.resolved) {
      resolveBossBattle(false, now);
    } else {
      activeBoss = null;
      bossClearAt = 0;
      bossAttackers.clear();
      broadcast({ type: "boss:updated", boss: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "trial_start") {
    const sampleUser = SAMPLE_USERS[simCounter % SAMPLE_USERS.length];
    const defendant = (payload.username || sampleUser.nickname).replace(/^@/, "").trim().slice(0, 22) || sampleUser.nickname;
    trialVoters.clear();
    trialClearAt = 0;
    activeTrial = createTrial(defendant, void 0, now, 24e3);
    pushFeedItem({
      id: `trial-start-${now}`,
      type: "system",
      user: "Sidang Warga",
      text: `${activeTrial.defendantName} disidang: ${activeTrial.offense}`,
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "trial:updated", trial: activeTrial, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "trial_vote") {
    if (activeTrial && !activeTrial.resolved) {
      const verdict = payload.trialVerdict === "kopi" || payload.trialVerdict === "bebas" ? payload.trialVerdict : "pushup";
      activeTrial.votes[verdict] += 1;
      const snap = getSnapshot(now);
      broadcast({ type: "trial:updated", trial: activeTrial, snapshot: snap });
      res.json({ ok: true, snapshot: snap });
      return;
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "trial_end") {
    if (activeTrial && !activeTrial.resolved) {
      finalizeActiveTrial(now);
    } else {
      activeTrial = null;
      trialClearAt = 0;
      trialVoters.clear();
      broadcast({ type: "trial:updated", trial: null, snapshot: getSnapshot(now) });
    }
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "vendor_pass") {
    const kind = payload.vendorKind === "nasgor" ? "nasgor" : "bakso";
    lastVendorPassAt = now;
    pushFeedItem({
      id: `vendor-sim-${now}`,
      type: "system",
      user: kind === "bakso" ? "Abang Bakso" : "Bang Nasgor",
      text: kind === "bakso" ? "Ting-ting! Gerobak Bakso Malang melintas!" : "Tek-tek! Gerobak Nasi Goreng melintas!",
      timestamp: now
    });
    const snap = getSnapshot(now);
    broadcast({ type: "vendor:pass", kind, snapshot: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "duet_now") {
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
          portalEnergy
        }),
        nightMinutes,
        blackoutActive
      },
      Math.random,
      now
    );
    const snap = getSnapshot(now);
    broadcast({ type: "duet:play", exchange, snapshot: snap });
    res.json({ ok: true, exchange, snapshot: snap });
    return;
  }
  if (action === "dawn_report") {
    generateDawnReport(now);
    res.json({ ok: true, snapshot: getSnapshot(now) });
    return;
  }
  if (action === "dismiss_dawn_report") {
    dawnReport = null;
    const snap = getSnapshot(now);
    broadcast({ type: "state:sync", payload: snap });
    res.json({ ok: true, snapshot: snap });
    return;
  }
  if (action === "reset") {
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
    activeQuizAnswer = "";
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
  } else if (action === "follow" || action === "share" || action === "join") {
    event = {
      id,
      source: "simulator",
      timestamp: now,
      type: action,
      username,
      nickname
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
app.post("/api/duet", async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || "local";
  const now = Date.now();
  const securityStatus = resolveSecurityStatus({
    now,
    raidEndsAt,
    disturbanceEndsAt,
    guardSleepEndsAt,
    portalEnergy
  });
  const fallback = pickDuetExchange(
    {
      guardName: presets.guardName || "Pak Satpam",
      weatherMode,
      securityStatus,
      nightMinutes,
      blackoutActive
    },
    Math.random,
    now
  );
  if (!checkReplyRateLimit(clientIp) || !process.env.GEMINI_API_KEY || now < replyModelCooldownUntil) {
    res.json({ ok: true, exchange: fallback, source: "rule" });
    return;
  }
  const guard = presets.guardName || "Pak Satpam";
  let timer;
  try {
    const requestPromise = textAi.interactions.create(
      {
        model: "gemini-helium",
        system_instruction: `Tulis dialog komedi singkat 2 baris antara ${guard} (senior, kalem) dan Bang Hansip (ceria, jenaka) saat ronda malam di pos kompleks Griya Asri RT 04. Balas HANYA format JSON: {"satpam":"...","hansip":"..."}. Masing-masing maksimal 13 kata, bahasa Indonesia santai, tanpa emoji, tanpa hashtag.`,
        input: `Cuaca: ${weatherMode === "rain" ? "gerimis malam" : "cerah"}, status: ${securityStatus}. Buat celetukan baru.`,
        store: false
      },
      { maxRetries: 0, timeout: 2200 }
    );
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error("Duet timeout");
        err.status = 429;
        reject(err);
      }, 2400);
    });
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    clearTimeout(timer);
    const rawText = typeof interaction.output_text === "string" ? interaction.output_text : "";
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      res.json({ ok: true, exchange: fallback, source: "rule" });
      return;
    }
    const parsed = JSON.parse(jsonMatch[0]);
    const sLine = sanitizeForSpeech(String(parsed.satpam || ""), 120);
    const hLine = sanitizeForSpeech(String(parsed.hansip || ""), 120);
    if (!sLine || !hLine) {
      res.json({ ok: true, exchange: fallback, source: "rule" });
      return;
    }
    const exchange = {
      id: `duet-ai-${now}`,
      topic: "ai_banter",
      lines: [
        { speaker: "satpam", text: sLine },
        { speaker: "hansip", text: hLine }
      ]
    };
    res.json({ ok: true, exchange, source: "ai" });
  } catch (err) {
    if (timer) clearTimeout(timer);
    const status = typeof err === "object" && err !== null && "status" in err ? Number(err.status) : 500;
    const msg = err instanceof Error ? err.message : "";
    if (status === 429 || status === 403 || status === 503 || /timeout|timed out|abort/i.test(msg)) {
      replyModelCooldownUntil = Date.now() + 3 * 6e4;
    }
    res.json({ ok: true, exchange: fallback, source: "rule" });
  }
});
app.post("/api/guard-reply", async (req, res) => {
  const clientIp = req.ip || req.socket.remoteAddress || "local";
  const rawComment = typeof req.body?.comment === "string" ? req.body.comment : "";
  const rawNickname = typeof req.body?.nickname === "string" ? req.body.nickname : "warga";
  const isVip = Boolean(req.body?.isVip);
  const safeComment = sanitizeForSpeech(
    presets.profanityFilter ? censorProfanity(rawComment) : rawComment,
    140
  );
  const safeNick = sanitizeForSpeech(rawNickname, 24) || "warga";
  if (!safeComment) {
    res.status(400).json({ ok: false, error: "Komentar kosong." });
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
    portalEnergy
  });
  const ctx = {
    guardName: presets.guardName || "Pak Satpam",
    weatherMode,
    securityStatus,
    blackoutActive,
    isSleeping,
    isCoffee
  };
  const baseFallback = buildGuardCommentReply(safeComment, safeNick, ctx);
  const fallbackReply = isVip ? `Siap Sultan ${safeNick}! ${baseFallback}` : baseFallback;
  if (!checkReplyRateLimit(clientIp) || !process.env.GEMINI_API_KEY || now < replyModelCooldownUntil) {
    res.json({ ok: true, reply: fallbackReply, source: "rule" });
    return;
  }
  const hh = String(Math.floor(nightMinutes / 60) % 24).padStart(2, "0");
  const mm = String(Math.floor(nightMinutes % 60)).padStart(2, "0");
  const moodDesc = blackoutActive ? "listrik kompleks sedang padam" : isSleeping ? "sedang sedikit mengantuk" : isCoffee ? "sedang minum kopi hangat" : `status keamanan ${securityStatus}`;
  const weatherDesc = weatherMode === "rain" ? "gerimis malam" : "cerah berbulan sabit";
  let timer;
  try {
    const requestPromise = textAi.interactions.create(
      {
        model: "gemini-helium",
        system_instruction: `Kamu adalah ${ctx.guardName}, satpam pos ronda kompleks Griya Asri RT 04 di siaran langsung TikTok malam. Jawab komentar penonton dalam bahasa Indonesia santai, ramah, hangat, dan agak jenaka.${isVip ? " Penonton ini adalah Sultan VIP RT 04, sapa dengan hormat dan antusias ekstra!" : ""} WAJIB maksimal 1 kalimat singkat (maksimal 18 kata), sebut nama penonton, tanpa emoji, tanpa hashtag, tanpa tanda kutip. Jangan pernah menyebut dirimu AI.`,
        input: `Jam ${hh}:${mm}, cuaca ${weatherDesc}, kondisi: ${moodDesc}. Komentar dari ${safeNick}: "${safeComment}". Balas langsung sebagai ${ctx.guardName}:`,
        store: false
      },
      { maxRetries: 0, timeout: 2200 }
    );
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error("Guard reply timeout");
        err.status = 429;
        reject(err);
      }, 2400);
    });
    const interaction = await Promise.race([requestPromise, timeoutPromise]);
    clearTimeout(timer);
    const rawAiText = typeof interaction.output_text === "string" ? interaction.output_text : "";
    const cleaned = sanitizeForSpeech(
      presets.profanityFilter ? censorProfanity(rawAiText) : rawAiText,
      165
    ).replace(/^"+|"+$/g, "");
    if (!cleaned) {
      res.json({ ok: true, reply: fallbackReply, source: "rule" });
      return;
    }
    res.json({ ok: true, reply: cleaned, source: "ai" });
  } catch (err) {
    if (timer) clearTimeout(timer);
    const status = typeof err === "object" && err !== null && "status" in err ? Number(err.status) : 500;
    const msg = err instanceof Error ? err.message : "";
    if (status === 429 || status === 403 || status === 503 || /timeout|timed out|abort/i.test(msg)) {
      replyModelCooldownUntil = Date.now() + 3 * 6e4;
    }
    res.json({ ok: true, reply: fallbackReply, source: "rule" });
  }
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
  const priority = req.body?.priority === "high" || req.body?.priority === "low" ? req.body.priority : "normal";
  const smartSave = req.body?.smartSave !== false;
  const cacheKey = `${voice}::${style}::${text}`;
  const normalizedKey = `${voice}::${normalizeTtsCachePhrase(text)}`;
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
  const mappedKey = ttsNormalizedCache.get(normalizedKey);
  if (mappedKey) {
    const normCached = ttsCache.get(mappedKey) || readTtsDiskCache(mappedKey);
    if (normCached) {
      ttsCache.set(cacheKey, normCached);
      res.json({
        ok: true,
        audio: normCached.data,
        mimeType: normCached.mimeType,
        cached: true
      });
      return;
    }
  }
  const diskCached = readTtsDiskCache(cacheKey) || readTtsDiskCache(normalizedKey);
  if (diskCached) {
    ttsCache.set(cacheKey, diskCached);
    ttsNormalizedCache.set(normalizedKey, cacheKey);
    res.json({
      ok: true,
      audio: diskCached.data,
      mimeType: diskCached.mimeType,
      cached: true
    });
    return;
  }
  if (smartSave && priority === "low") {
    res.status(200).json({
      ok: false,
      fallback: "browser",
      code: "SMART_SAVE",
      error: "Mode Hemat Kuota aktif \u2014 melewati panggilan API prioritas rendah."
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
