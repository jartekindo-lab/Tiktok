import type {
  ChatCommandKind,
  DisturbanceType,
  GiftComboState,
  GiftTier,
  HallOfFameEntry,
  KtpInspection,
  LivePoll,
  LivePresets,
  ScenarioPresetKind,
  SecurityStatus,
  SmallGiftEffect,
  SultanEntry,
  TapWarState,
  TikTokGameEvent,
  WeatherMode,
} from './types';

export const DEFAULT_LIVE_PRESETS: LivePresets = {
  clockSpeed: 1,
  milestoneStep: 50,
  defaultWeather: 'clear',
  profanityFilter: true,
  directorMode: true,
  theme: 'normal',
  boardMessage: '',
  autoDemo: false,
  tickerText: '',
  guardName: 'Pak Satpam',
  guardUniform: 'satpam',
  cameraPreset: 'normal',
  guardAutoReply: true,
};

export const PANTUN_BANK: readonly string[] = [
  'Beli gorengan di simpang tiga, jangan lupa bawa uang receh. Ronda malam harus siaga, biar kompleks aman dan kece!',
  'Minum kopi di pos ronda, angin malam berhembus pelan. Salam sapa buat semua warga, semoga rezeki selalu lancar jaya!',
  'Ada kucing naik genteng, lihat bulan terang benderang. Jangan lewat sambil bengong, tunjukkan KTP biar tenang!',
  'Jalan-jalan ke pasar baru, beli pisang goreng hangat. Buat warga yang lagi lembur, jaga kesehatan dan tetap semangat!',
] as const;

export function pickPantun(rng: () => number = Math.random): string {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * PANTUN_BANK.length);
  return PANTUN_BANK[idx];
}

export function parseChatCommand(comment: string): ChatCommandKind | null {
  const norm = comment.trim().toLowerCase();
  if (!norm.startsWith('!')) return null;
  const cmd = norm.split(/\s+/)[0];
  if (cmd === '!joget' || cmd === '!dance') return 'joget';
  if (cmd === '!kopi' || cmd === '!ngopi') return 'kopi';
  if (cmd === '!senter' || cmd === '!cek') return 'senter';
  if (cmd === '!pantun') return 'pantun';
  return null;
}

export function resolveHallOfFameBadge(totalCoins: number): string {
  if (totalCoins >= 500) return 'Bos Ronda';
  if (totalCoins >= 200) return 'Juragan Kopi';
  if (totalCoins >= 80) return 'Penjaga Kompleks';
  return 'Warga Teladan';
}

export function updateHallOfFame(
  current: HallOfFameEntry[],
  username: string,
  nickname: string,
  coins: number,
  limit = 10,
  avatarUrl?: string
): HallOfFameEntry[] {
  const cleanUser = username.trim() || 'warga_misterius';
  const cleanCoins = Math.max(0, Math.floor(coins));
  if (cleanCoins <= 0) return current.slice(0, limit);

  const map = new Map<string, HallOfFameEntry>();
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
      avatarUrl,
    });
  }
  return Array.from(map.values())
    .sort((a, b) => b.totalCoins - a.totalCoins || a.username.localeCompare(b.username))
    .slice(0, limit);
}

export function computePosLevel(shiftCoins: number, totalLikes: number): 0 | 1 | 2 | 3 {
  const score = Math.max(0, shiftCoins) + Math.max(0, totalLikes) * 1.5;
  if (score >= 450) return 3;
  if (score >= 220) return 2;
  if (score >= 90) return 1;
  return 0;
}

export function nextGiftCombo(
  current: GiftComboState | null,
  username: string,
  giftName: string,
  now = Date.now(),
  windowMs = 10_000
): GiftComboState {
  if (current && now < current.endsAt) {
    return {
      count: current.count + 1,
      lastUser: username,
      lastGift: giftName,
      endsAt: now + windowMs,
    };
  }
  return {
    count: 1,
    lastUser: username,
    lastGift: giftName,
    endsAt: now + windowMs,
  };
}

export interface ScenarioConfig {
  label: string;
  nightMinutes: number;
  weatherMode: WeatherMode;
  presets: Partial<LivePresets>;
  fireworks?: boolean;
  patrol?: boolean;
}

