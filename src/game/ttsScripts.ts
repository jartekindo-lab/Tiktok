import { censorProfanity } from './rules';
import { computeSocialWelcomeLine } from './rules';
import type {
  BossBattleState,
  ChatCommandKind,
  DawnReport,
  DuetLine,
  LivePoll,
  LiveQuizState,
  TapWarState,
  TikTokGameEvent,
  TrialState,
  VendorCartKind,
} from './types';

export type TtsEngineMode = 'gemini' | 'browser';
export type TtsVoice = 'Charon' | 'Puck' | 'Kore' | 'Fenrir' | 'Zephyr';
export type TtsPriority = 'low' | 'normal' | 'high';

export interface TtsQueueItem {
  id: string;
  text: string;
  speakerLabel: string;
  voice: TtsVoice;
  style: string;
  priority: TtsPriority;
  delayMs: number;
  rate: number;
  pitch: number;
  createdAt: number;
}

export const ALLOWED_TTS_VOICES: readonly TtsVoice[] = [
  'Charon',
  'Puck',
  'Kore',
  'Fenrir',
  'Zephyr',
] as const;

export const MAX_TTS_TEXT_LENGTH = 220;

const WARGA_VOICES: readonly TtsVoice[] = ['Puck', 'Kore', 'Zephyr'];

const LIKE_LINES = [
  'Makasih {name} sudah tap layar! Energi portal makin penuh!',
  'Mantap {name}! Lampu pos ronda makin terang nih!',
  'Siap {name}, makasih semangatnya! Jaga malam tetap aman!',
] as const;

const SLEEP_LINES = [
  'Hoaamm... Makasih {gift} dari {name}. Aduh mata berat banget, Pak Satpam ngantuk nih...',
  'Zzz... Terima kasih {name} kirim {gift}. Tidur sebentar ya, jangan ribut.',
] as const;

const COFFEE_LINES = [
  'Wah sedap! Makasih {gift} dari {name}! Sruput dulu biar melek sampai subuh!',
  'Mantap betul {name}! {gift} hangat masuk, Pak Satpam siap ronda lagi!',
] as const;

const CATS_LINES = [
  'Waduh! Ada dua kucing berantem di depan pos! Gara-gara {gift} dari {name}!',
  'Hush hush! Kucing siapa nih ribut malam-malam? Makasih {name} buat hiburannya!',
] as const;

const NASGOR_LINES = [
  'Tek-tek! Nasi goreng malam lewat depan pos! Satu porsi pedas buat {name} ya bang!',
  'Tek-tek! Monggo nasi goreng tek-tek spesial kiriman {name}!',
] as const;

const POCONG_LINES = [
  'Astaga! Ada pocong nyasar lompat-lompat! Permisi pak, numpang lewat ya...',
  'Hiii! Siapa kirim {gift} nih, pocongnya nyasar ke kompleks kita!',
] as const;

const MALING_LINES = [
  'Woi berhenti! Ada maling ayam kabur lewat depan pos! Gara-gara {name} nih!',
  'Maling ayam! Maling ayam! Pak Satpam kejar bawa kentongan!',
] as const;

const BRONG_LINES = [
  'Brum brum! Waduh motor knalpot brong lewat tengah malam! Bikin warga bangun nih!',
  'Woi pelan-pelan! Knalpot brong bikin kuping pengang gara-gara {gift} dari {name}!',
] as const;

const RAZIA_LINES = [
  'Perhatian! Razia gabungan RT kosong empat! Gara-gara {name} kirim {gift}, semua warga harap bubar!',
  'Kacau balau! Sirine bunyi! Razia gabungan dimulai! KTP mana KTP?!',
] as const;

const TEST_LINES = [
  'Cek satu dua! Pos ronda Griya Asri aman terkendali, siap berjaga sampai subuh!',
  'Halo warga! Pak Satpam siap di pos portal. Jangan lupa salam kalau mau lewat!',
] as const;

