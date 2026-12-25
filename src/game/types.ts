export type SecurityStatus = 'Aman' | 'Waspada' | 'Kacau';

export type GuardMood = 'stand' | 'coffee' | 'sleep' | 'checking' | 'alert';

export type GiftTier = 'small' | 'medium' | 'large';

export type SmallGiftEffect = 'sleep' | 'coffee';

export type DisturbanceType = 'cats' | 'nasgor' | 'pocong' | 'maling' | 'brong';

export type WeatherMode = 'clear' | 'rain';

export type ResidentOutfit = 'ojol' | 'sarung' | 'daster' | 'hoodie' | 'kaos';

export type KtpStatusKind = 'ok' | 'missing' | 'expired' | 'cod' | 'lembur';

export interface KtpInspection {
  kind: KtpStatusKind;
  label: string;
  guardReply: string;
  extraWaitSec: number;
  isWarning: boolean;
}

export interface SultanEntry {
  username: string;
  nickname: string;
  coins: number;
  lastGift: string;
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
  type: 'comment' | 'like' | 'gift';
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
}

export interface NightRecords {
  bestPassed: number;
  bestLikes: number;
  totalSessions: number;
}

export interface ServerGameSnapshot {
  nightMinutes: number; // Minutes since 00:00, starts at 23*60 = 1380
  portalEnergy: number; // 0..100
  securityStatus: SecurityStatus;
  weatherMode: WeatherMode;
  totalPassed: number;
  totalLikes: number;
  milestoneStep: number;
  nextMilestoneLikes: number;
  spotlightEndsAt: number;
  records: NightRecords;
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
    | 'gift_small'
    | 'gift_medium'
    | 'gift_large'
    | 'weather'
    | 'set_time'
    | 'reset';
  username?: string;
  comment?: string;
  smallEffect?: SmallGiftEffect;
  disturbance?: DisturbanceType;
  weatherMode?: WeatherMode;
  nightMinutes?: number;
  keepLeaderboard?: boolean;
}