export const SCENARIO_CONFIGS: Record<ScenarioPresetKind, ScenarioConfig> = {
  start_live: {
    label: 'Mulai Live',
    nightMinutes: 23 * 60,
    weatherMode: 'clear',
    presets: {
      theme: 'normal',
      clockSpeed: 1,
      cameraPreset: 'normal',
      boardMessage: 'Selamat Datang di Ronda!',
      tickerText: 'LIVE · Ketik "assalamualaikum" untuk lewat portal atau !joget / !pantun!',
      autoDemo: true,
    },
  },
  hype: {
    label: 'Momen Hype',
    nightMinutes: 0 * 60 + 30,
    weatherMode: 'clear',
    presets: {
      theme: 'agustusan',
      clockSpeed: 2,
      cameraPreset: 'gate',
      boardMessage: 'Ronda Hype! Tap Terus!',
      tickerText: 'EVENT HYPE · Tap layar & kirim gift biar kembang api dan mobil patroli keluar!',
    },
    fireworks: true,
    patrol: true,
  },
  sahur: {
    label: 'Santai Sahur',
    nightMinutes: 3 * 60 + 15,
    weatherMode: 'clear',
    presets: {
      theme: 'ramadan',
      clockSpeed: 1,
      cameraPreset: 'normal',
      boardMessage: 'Sahur Bareng RT 04!',
      tickerText: 'SAHUR · Ketik !pantun atau !kopi sambil nunggu bedug sahur berbunyi!',
      guardUniform: 'batik',
    },
  },
  wrap_up: {
    label: 'Tutup Shift',
    nightMinutes: 4 * 60 + 42,
    weatherMode: 'clear',
    presets: {
      theme: 'normal',
      clockSpeed: 1,
      cameraPreset: 'aerial',
      boardMessage: 'Terima Kasih Warga RT 04!',
      tickerText: 'SUBUH · Shift malam hampir selesai! Terima kasih semua warga & Top Sultan!',
      autoDemo: false,
    },
    fireworks: true,
  },
};

export interface QuizBankItem {
  id: string;
  question: string;
  hint: string;
  answerDisplay: string;
  keywords: string[];
}

export const QUIZ_BANK: readonly QuizBankItem[] = [
  {
    id: 'q-nasgor',
    question: 'Gerobak malam yang bunyinya tek-tek jual apa?',
    hint: 'Pakai kecap & telur',
    answerDisplay: 'Nasi Goreng',
    keywords: ['nasi goreng', 'nasgor'],
  },
  {
    id: 'q-kentongan',
    question: 'Alat ronda dari bambu yang dipukul tung-tung?',
    hint: 'Digantung di pos satpam',
    answerDisplay: 'Kentongan',
    keywords: ['kentongan', 'kentong', 'kenthongan'],
  },
  {
    id: 'q-pocong',
    question: 'Hantu lokal yang jalannya lompat-lompat?',
    hint: 'Pakai kain putih',
    answerDisplay: 'Pocong',
    keywords: ['pocong', 'mumi'],
  },
  {
    id: 'q-kopi',
    question: 'Minuman hitam biar Pak Satpam nggak ngantuk?',
    hint: 'Diseruput hangat-hangat',
    answerDisplay: 'Kopi',
    keywords: ['kopi', 'coffee', 'espresso'],
  },
  {
    id: 'q-ayam',
    question: 'Hewan berkokok jam subuh yang sering dimaling?',
    hint: 'Kukuruyuk!',
    answerDisplay: 'Ayam',
    keywords: ['ayam', 'jago'],
  },
  {
    id: 'q-senter',
    question: 'Kalau kompleks mati lampu, Pak Satpam pakai apa?',
    hint: 'Bisa menyorot jalan gelap',
    answerDisplay: 'Senter',
    keywords: ['senter', 'lampu senter', 'flashlight'],
  },
  {
    id: 'q-ojol',
    question: 'Driver jaket hijau yang suka lewat malam-malam?',
    hint: 'Antar makanan & paket',
    answerDisplay: 'Ojol',
    keywords: ['ojol', 'ojek online', 'gojek', 'grab'],
  },
  {
    id: 'q-ktp',
    question: 'Kartu wajib yang dicek Pak Satpam di portal?',
    hint: 'Ada foto & NIK',
    answerDisplay: 'KTP',
    keywords: ['ktp', 'identitas'],
  },
] as const;

