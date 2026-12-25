import type {
  DisturbanceType,
  GiftTier,
  KtpInspection,
  LivePoll,
  LivePresets,
  SecurityStatus,
  SmallGiftEffect,
  SultanEntry,
  TikTokGameEvent,
} from './types';

export const DEFAULT_LIVE_PRESETS: LivePresets = {
  clockSpeed: 1,
  milestoneStep: 50,
  defaultWeather: 'clear',
  profanityFilter: true,
  directorMode: true,
};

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