function pickDeterministic<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * items.length);
  return items[idx];
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function sanitizeForSpeech(raw: string, maxLen = 140): string {
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/@+/g, '')
    .replace(/_/g, ' ')
    .replace(/[~^*|`<>[\]{}]/g, ' ')
    .replace(/([!?.]){2,}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function formatSpeakerName(nickname: string, username: string): string {
  const clean = sanitizeForSpeech(nickname || username || 'warga', 28);
  return clean || 'warga';
}

export function buildManualTtsItem(
  rawText: string,
  voice: TtsVoice = 'Charon',
  id = `tts-manual-${Date.now()}`
): TtsQueueItem | null {
  const clean = sanitizeForSpeech(rawText, MAX_TTS_TEXT_LENGTH);
  if (!clean) return null;
  const safeVoice = ALLOWED_TTS_VOICES.includes(voice) ? voice : 'Charon';
  return {
    id,
    text: clean,
    speakerLabel: safeVoice === 'Charon' ? 'Pak Satpam' : 'Pengumuman',
    voice: safeVoice,
    style:
      safeVoice === 'Charon'
        ? 'Warm, slightly comedic Indonesian neighborhood security guard speaking casually at night'
        : safeVoice === 'Fenrir'
          ? 'Dramatic, energetic Indonesian announcer speaking loudly through a megaphone'
          : 'Friendly, lively Indonesian host speaking clearly and warmly',
    priority: 'high',
    delayMs: 0,
    rate: 1.0,
    pitch: safeVoice === 'Charon' ? 0.92 : safeVoice === 'Kore' ? 1.08 : 1.0,
    createdAt: Date.now(),
  };
}

export function buildTestTtsItem(
  voice: TtsVoice = 'Charon',
  rng: () => number = Math.random
): TtsQueueItem {
  const line = pickDeterministic(TEST_LINES, rng);
  return buildManualTtsItem(line, voice, `tts-test-${Date.now()}`)!;
}

export function buildMilestoneTtsItem(milestone: number, triggerUser: string): TtsQueueItem {
  const cleanName = sanitizeForSpeech(triggerUser || 'warga', 28) || 'warga';
  return {
    id: `tts-milestone-${milestone}-${Date.now()}`,
    text: `Mantap! Target ${milestone} tap layar tercapai berkat ${cleanName}! Lampu sorot nyala, kopi gratis buat pos ronda!`,
    speakerLabel: 'Milestone!',
    voice: 'Fenrir',
    style: 'Joyful, celebratory Indonesian host cheering a live stream milestone',
    priority: 'high',
    delayMs: 120,
    rate: 1.06,
    pitch: 1.04,
    createdAt: Date.now(),
  };
}

export function buildBlackoutTtsItem(active: boolean): TtsQueueItem {
  return {
    id: `tts-blackout-${active ? 'on' : 'off'}-${Date.now()}`,
    text: active
      ? 'Waduh! Listrik kompleks padam! Ayo tap layar ramai-ramai biar genset pos ronda nyala lagi!'
      : 'Alhamdulillah! Genset nyala, lampu kompleks terang lagi! Makasih warga!',
    speakerLabel: active ? 'MATI LAMPU!' : 'Pak Satpam',
    voice: active ? 'Fenrir' : 'Charon',
    style: active
      ? 'Surprised, urgent yet playful Indonesian night guard announcing a neighborhood blackout'
      : 'Relieved, joyful Indonesian night guard cheering as the power comes back on',
    priority: 'high',
    delayMs: 120,
    rate: active ? 1.08 : 1.04,
    pitch: active ? 1.04 : 0.96,
    createdAt: Date.now(),
  };
}

export function buildPollResultTtsItem(poll: LivePoll): TtsQueueItem {
  const winner = poll.winner ?? (poll.votesA > poll.votesB ? 'A' : poll.votesB > poll.votesA ? 'B' : 'tie');
  const text =
    winner === 'A'
      ? `Voting selesai! Mayoritas pilih ${poll.optionA} dengan ${poll.votesA} suara!`
      : winner === 'B'
        ? `Voting selesai! Mayoritas pilih ${poll.optionB} dengan ${poll.votesB} suara!`
        : `Voting seri nih! ${poll.votesA} lawan ${poll.votesB}. Pak Satpam yang putuskan!`;
  return {
    id: `tts-poll-${poll.id}-${Date.now()}`,
    text,
    speakerLabel: 'Hasil Voting',
    voice: 'Charon',
    style: 'Warm, lively Indonesian neighborhood guard announcing a community poll result',
    priority: 'high',
    delayMs: 140,
    rate: 1.05,
    pitch: 0.96,
    createdAt: Date.now(),
  };
}

export function buildDawnReportTtsItem(report: DawnReport): TtsQueueItem {
  const sultanLine = report.topSultan
    ? ` Sultan malam ini adalah ${sanitizeForSpeech(report.topSultan.nickname, 26)}.`
    : '';
  return {
    id: `tts-dawn-${report.id}`,
    text: `Sudah jam lima subuh! Laporan shift malam selesai: ${report.totalPassed} warga lolos dan ${report.totalLikes} tap layar.${sultanLine} Selamat istirahat warga!`,
    speakerLabel: 'Laporan Subuh',
    voice: 'Charon',
    style: 'Warm, calm, proud Indonesian night guard wrapping up the night shift at dawn',
    priority: 'high',
    delayMs: 220,
    rate: 1.0,
    pitch: 0.94,
    createdAt: Date.now(),
  };
}

export function buildTapWarResultTtsItem(tapWar: TapWarState): TtsQueueItem {
  return {
    id: `tts-tw-${tapWar.id}-${Date.now()}`,
    text: tapWar.won
      ? `Mantap warga! ${tapWar.targetLabel} berhasil ditangkap! Kembang api nyala dan energi portal bertambah!`
      : `Yah! ${tapWar.targetLabel} keburu kabur! Lain kali lebih kompak ya warga!`,
    speakerLabel: tapWar.won ? 'Tertangkap!' : 'Kabur!',
    voice: tapWar.won ? 'Fenrir' : 'Charon',
    style: tapWar.won
      ? 'Excited, triumphant Indonesian host cheering a neighborhood team victory'
      : 'Playfully disappointed Indonesian security guard watching a funny culprit escape',
    priority: 'high',
    delayMs: 120,
    rate: 1.08,
    pitch: tapWar.won ? 1.06 : 0.92,
    createdAt: Date.now(),
  };
}

export function buildQuizResultTtsItem(quiz: LiveQuizState): TtsQueueItem {
  const winner = quiz.winnerName ? sanitizeForSpeech(quiz.winnerName, 26) : '';
  return {
    id: `tts-quiz-${quiz.id}-${Date.now()}`,
    text: winner
      ? `Benar sekali! ${winner} paling cepat menjawab ${quiz.answerDisplay || ''}! Dapat bonus koin Sultan!`
      : `Waktu kuis habis! Jawabannya adalah ${quiz.answerDisplay || 'rahasia'}!`,
    speakerLabel: 'Kuis Ronda',
    voice: 'Puck',
    style: 'Lively, cheerful Indonesian quiz host celebrating the fastest correct answer',
    priority: 'high',
    delayMs: 120,
    rate: 1.06,
    pitch: 1.05,
    createdAt: Date.now(),
  };
}

export function buildPatrolTtsItem(triggerUser: string): TtsQueueItem {
  const clean = sanitizeForSpeech(triggerUser || 'warga', 26) || 'warga';
  return {
    id: `tts-patrol-${Date.now()}`,
    text: `Perhatian! Mobil patroli malam melintas di depan pos berkat ${clean}! Kembang api Sultan menyala!`,
    speakerLabel: 'Patroli!',
    voice: 'Fenrir',
    style: 'Energetic, dramatic Indonesian announcer welcoming a flashing police patrol car',
    priority: 'high',
    delayMs: 160,
    rate: 1.08,
    pitch: 1.04,
    createdAt: Date.now(),
  };
}

export function buildCommandTtsItem(
  command: ChatCommandKind,
  nickname: string,
  pantun?: string
): TtsQueueItem {
  const clean = sanitizeForSpeech(nickname || 'warga', 24) || 'warga';
  if (command === 'pantun' && pantun) {
    return {
      id: `tts-cmd-pantun-${Date.now()}`,
      text: `Pantun kiriman ${clean}. ${sanitizeForSpeech(pantun, 180)}`,
      speakerLabel: 'Pantun Ronda',
      voice: 'Charon',
      style: 'Warm, cheerful, slightly rhythmic Indonesian guard reciting a fun pantun',
      priority: 'normal',
      delayMs: 100,
      rate: 1.02,
      pitch: 0.96,
      createdAt: Date.now(),
    };
  }
  const line =
    command === 'joget'
      ? `Asik! ${clean} nyuruh joget! Goyang dulu biar nggak ngantuk!`
      : command === 'kopi'
        ? `Sruput kopi panas kiriman perintah ${clean}! Mantap!`
        : `Siap ${clean}! Senter pos ronda menyisir jalan!`;
  return {
    id: `tts-cmd-${command}-${Date.now()}`,
    text: line,
    speakerLabel: 'Perintah Chat',
    voice: 'Charon',
    style: 'Lively, comedic Indonesian security guard reacting to a viewer command',
    priority: 'normal',
    delayMs: 80,
    rate: 1.06,
    pitch: 0.98,
    createdAt: Date.now(),
  };
}

export function buildComboTtsItem(count: number, triggerUser: string): TtsQueueItem {
  const clean = sanitizeForSpeech(triggerUser || 'warga', 24) || 'warga';
  return {
    id: `tts-combo-${count}-${Date.now()}`,
    text: `Luar biasa! Combo ${count} kali beruntun berkat ${clean}! Kembang api meledak di langit kompleks!`,
    speakerLabel: `COMBO x${count}!`,
    voice: 'Fenrir',
    style: 'Thrilled, energetic Indonesian live host celebrating a gift combo streak',
    priority: 'high',
    delayMs: 100,
    rate: 1.1,
    pitch: 1.06,
    createdAt: Date.now(),
  };
}

export function buildGuardReplyTtsItem(
  replyText: string,
  guardName = 'Pak Satpam',
  targetNickname = 'warga',
  isVip = false
): TtsQueueItem | null {
  const clean = sanitizeForSpeech(replyText, MAX_TTS_TEXT_LENGTH);
  if (!clean) return null;
  const label = sanitizeForSpeech(guardName || 'Pak Satpam', 20) || 'Pak Satpam';
  const target = sanitizeForSpeech(targetNickname || 'warga', 22) || 'warga';
  return {
    id: `tts-reply-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    text: clean,
    speakerLabel: isVip ? `VIP ${label} → ${target}` : `${label} → ${target}`,
    voice: 'Charon',
    style: isVip
      ? 'Extra enthusiastic, respectful, warm Indonesian security guard honoring a top VIP supporter live'
      : 'Warm, witty, friendly Indonesian neighborhood security guard replying live to a viewer comment',
    priority: isVip ? 'high' : 'normal',
    delayMs: isVip ? 60 : 100,
    rate: 1.04,
    pitch: isVip ? 0.98 : 0.94,
    createdAt: Date.now(),
  };
}