export function pickQuizQuestion(excludeId?: string, rng: () => number = Math.random): QuizBankItem {
  const pool = excludeId ? QUIZ_BANK.filter((q) => q.id !== excludeId) : QUIZ_BANK;
  const src = pool.length > 0 ? pool : QUIZ_BANK;
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * src.length);
  return src[idx];
}

export function matchesQuizAnswer(comment: string, keywords: readonly string[]): boolean {
  const norm = comment
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return false;
  return keywords.some((kw) => norm.includes(kw.toLowerCase()));
}

export function matchesCatchKeyword(comment: string): boolean {
  const norm = comment
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return false;
  return /\b(tangkap|kejar|sergap|tahan|pegang)\b/.test(norm);
}

export function createTapWar(
  kind: 'maling' | 'pocong',
  now = Date.now(),
  goal = 10,
  durationMs = 10_000
): TapWarState {
  return {
    id: `tw-${kind}-${now}`,
    kind,
    targetLabel: kind === 'maling' ? 'Maling Ayam' : 'Pocong Nyasar',
    progress: 0,
    goal: Math.max(3, Math.floor(goal)),
    endsAt: now + Math.max(5000, durationMs),
    resolved: false,
  };
}

export function isDawnRoosterWindow(nightMinutes: number): boolean {
  const m = ((Math.floor(nightMinutes) % 1440) + 1440) % 1440;
  return m >= 4 * 60 + 30 && m <= 5 * 60 + 5;
}

const PROFANITY_LIST = [
  'anjing',
  'anjir',
  'babi',
  'bangsat',
  'kontol',
  'memek',
  'ngentot',
  'jembut',
  'pepek',
  'tolol',
  'goblok',
  'bajingan',
  'asu',
  'kampret',
  'pantek',
  'jancok',
  'jancuk',
  'puki',
  'tai',
] as const;

const PROFANITY_REGEX = new RegExp(`\\b(${PROFANITY_LIST.join('|')})\\b`, 'gi');

export function censorProfanity(raw: string): string {
  return raw.replace(PROFANITY_REGEX, (match) => `${match[0]}${'*'.repeat(Math.max(2, match.length - 1))}`);
}

