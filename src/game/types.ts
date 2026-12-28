export type SecurityStatus = 'Aman' | 'Waspada' | 'Kacau';

export type GuardMood = 'stand' | 'coffee' | 'sleep' | 'checking' | 'alert';

export type GiftTier = 'small' | 'medium' | 'large';

export type SmallGiftEffect = 'sleep' | 'coffee';

export type DisturbanceType = 'cats' | 'nasgor' | 'pocong' | 'maling' | 'brong';

export type WeatherMode = 'clear' | 'rain';

export type VillageTheme = 'normal' | 'agustusan' | 'ramadan' | 'kliwon';

export type GuardUniform = 'satpam' | 'hansip' | 'batik' | 'santai';

export type CameraPreset = 'normal' | 'guard' | 'gate' | 'aerial';

export type ChatCommandKind = 'joget' | 'kopi' | 'senter' | 'pantun';

export type ScenarioPresetKind = 'start_live' | 'hype' | 'sahur' | 'wrap_up';

export type ResidentOutfit = 'ojol' | 'sarung' | 'daster' | 'hoodie' | 'kaos';

export type KtpStatusKind = 'ok' | 'missing' | 'expired' | 'cod' | 'lembur';

export interface KtpInspection {
  kind: KtpStatusKind;
  label: string;
  guardReply: string;
  extraWaitSec: number;
  isWarning: boolean;
}

export type ResidentRankId = 'baru' | 'kos' | 'rt' | 'sultan';

export interface ResidentRankInfo {
  id: ResidentRankId;
  label: string;
  colorClass: string;
}

export interface KtpCardData {
  id: string;
  username: string;
  nickname: string;
  nik: string;
  alamat: string;
  pekerjaan: string;
  statusLabel: string;
  isWarning: boolean;
  visitCount: number;
  isVip: boolean;
  rank?: ResidentRankInfo;
  avatarUrl?: string;
}

export type VendorCartKind = 'nasgor' | 'bakso';

export type TrialVerdict = 'pushup' | 'kopi' | 'bebas';

export interface TrialState {
  id: string;
  defendantName: string;
  offense: string;
  votes: Record<TrialVerdict, number>;
  endsAt: number;
  resolved?: boolean;
  verdict?: TrialVerdict;
}

export type BossKind = 'maling_jumbo' | 'penunggu_pohon';

export interface BossBattleState {
  id: string;
  kind: BossKind;
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  endsAt: number;
  topAttacker: string;
  topDamage: number;
  lastHitAt: number;
  resolved?: boolean;
  won?: boolean;
}

export interface DuetLine {
  speaker: 'satpam' | 'hansip';
  text: string;
}

export interface DuetExchange {
  id: string;
  topic: string;
  lines: [DuetLine, DuetLine];
}

export interface SultanEntry {
  username: string;
  nickname: string;
  coins: number;
  lastGift: string;
  avatarUrl?: string;
}

export interface HallOfFameEntry {
  username: string;
  nickname: string;
  totalCoins: number;
  totalGifts: number;
  badge: string;
  avatarUrl?: string;
}

export interface GiftComboState {
  count: number;
  lastUser: string;
  lastGift: string;
  endsAt: number;
}

export interface EventFeedItem {
  id: string;
  type: 'comment' | 'like' | 'gift' | 'system';
  user: string;
  text: string;
  timestamp: number;
  tier?: GiftTier;
}

export interface TikTokGameEvent {
  id: string;
  source: 'tikfinity' | 'webhook' | 'simulator';
  timestamp: number;
  type: 'comment' | 'like' | 'gift' | 'follow' | 'share' | 'join';
  username: string;
  nickname: string;
  comment?: string;
  likes?: number;
  giftName?: string;
  coins?: number;
  tier?: GiftTier;
  smallEffect?: SmallGiftEffect;
  disturbance?: DisturbanceType;
  shouldSpawnResident?: boolean;
  ktp?: KtpInspection;
  visitCount?: number;
  ktpCard?: KtpCardData;
  isVip?: boolean;
  rank?: ResidentRankInfo;
  avatarUrl?: string;
}

export interface NightRecords {
  bestPassed: number;
  bestLikes: number;
  totalSessions: number;
}

export interface LivePoll {
  id: string;
  question: string;
  optionA: string;
  optionB: string;
  votesA: number;
  votesB: number;
  endsAt: number;
  resolved?: boolean;
  winner?: 'A' | 'B' | 'tie';
}

export interface DawnReport {
  id: string;
  shiftNumber: number;
  totalPassed: number;
  totalLikes: number;
  totalDisturbances: number;
  totalRaids: number;
  topSultan: SultanEntry | null;
  newPassedRecord: boolean;
  newLikesRecord: boolean;
  generatedAt: number;
}

export interface TapWarState {
  id: string;
  targetLabel: string;
  kind: 'maling' | 'pocong';
  progress: number;
  goal: number;
  endsAt: number;
  resolved?: boolean;
  won?: boolean;
}