export function buildDuetLineTtsItem(
  line: DuetLine,
  guardName = 'Pak Satpam',
  exchangeId = 'duet'
): TtsQueueItem | null {
  const clean = sanitizeForSpeech(line.text, MAX_TTS_TEXT_LENGTH);
  if (!clean) return null;
  const isHansip = line.speaker === 'hansip';
  return {
    id: `tts-${exchangeId}-${line.speaker}-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    text: clean,
    speakerLabel: isHansip ? 'Bang Hansip' : sanitizeForSpeech(guardName, 20) || 'Pak Satpam',
    voice: isHansip ? 'Puck' : 'Charon',
    style: isHansip
      ? 'Playful, energetic, witty Indonesian village watchman chatting with his senior guard'
      : 'Warm, calm, humorous Indonesian senior neighborhood security guard bantering with his partner',
    priority: 'normal',
    delayMs: isHansip ? 240 : 140,
    rate: isHansip ? 1.06 : 1.0,
    pitch: isHansip ? 1.06 : 0.93,
    createdAt: Date.now(),
  };
}

export function buildSocialWelcomeTtsItem(
  type: 'follow' | 'share' | 'join',
  nickname: string,
  guardName = 'Pak Satpam',
  visitCount = 1
): TtsQueueItem | null {
  const text = computeSocialWelcomeLine(type, nickname, guardName, visitCount);
  const clean = sanitizeForSpeech(text, MAX_TTS_TEXT_LENGTH);
  if (!clean) return null;
  return {
    id: `tts-social-${type}-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    text: clean,
    speakerLabel: sanitizeForSpeech(guardName, 20) || 'Pak Satpam',
    voice: 'Charon',
    style: 'Warm, hospitable Indonesian night guard greeting live viewers with enthusiasm',
    priority: type === 'join' ? 'low' : 'normal',
    delayMs: 110,
    rate: 1.04,
    pitch: 0.95,
    createdAt: Date.now(),
  };
}