export function parsePollVote(comment: string): 'A' | 'B' | null {
  const norm = comment.trim().toLowerCase();
  if (!norm) return null;
  if (/^(#?1|!1|opsi\s*1|pilih\s*1|boleh|masuk|izinkan)\b/.test(norm)) return 'A';
  if (/^(#?2|!2|opsi\s*2|pilih\s*2|tolak|pulang|usir)\b/.test(norm)) return 'B';
  return null;
}

export function createPoll(
  question: string,
  optionA: string,
  optionB: string,
  now = Date.now(),
  durationMs = 25_000
): LivePoll {
  return {
    id: `poll-${now}`,
    question: question.trim().slice(0, 72) || 'Warga boleh masuk?',
    optionA: optionA.trim().slice(0, 26) || 'Boleh Masuk',
    optionB: optionB.trim().slice(0, 26) || 'Suruh Pulang',
    votesA: 0,
    votesB: 0,
    endsAt: now + Math.max(5000, durationMs),
    resolved: false,
  };
}

export function resolvePollWinner(poll: LivePoll): 'A' | 'B' | 'tie' {
  if (poll.votesA > poll.votesB) return 'A';
  if (poll.votesB > poll.votesA) return 'B';
  return 'tie';
}

export interface BubbleStackItem {
  id: string;
  x: number; // center X in px
  y: number; // bottom anchor Y in px (rendered with translate(-50%, -100%))
  width: number;
  height: number;
  priority: number; // higher keeps its natural anchor; lower shifts upward
}

/**
 * Pure anti-overlap layout helper for projected screen-space speech bubbles.
 * Shifts colliding lower-priority bubbles upward cleanly so dialog remains readable.
 */
export function resolveBubbleStacks(
  items: BubbleStackItem[],
  gapPx = 6,
  minTopPx = 128
): Map<string, number> {
  const placed: Array<{ x: number; y: number; width: number; height: number }> = [];
  const result = new Map<string, number>();

  const ordered = [...items].sort((a, b) => b.priority - a.priority || b.y - a.y);

  for (const item of ordered) {
    let adjustedY = item.y;
    const halfW = item.width * 0.5;
    for (let pass = 0; pass < 6; pass++) {
      let collided = false;
      for (const p of placed) {
        const horizOverlap = Math.abs(item.x - p.x) < halfW + p.width * 0.5 + 4;
        const pTop = p.y - p.height;
        const myTop = adjustedY - item.height;
        const vertOverlap = adjustedY > pTop - gapPx && myTop < p.y + gapPx;
        if (horizOverlap && vertOverlap) {
          adjustedY = pTop - gapPx;
          collided = true;
        }
      }
      if (!collided) break;
    }
    adjustedY = Math.max(minTopPx, adjustedY);
    placed.push({ x: item.x, y: adjustedY, width: item.width, height: item.height });
    result.set(item.id, adjustedY);
  }
  return result;
}

export const SPAWN_KEYWORDS = [
  'assalamualaikum',
  'assalamu',
  'salam',
  'lewat pak',
  'lewat',
  'permisi',
  'punten',
  'misi pak',
  'misi',
  'buka pak',
  'numpang',
  'masuk pak',
  'pulang',
  'halo pak',
] as const;

export const PANIC_DIALOGS = [
  'AMPUN PAK!',
  'Bukan saya!',
  'Saya beli seblak!',
  'KTP ketinggalan!',
  'Lariiii!',
  'Cuma numpang!',
  'Astaga naga!',
  'Gak jadi lewat!',
] as const;

export const SAMPLE_COMMENTS = [
  'Assalamualaikum Pak Satpam!',
  'Lewat pak, habis lembur',
  'Permisi pak, buka portal',
  'Punten pak mau beli mie',
  'Misi pak, paket kos no 7',
  'Assalamualaikum, ngopi dulu pak',
  'Buka pak, gerimis nih',
] as const;

export const SAMPLE_USERS = [
  { username: 'mas_budi_ojol', nickname: 'Budi Ojol' },
  { username: 'mbak_siti_kos', nickname: 'Siti Kos B' },
  { username: 'dika_lembur', nickname: 'Dika Gaming' },
  { username: 'rizky_seblak', nickname: 'Rizky Seblak' },
  { username: 'nina_skripsi', nickname: 'Nina Skripsi' },
  { username: 'pak_rt_sultan', nickname: 'Pak RT Sultan' },
  { username: 'tante_yuli', nickname: 'Tante Yuli' },
  { username: 'arief_begadang', nickname: 'Arief Begadang' },
] as const;

export const KTP_INSPECTIONS: readonly KtpInspection[] = [
  {
    kind: 'ok',
    label: 'KTP Asli ✓',
    guardReply: 'Oke sip, monggo!',
    extraWaitSec: 0.9,
    isWarning: false,
  },
  {
    kind: 'lembur',
    label: 'Kartu Lembur',
    guardReply: 'Capek ya, hati-hati!',
    extraWaitSec: 1.1,
    isWarning: false,
  },
  {
    kind: 'cod',
    label: 'Paket COD',
    guardReply: 'Cepat ya mas kurir!',
    extraWaitSec: 1.0,
    isWarning: false,
  },
  {
    kind: 'missing',
    label: 'Lupa KTP!',
    guardReply: 'Waduh, besok bawa ya!',
    extraWaitSec: 2.0,
    isWarning: true,
  },
  {
    kind: 'expired',
    label: 'KTP Lawas!',
    guardReply: 'Foto masih SMP nih!',
    extraWaitSec: 1.9,
    isWarning: true,
  },
] as const;

export function pickKtpInspection(rng: () => number = Math.random): KtpInspection {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * KTP_INSPECTIONS.length);
  return KTP_INSPECTIONS[idx];
}

export function matchesSpawnKeyword(comment: string): boolean {
  const normalized = comment.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return false;
  return SPAWN_KEYWORDS.some((kw) => normalized.includes(kw));
}

export function classifyGiftTier(coins: number): GiftTier {
  if (coins >= 100) return 'large';
  if (coins >= 11) return 'medium';
  return 'small';
}

export function pickRandomDisturbance(rng: () => number = Math.random): DisturbanceType {
  const pool: DisturbanceType[] = ['cats', 'nasgor', 'pocong', 'maling', 'brong'];
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * pool.length);
  return pool[idx];
}

export function pickSmallGiftEffect(rng: () => number = Math.random): SmallGiftEffect {
  return rng() < 0.72 ? 'sleep' : 'coffee';
}

export function clampEnergy(energy: number): number {
  return Math.max(0, Math.min(100, Math.round(energy * 10) / 10));
}

export function applyLikeEnergy(currentEnergy: number, likeCount: number): number {
  const safeLikes = Math.max(1, Math.min(50, Math.floor(likeCount)));
  return clampEnergy(currentEnergy + safeLikes * 3.5);
}

export function resolveLikeMilestone(
  prevLikes: number,
  nextLikes: number,
  step = 50
): { crossed: boolean; milestone: number; nextMilestoneLikes: number } {
  const safeStep = Math.max(10, Math.floor(step));
  const prevBucket = Math.floor(Math.max(0, prevLikes) / safeStep);
  const nextBucket = Math.floor(Math.max(0, nextLikes) / safeStep);
  return {
    crossed: nextBucket > prevBucket,
    milestone: nextBucket * safeStep,
    nextMilestoneLikes: (nextBucket + 1) * safeStep,
  };
}

export function drainEnergy(currentEnergy: number, dtSeconds: number, isSleeping: boolean): number {
  const rate = isSleeping ? 0.14 : 0.22;
  const floor = isSleeping ? 20 : 32;
  const next = currentEnergy - Math.max(0, dtSeconds) * rate;
  return clampEnergy(Math.max(Math.min(currentEnergy, floor), next));
}

export function formatNightClock(totalMinutes: number): string {
  const normalized = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function advanceNightClock(currentMinutes: number, deltaMinutes: number): number {
  // Patrol runs 23:00 (1380) -> 05:00 (300), looping smoothly back to 23:00
  const START = 23 * 60; // 1380
  const END_OFFSET = 6 * 60; // 360 minutes duration
  const offsetFromStart = ((currentMinutes - START) % 1440 + 1440) % 1440;
  const nextOffset = (offsetFromStart + deltaMinutes) % END_OFFSET;
  return (START + nextOffset) % 1440;
}

export interface TimeOfDayPalette {
  phase: 'midnight' | 'mist' | 'dawn';
  zenith: [number, number, number];
  mid: [number, number, number];
  horizon: [number, number, number];
  fogHex: number;
  fogDensity: number;
  hemiSkyHex: number;
  hemiIntensity: number;
  moonKeyHex: number;
  moonKeyIntensity: number;
  starAlpha: number;
  moonOpacity: number;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)];
}

function lerpHex(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(lerpNum(ar, br, t));
  const g = Math.round(lerpNum(ag, bg, t));
  const bl = Math.round(lerpNum(ab, bb, t));
  return (r << 16) | (g << 8) | bl;
}

export function computeTimeOfDayPalette(nightMinutes: number): TimeOfDayPalette {
  // Normalized progress from 23:00 (0.0) -> 05:00 (1.0)
  const START = 23 * 60;
  const offset = (((nightMinutes - START) % 1440) + 1440) % 1440;
  const p = Math.max(0, Math.min(1, offset / 360));

  const midnightZenith: [number, number, number] = [0.025, 0.045, 0.105];
  const midnightMid: [number, number, number] = [0.065, 0.115, 0.22];
  const midnightHorizon: [number, number, number] = [0.14, 0.195, 0.315];

  const mistZenith: [number, number, number] = [0.032, 0.068, 0.15];
  const mistMid: [number, number, number] = [0.095, 0.16, 0.29];
  const mistHorizon: [number, number, number] = [0.2, 0.27, 0.4];

  const dawnZenith: [number, number, number] = [0.095, 0.135, 0.28];
  const dawnMid: [number, number, number] = [0.28, 0.24, 0.38];
  const dawnHorizon: [number, number, number] = [0.68, 0.39, 0.28];

  if (p < 0.62) {
    // 23:00 -> 02:45: deep midnight into misty blue-hour
    const t = Math.max(0, Math.min(1, (p - 0.28) / 0.34));
    return {
      phase: t > 0.45 ? 'mist' : 'midnight',
      zenith: lerpRgb(midnightZenith, mistZenith, t),
      mid: lerpRgb(midnightMid, mistMid, t),
      horizon: lerpRgb(midnightHorizon, mistHorizon, t),
      fogHex: lerpHex(0x131d35, 0x1c2b47, t),
      fogDensity: lerpNum(0.025, 0.036, t),
      hemiSkyHex: lerpHex(0x7394d6, 0x7ca6e8, t),
      hemiIntensity: lerpNum(0.68, 0.78, t),
      moonKeyHex: lerpHex(0xa8c4fa, 0xb6d0ff, t),
      moonKeyIntensity: lerpNum(0.92, 0.85, t),
      starAlpha: lerpNum(1.0, 0.75, t),
      moonOpacity: lerpNum(1.0, 0.88, t),
    };
  }

  // 02:45 -> 05:00: misty pre-dawn into warm Subuh twilight
  const t = Math.max(0, Math.min(1, (p - 0.62) / 0.38));
  return {
    phase: t > 0.3 ? 'dawn' : 'mist',
    zenith: lerpRgb(mistZenith, dawnZenith, t),
    mid: lerpRgb(mistMid, dawnMid, t),
    horizon: lerpRgb(mistHorizon, dawnHorizon, t),
    fogHex: lerpHex(0x1c2b47, 0x4b3847, t),
    fogDensity: lerpNum(0.036, 0.028, t),
    hemiSkyHex: lerpHex(0x7ca6e8, 0xe8a89a, t),
    hemiIntensity: lerpNum(0.78, 0.96, t),
    moonKeyHex: lerpHex(0xb6d0ff, 0xffcaa4, t),
    moonKeyIntensity: lerpNum(0.85, 1.05, t),
    starAlpha: lerpNum(0.75, 0.12, t),
    moonOpacity: lerpNum(0.88, 0.32, t),
  };
}

export function updateLeaderboard(
  current: SultanEntry[],
  username: string,
  nickname: string,
  coins: number,
  giftName: string,
  limit = 3,
  avatarUrl?: string
): SultanEntry[] {
  const cleanUser = username.trim() || 'warga_misterius';
  const cleanCoins = Math.max(0, Math.floor(coins));
  if (cleanCoins <= 0) return current.slice(0, limit);

  const map = new Map<string, SultanEntry>();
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
      lastGift: giftName || 'Gift',
      avatarUrl,
    });
  }

  return Array.from(map.values())
    .sort((a, b) => b.coins - a.coins || a.username.localeCompare(b.username))
    .slice(0, limit);
}