export interface LiveQuizState {
  id: string;
  question: string;
  hint?: string;
  endsAt: number;
  resolved?: boolean;
  winnerName?: string;
  answerDisplay?: string;
}

export interface LivePresets {
  clockSpeed: 1 | 2 | 4;
  milestoneStep: 25 | 50 | 100;
  defaultWeather: WeatherMode;
  profanityFilter: boolean;
  directorMode: boolean;
  theme: VillageTheme;
  boardMessage: string;
  autoDemo: boolean;
  tickerText: string;
  guardName: string;
  guardUniform: GuardUniform;
  cameraPreset: CameraPreset;
  guardAutoReply: boolean;
  autoDuet: boolean;
  ttsSmartSave: boolean;
}

export type SoundboardEffect =
  | 'kentongan'
  | 'peluit'
  | 'tawa'
  | 'sirine'
  | 'gonggong'
  | 'guntur'
  | 'bedug'
  | 'kokok'
  | 'dehem'
  | 'tingting'
  | 'tektek'
  | 'tepuk';

export interface ServerGameSnapshot {
  nightMinutes: number; // Minutes since 00:00, starts at 23*60 = 1380
  portalEnergy: number; // 0..100
  securityStatus: SecurityStatus;
  weatherMode: WeatherMode;
  blackoutActive: boolean;
  totalPassed: number;
  totalLikes: number;
  totalDisturbances: number;
  totalRaids: number;
  milestoneStep: number;
  nextMilestoneLikes: number;
  spotlightEndsAt: number;
  records: NightRecords;
  presets: LivePresets;
  activePoll: LivePoll | null;
  activeTapWar: TapWarState | null;
  activeQuiz: LiveQuizState | null;
  activeBoss: BossBattleState | null;
  activeTrial: TrialState | null;
  dawnReport: DawnReport | null;
  posLevel: number; // 0..3 visual upgrade level for pos ronda
  giftCombo: GiftComboState | null;
  hallOfFame: HallOfFameEntry[];
  leaderboard: SultanEntry[];
  recentEvents: EventFeedItem[];
  tikfinityConnected: boolean;
  tikfinityReconnecting: boolean;
  tikfinityUrl: string;
  raidEndsAt: number;
  disturbanceEndsAt: number;
  guardSleepEndsAt: number;
  guardCoffeeEndsAt: number;
}

export type ServerWsMessage =
  | { type: 'state:sync'; payload: ServerGameSnapshot }
  | { type: 'tiktok:event'; event: TikTokGameEvent; snapshot: ServerGameSnapshot }
  | {
      type: 'milestone:reached';
      milestone: number;
      triggerUser: string;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'blackout:changed';
      active: boolean;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'poll:updated';
      poll: LivePoll | null;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'tapwar:updated';
      tapWar: TapWarState | null;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'quiz:updated';
      quiz: LiveQuizState | null;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'boss:updated';
      boss: BossBattleState | null;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'duet:play';
      exchange: DuetExchange;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'trial:updated';
      trial: TrialState | null;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'vendor:pass';
      kind: VendorCartKind;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'patrol:spawn';
      triggerUser: string;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'fireworks:burst';
      reason: string;
    }
  | {
      type: 'command:triggered';
      command: ChatCommandKind;
      username: string;
      nickname: string;
      pantun?: string;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'combo:milestone';
      count: number;
      triggerUser: string;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'dawn:report';
      report: DawnReport;
      snapshot: ServerGameSnapshot;
    }
  | {
      type: 'status:tikfinity';
      connected: boolean;
      reconnecting?: boolean;
      url: string;
      message?: string;
    };

export interface ClientSimulatePayload {
  action:
    | 'comment'
    | 'like'
    | 'follow'
    | 'share'
    | 'join'
    | 'gift_small'
    | 'gift_medium'
    | 'gift_large'
    | 'weather'
    | 'set_time'
    | 'blackout'
    | 'poll_start'
    | 'poll_vote'
    | 'poll_end'
    | 'tapwar_tap'
    | 'quiz_start'
    | 'quiz_end'
    | 'boss_start'
    | 'boss_hit'
    | 'boss_end'
    | 'trial_start'
    | 'trial_vote'
    | 'trial_end'
    | 'vendor_pass'
    | 'duet_now'
    | 'patrol'
    | 'fireworks'
    | 'chat_command'
    | 'scenario'
    | 'presets'
    | 'dawn_report'
    | 'dismiss_dawn_report'
    | 'reset';
  username?: string;
  comment?: string;
  smallEffect?: SmallGiftEffect;
  disturbance?: DisturbanceType;
  bossKind?: BossKind;
  bossDamage?: number;
  vendorKind?: VendorCartKind;
  trialVerdict?: TrialVerdict;
  command?: ChatCommandKind;
  scenario?: ScenarioPresetKind;
  weatherMode?: WeatherMode;
  nightMinutes?: number;
  keepLeaderboard?: boolean;
  blackout?: boolean;
  vote?: 'A' | 'B';
  pollQuestion?: string;
  pollOptionA?: string;
  pollOptionB?: string;
  presets?: Partial<LivePresets>;
}