export function buildBossAnnouncementTtsItem(
  boss: BossBattleState,
  phase: 'start' | 'win' | 'lose'
): TtsQueueItem {
  let text = '';
  if (phase === 'start') {
    text = `Siaga satu warga! ${boss.name} muncul di depan portal! Ayo tap layar, kirim gift, atau komen serang sebelum waktu habis!`;
  } else if (phase === 'win') {
    const hero = boss.topAttacker ? ` Pahlawan terbaik ${sanitizeForSpeech(boss.topAttacker, 22)} dapat bonus seratus koin!` : '';
    text = `Luar biasa warga! ${boss.name} berhasil dikalahkan! Energi portal naik dua puluh lima persen!${hero}`;
  } else {
    text = `Waduh ${boss.name} keburu kabur nih! Lain kali kita kompak tap layar lebih kencang ya!`;
  }
  return {
    id: `tts-boss-${phase}-${boss.id}-${Date.now()}`,
    text: sanitizeForSpeech(text, MAX_TTS_TEXT_LENGTH),
    speakerLabel: phase === 'win' ? 'MENANG!' : phase === 'start' ? 'BOSS!' : 'Pos Ronda',
    voice: phase === 'lose' ? 'Charon' : 'Fenrir',
    style:
      phase === 'win'
        ? 'Triumphant, ecstatic Indonesian security guard celebrating a huge community victory'
        : phase === 'start'
          ? 'Dramatic, urgent, playful Indonesian neighborhood megaphone boss battle warning'
          : 'Lighthearted, playful Indonesian guard sighing comically as the boss escapes',
    priority: 'high',
    delayMs: 120,
    rate: phase === 'start' ? 1.08 : 1.03,
    pitch: phase === 'win' ? 1.06 : phase === 'start' ? 1.04 : 0.92,
    createdAt: Date.now(),
  };
}