export function resolveSecurityStatus(params: {
  now: number;
  raidEndsAt: number;
  disturbanceEndsAt: number;
  guardSleepEndsAt: number;
  portalEnergy: number;
}): SecurityStatus {
  if (params.now < params.raidEndsAt) return 'Kacau';
  if (
    params.now < params.disturbanceEndsAt ||
    params.now < params.guardSleepEndsAt ||
    params.portalEnergy < 28
  ) {
    return 'Waspada';
  }
  return 'Aman';
}

export function addEventIdIfNew(seenIds: Set<string>, id: string, maxSize = 200): boolean {
  if (seenIds.has(id)) return false;
  seenIds.add(id);
  if (seenIds.size > maxSize) {
    const oldest = seenIds.values().next().value;
    if (oldest !== undefined) seenIds.delete(oldest);
  }
  return true;
}

export function normalizeIncomingTikFinityPayload(
  raw: Record<string, unknown>,
  source: TikTokGameEvent['source'],
  now = Date.now(),
  rng: () => number = Math.random
): TikTokGameEvent | null {
  const rawEvent = String(raw.event || raw.type || '').toLowerCase();
  const data =
    raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw;

  const username = String(
    data.uniqueId || data.username || data.user || data.userId || 'penonton_live'
  )
    .replace(/^@/, '')
    .slice(0, 24);
  const nickname = String(data.nickname || data.displayName || username).slice(0, 24);
  const rawAvatar = data.profilePictureUrl || data.avatarUrl || data.avatar;
  const avatarUrl =
    typeof rawAvatar === 'string' && /^https?:\/\//i.test(rawAvatar)
      ? rawAvatar.slice(0, 320)
      : undefined;
  const eventId = String(
    data.msgId || data.eventId || raw.id || `${source}-${now}-${Math.floor(rng() * 1e6)}`
  );

  if (rawEvent === 'chat' || rawEvent === 'comment' || typeof data.comment === 'string') {
    const comment = String(data.comment || data.text || data.message || 'Assalamualaikum pak!').slice(
      0,
      90
    );
    const shouldSpawn = matchesSpawnKeyword(comment) || source === 'simulator';
    return {
      id: eventId,
      source,
      timestamp: now,
      type: 'comment',
      username,
      nickname,
      comment,
      shouldSpawnResident: shouldSpawn,
      ktp: shouldSpawn ? pickKtpInspection(rng) : undefined,
      avatarUrl,
    };
  }

  if (rawEvent === 'like' || typeof data.likeCount === 'number' || typeof data.likes === 'number') {
    const likes = Math.max(1, Math.min(50, Number(data.likeCount || data.likes || 5)));
    return {
      id: eventId,
      source,
      timestamp: now,
      type: 'like',
      username,
      nickname,
      likes: Number.isFinite(likes) ? likes : 5,
      avatarUrl,
    };
  }

  if (
    rawEvent === 'gift' ||
    typeof data.diamondCount === 'number' ||
    typeof data.coins === 'number' ||
    typeof data.giftName === 'string'
  ) {
    // Ignore unfinished streak frames from TikFinity/TikTok-Live-Connector when repeatEnd is explicitly false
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
      data.giftName || data.gift || (coins >= 100 ? 'Topi Sultan' : coins >= 11 ? 'Donat' : 'Mawar')
    ).slice(0, 28);
    const tier = classifyGiftTier(coins);

    return {
      id: eventId,
      source,
      timestamp: now,
      type: 'gift',
      username,
      nickname,
      giftName,
      coins,
      tier,
      smallEffect: tier === 'small' ? pickSmallGiftEffect(rng) : undefined,
      disturbance: tier === 'medium' ? pickRandomDisturbance(rng) : undefined,
      avatarUrl,
    };
  }

  return null;
}