export function normalizeTtsCachePhrase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildTrialAnnouncementTtsItem(
  trial: TrialState,
  phase: 'start' | 'verdict'
): TtsQueueItem {
  const defendant = sanitizeForSpeech(trial.defendantName, 22) || 'warga';
  let text = '';
  if (phase === 'start') {
    text = `Sidang warga dimulai! Terdakwa ${defendant}. Ketik satu untuk push up, dua minum kopi pahit, atau tiga bebasin!`;
  } else {
    const verdictText =
      trial.verdict === 'pushup'
        ? 'push up di depan pos'
        : trial.verdict === 'kopi'
          ? 'minum kopi pahit segelas penuh'
          : 'dibebaskan dengan syarat ucap salam';
    text = `Tok tok tok! Palu diketok! ${defendant} dihukum ${verdictText}!`;
  }
  return {
    id: `tts-trial-${phase}-${trial.id}-${Date.now()}`,
    text: sanitizeForSpeech(text, MAX_TTS_TEXT_LENGTH),
    speakerLabel: phase === 'start' ? 'SIDANG RT' : 'KETOK PALU!',
    voice: 'Fenrir',
    style: 'Funny, dramatic Indonesian neighborhood judge announcing a playful trial live on stream',
    priority: 'high',
    delayMs: 120,
    rate: 1.06,
    pitch: 0.98,
    createdAt: Date.now(),
  };
}

export function buildVendorPassTtsItem(kind: VendorCartKind): TtsQueueItem {
  const isBakso = kind === 'bakso';
  return {
    id: `tts-vendor-${kind}-${Date.now()}`,
    text: isBakso
      ? 'Ting ting! Bakso Malang kuah panas lewat depan pos ronda! Monggo merapat warga!'
      : 'Tek tek! Nasi goreng spesial lewat depan portal! Pedas manis siap bungkus!',
    speakerLabel: isBakso ? 'Abang Bakso' : 'Bang Nasgor',
    voice: 'Puck',
    style: 'Cheerful, iconic Indonesian night street food vendor calling out happily to neighbors',
    priority: 'normal',
    delayMs: 260,
    rate: 1.06,
    pitch: isBakso ? 1.06 : 1.02,
    createdAt: Date.now(),
  };
}

export function buildBatchedLikeTtsItem(names: string[], totalLikes: number): TtsQueueItem | null {
  const uniqueNames = Array.from(
    new Set(names.map((n) => sanitizeForSpeech(n, 24)).filter(Boolean))
  );
  if (uniqueNames.length === 0) return null;

  const summary =
    uniqueNames.length === 1
      ? `Makasih ${uniqueNames[0]} sudah tap layar ${totalLikes} kali! Energi portal makin penuh!`
      : uniqueNames.length === 2
        ? `Makasih ${uniqueNames[0]} dan ${uniqueNames[1]} sudah ramaikan tap layar!`
        : `Makasih ${uniqueNames[0]}, ${uniqueNames[1]}, dan ${uniqueNames.length - 2} warga lainnya sudah tap layar!`;

  return {
    id: `tts-like-batch-${Date.now()}`,
    text: summary,
    speakerLabel: 'Pak Satpam',
    voice: 'Charon',
    style: 'Warm, appreciative Indonesian night guard thanking live viewers cheerfully',
    priority: 'low',
    delayMs: 120,
    rate: 1.03,
    pitch: 0.94,
    createdAt: Date.now(),
  };
}

export function buildTtsItemForEvent(
  event: TikTokGameEvent,
  options: {
    wasSleeping?: boolean;
    now?: number;
    lastLikeTtsAt?: number;
    likeCooldownMs?: number;
    profanityFilter?: boolean;
    rng?: () => number;
  } = {}
): TtsQueueItem | null {
  const now = options.now ?? Date.now();
  const rng = options.rng ?? Math.random;
  const likeCooldownMs = options.likeCooldownMs ?? 12_000;
  const name = formatSpeakerName(event.nickname, event.username);

  if (event.type === 'comment') {
    if (!event.shouldSpawnResident) return null;
    const rawComment = sanitizeForSpeech(event.comment || 'Assalamualaikum pak', 90);
    const comment = options.profanityFilter === false ? rawComment : censorProfanity(rawComment);
    if (!comment) return null;
    const voice = WARGA_VOICES[hashString(event.username || name) % WARGA_VOICES.length];
    const ktpNote =
      event.ktp && event.ktp.isWarning ? ` Waduh, ${event.ktp.guardReply}` : '';
    return {
      id: `tts-${event.id}`,
      text: `${name} bilang: ${comment}.${ktpNote}`.trim(),
      speakerLabel: name,
      voice,
      style: 'Casual, friendly Indonesian neighbor greeting the security guard at night',
      priority: 'low',
      delayMs: 120,
      rate: 1.04,
      pitch: voice === 'Kore' ? 1.12 : 1.02,
      createdAt: now,
    };
  }

  if (event.type === 'like') {
    if (options.wasSleeping) {
      return {
        id: `tts-${event.id}`,
        text: `Eh! Kaget saya! Makasih ${name} sudah tap layar, Pak Satpam langsung melek!`,
        speakerLabel: 'Pak Satpam',
        voice: 'Fenrir',
        style: 'Startled, comedic Indonesian security guard waking up suddenly with warm humor',
        priority: 'high',
        delayMs: 140,
        rate: 1.08,
        pitch: 1.02,
        createdAt: now,
      };
    }

    const lastLike = options.lastLikeTtsAt ?? 0;
    if (now - lastLike < likeCooldownMs) {
      return null;
    }

    const template = pickDeterministic(LIKE_LINES, rng);
    return {
      id: `tts-${event.id}`,
      text: template.replaceAll('{name}', name),
      speakerLabel: 'Pak Satpam',
      voice: 'Charon',
      style: 'Warm, appreciative Indonesian night guard thanking viewers cheerfully',
      priority: 'low',
      delayMs: 160,
      rate: 1.02,
      pitch: 0.94,
      createdAt: now,
    };
  }

  if (event.type === 'gift') {
    const gift = sanitizeForSpeech(event.giftName || 'gift', 28) || 'gift';

    if (event.tier === 'small') {
      if (event.smallEffect === 'coffee') {
        const template = pickDeterministic(COFFEE_LINES, rng);
        return {
          id: `tts-${event.id}`,
          text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
          speakerLabel: 'Pak Satpam',
          voice: 'Charon',
          style: 'Delighted, cozy Indonesian security guard happily sipping hot coffee at night',
          priority: 'normal',
          delayMs: 220,
          rate: 1.0,
          pitch: 0.95,
          createdAt: now,
        };
      }
      const template = pickDeterministic(SLEEP_LINES, rng);
      return {
        id: `tts-${event.id}`,
        text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
        speakerLabel: 'Pak Satpam',
        voice: 'Charon',
        style: 'Sleepy, yawning, funny Indonesian night guard slowly nodding off',
        priority: 'normal',
        delayMs: 420,
        rate: 0.88,
        pitch: 0.86,
        createdAt: now,
      };
    }

    if (event.tier === 'medium') {
      const kind = event.disturbance || 'cats';
      if (kind === 'nasgor') {
        const template = pickDeterministic(NASGOR_LINES, rng);
        return {
          id: `tts-${event.id}`,
          text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
          speakerLabel: 'Bang Nasgor',
          voice: 'Puck',
          style: 'Cheerful, iconic Indonesian street food vendor calling out nasi goreng tek-tek at night',
          priority: 'normal',
          delayMs: 380,
          rate: 1.06,
          pitch: 1.04,
          createdAt: now,
        };
      }
      if (kind === 'pocong') {
        const template = pickDeterministic(POCONG_LINES, rng);
        return {
          id: `tts-${event.id}`,
          text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
          speakerLabel: 'Pos Ronda',
          voice: 'Charon',
          style: 'Spooky-cute, playfully shocked Indonesian narrator reacting to a lost funny ghost',
          priority: 'normal',
          delayMs: 320,
          rate: 0.9,
          pitch: 0.8,
          createdAt: now,
        };
      }
      if (kind === 'maling') {
        const template = pickDeterministic(MALING_LINES, rng);
        return {
          id: `tts-${event.id}`,
          text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
          speakerLabel: 'Pak Satpam',
          voice: 'Fenrir',
          style: 'Playfully frantic Indonesian night guard chasing a funny chicken thief',
          priority: 'normal',
          delayMs: 260,
          rate: 1.12,
          pitch: 1.05,
          createdAt: now,
        };
      }
      if (kind === 'brong') {
        const template = pickDeterministic(BRONG_LINES, rng);
        return {
          id: `tts-${event.id}`,
          text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
          speakerLabel: 'Pak Satpam',
          voice: 'Fenrir',
          style: 'Grumpy-funny Indonesian neighborhood guard complaining about a loud exhaust motorcycle',
          priority: 'normal',
          delayMs: 260,
          rate: 1.08,
          pitch: 1.0,
          createdAt: now,
        };
      }
      const template = pickDeterministic(CATS_LINES, rng);
      return {
        id: `tts-${event.id}`,
        text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
        speakerLabel: 'Pak Satpam',
        voice: 'Fenrir',
        style: 'Exasperated, comedic Indonesian guard yelling playfully at fighting alley cats',
        priority: 'normal',
        delayMs: 300,
        rate: 1.08,
        pitch: 1.05,
        createdAt: now,
      };
    }

    // Large gift: Razia Gabungan
    const template = pickDeterministic(RAZIA_LINES, rng);
    return {
      id: `tts-${event.id}`,
      text: template.replaceAll('{name}', name).replaceAll('{gift}', gift),
      speakerLabel: 'RAZIA!',
      voice: 'Fenrir',
      style: 'Urgent, dramatic, hilarious Indonesian neighborhood patrol megaphone announcement',
      priority: 'high',
      delayMs: 280,
      rate: 1.12,
      pitch: 1.08,
      createdAt: now,
    };
  }

  return null;
}

export function enqueueTtsItem(
  queue: TtsQueueItem[],
  incoming: TtsQueueItem,
  maxPending = 3
): { nextQueue: TtsQueueItem[]; interruptCurrent: boolean } {
  if (incoming.priority === 'high') {
    return {
      nextQueue: [incoming],
      interruptCurrent: true,
    };
  }

  const next = [...queue];
  if (next.length >= maxPending) {
    // Drop oldest low-priority item first so gifts remain heard
    const lowIdx = next.findIndex((item) => item.priority === 'low');
    if (lowIdx >= 0) {
      next.splice(lowIdx, 1);
    } else if (incoming.priority === 'normal') {
      next.shift();
    } else {
      return { nextQueue: next, interruptCurrent: false };
    }
  }

  next.push(incoming);
  return { nextQueue: next, interruptCurrent: false };
}