export interface GuardReplyContext {
  guardName?: string;
  weatherMode?: WeatherMode;
  securityStatus?: SecurityStatus;
  blackoutActive?: boolean;
  isSleeping?: boolean;
  isCoffee?: boolean;
}

function pickReply(lines: readonly string[], rng: () => number): string {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * lines.length);
  return lines[idx];
}

/** Smart contextual fallback reply in natural Indonesian Pak Satpam persona */
export function buildGuardCommentReply(
  rawComment: string,
  nickname: string,
  ctx: GuardReplyContext = {},
  rng: () => number = Math.random
): string {
  const name = (nickname || 'warga').replace(/[@_]+/g, ' ').trim().slice(0, 22) || 'warga';
  const guard = (ctx.guardName || 'Pak Satpam').trim().slice(0, 20) || 'Pak Satpam';
  const text = (rawComment || '').toLowerCase();

  if (ctx.blackoutActive) {
    return pickReply(
      [
        `Waduh ${name}, listrik lagi padam nih! Bantu tap layar biar genset nyala!`,
        `Sabar ya ${name}, lagi gelap gulita nih. Yuk ramaikan tap biar terang lagi!`,
      ],
      rng
    );
  }
  if (/(assalam|salam|waalaik)/i.test(text)) {
    return pickReply(
      [
        `Waalaikumsalam ${name}! Alhamdulillah kompleks aman, monggo masuk ya!`,
        `Waalaikumsalam ${name}, selamat malam! ${guard} siap berjaga di portal.`,
      ],
      rng
    );
  }
  if (/(halo|hai|hello|permisi|punten|spada|malam|met malam|selamat)/i.test(text)) {
    return pickReply(
      [
        `Halo ${name}! Selamat malam, silakan lewat, jangan lupa salam ya!`,
        `Eh ${name}! Malam ini kompleks tenang, monggo santai bareng di pos!`,
      ],
      rng
    );
  }
  if (/(kopi|ngopi|teh|gorengan|makan|lapar|nasgor|mi|indomie|snack)/i.test(text)) {
    return pickReply(
      [
        `Wah denger ${name} sebut itu jadi ngiler! Kopi di pos masih hangat nih!`,
        `Asik ${name}! Kalau ada lebih, boleh dong titip ke pos ronda!`,
      ],
      rng
    );
  }
  if (/(pocong|hantu|setan|kuntilanak|serem|takut|horor|angker)/i.test(text)) {
    return pickReply(
      [
        `Tenang ${name}, ada ${guard} bawa kentongan! Pocong lewat langsung saya suruh lapor!`,
        `Jangan takut ${name}, selama lampu pos terang, hantu juga males mampir!`,
      ],
      rng
    );
  }
  if (/(maling|curi|rampok|bahaya|aman|razia)/i.test(text)) {
    return ctx.securityStatus === 'Kacau'
      ? `Siaga ${name}! Lagi ramai nih, bantu pantau depan portal ya!`
      : `Aman terkendali ${name}! Mata ${guard} awas terus sampai subuh!`;
  }
  if (/(ngantuk|tidur|bobok|lelah|capek|begadang)/i.test(text)) {
    return pickReply(
      [
        `Jangan tidur dulu ${name}! Temani ${guard} ngopi biar kuat sampai subuh!`,
        `Sama ${name}, mata juga mulai berat nih. Ayo kirim kopi biar melek lagi!`,
      ],
      rng
    );
  }
  if (/(hujan|gerimis|dingin|basah|petir|angin)/i.test(text)) {
    return pickReply(
      [
        `Iya ${name}, malam ini adem banget! Jangan lupa pakai jaket atau payung ya!`,
        `Hati-hati di jalan ${name}, aspal licin nih kalau lagi gerimis!`,
      ],
      rng
    );
  }
  if (/(keren|mantap|ganteng|cakep|hebat|semangat|lucu|bagus|top)/i.test(text)) {
    return pickReply(
      [
        `Wah makasih ${name}! Jadi makin semangat nih ${guard} jaga kompleks!`,
        `Alhamdulillah, makasih pujiannya ${name}! Doain tetap sehat sampai subuh ya!`,
      ],
      rng
    );
  }
  if (/(pantun|nyanyi|joget|goyang)/i.test(text)) {
    return pickReply(
      [
        `Siap ${name}! Ketik seru seru seperti !joget atau !pantun biar langsung saya gas!`,
        `Boleh banget ${name}! Tinggal komen !joget atau !pantun di kolom chat ya!`,
      ],
      rng
    );
  }
  if (/(jam berapa|kapan|dimana|siapa|kenapa|gimana|berapa|apa|\?)/i.test(text)) {
    return pickReply(
      [
        `Pertanyaan mantap ${name}! Yang jelas malam ini pos ronda Griya Asri selalu siap!`,
        `Kalau soal itu, kata ${guard} tetap jaga keamanan dulu ya ${name}, biar tenang!`,
      ],
      rng
    );
  }
  return pickReply(
    [
      `Siap ${name}! Pesan diterima jelas di pos ronda, makasih sudah mampir!`,
      `Mantap ${name}! Salam hangat dari ${guard} dan Bang Hansip di portal!`,
      `Oke ${name}, masuk catatan buku tamu ya! Tetap santai dan aman malam ini!`,
    ],
    rng
  );
}
