import {
  buildBatchedLikeTtsItem,
  buildBlackoutTtsItem,
  buildBossAnnouncementTtsItem,
  buildComboTtsItem,
  buildCommandTtsItem,
  buildDawnReportTtsItem,
  buildDuetLineTtsItem,
  buildGuardReplyTtsItem,
  buildManualTtsItem,
  buildMilestoneTtsItem,
  buildPatrolTtsItem,
  buildPollResultTtsItem,
  buildQuizResultTtsItem,
  buildSocialWelcomeTtsItem,
  buildTapWarResultTtsItem,
  buildTestTtsItem,
  buildTrialAnnouncementTtsItem,
  buildTtsItemForEvent,
  buildVendorPassTtsItem,
  enqueueTtsItem,
  type TtsEngineMode,
  type TtsQueueItem,
  type TtsVoice,
} from './ttsScripts';
import { soundEngine } from './sound';
import type {
  BossBattleState,
  ChatCommandKind,
  DawnReport,
  DuetExchange,
  LivePoll,
  LiveQuizState,
  TapWarState,
  TikTokGameEvent,
  TrialState,
  VendorCartKind,
} from './types';

export interface TtsStatusSnapshot {
  enabled: boolean;
  mode: TtsEngineMode;
  status: 'idle' | 'loading' | 'speaking' | 'error';
  speakerLabel: string;
  currentText: string;
  queueCount: number;
  errorMessage: string;
  fallbackNotice: string;
}

type StatusListener = (snapshot: TtsStatusSnapshot) => void;

const MAX_CLIENT_CACHE = 40;
const MODE_STORAGE_KEY = 'pos_ronda_tts_mode';

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function readStoredMode(): TtsEngineMode {
  if (typeof window === 'undefined') return 'gemini';
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
    return raw === 'browser' ? 'browser' : 'gemini';
  } catch {
    return 'gemini';
  }
}

class RondaTtsEngine {
  private enabled = true;
  private muted = false;
  private profanityFilter = true;
  private smartSave = true;
  private mode: TtsEngineMode = readStoredMode();
  private queue: TtsQueueItem[] = [];
  private processing = false;
  private status: TtsStatusSnapshot['status'] = 'idle';
  private speakerLabel = '';
  private currentText = '';
  private errorMessage = '';
  private fallbackNotice = '';
  private geminiCooldownUntil = 0;
  private lastLikeTtsAt = 0;
  private pendingLikeNames: string[] = [];
  private pendingLikeTotal = 0;
  private likeBatchTimer: number | null = null;

  private audioCtx: AudioContext | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeAbort: AbortController | null = null;
  private delayTimer: number | null = null;
  private wavCache = new Map<string, { bytes: Uint8Array; mimeType: string; blobUrl: string }>();
  private listeners = new Set<StatusListener>();
  private speechGeneration = 0;

  subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): TtsStatusSnapshot {
    return {
      enabled: this.enabled,
      mode: this.mode,
      status: this.status,
      speakerLabel: this.speakerLabel,
      currentText: this.currentText,
      queueCount: this.queue.length,
      errorMessage: this.errorMessage,
      fallbackNotice: this.fallbackNotice,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.audioCtx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
    } catch {
      // ignore AudioContext unlock failure
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // ignore speechSynthesis unlock failure
      }
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) {
      this.unlock();
    } else {
      this.clearLikeBatch();
      this.stop();
      this.errorMessage = '';
    }
    this.emit();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.clearLikeBatch();
      this.stop();
    } else {
      this.unlock();
    }
    this.emit();
  }

  setMode(mode: TtsEngineMode): void {
    const changed = this.mode !== mode;
    this.mode = mode;
    this.errorMessage = '';
    if (mode === 'gemini') {
      this.geminiCooldownUntil = 0;
      this.fallbackNotice = '';
    } else {
      this.fallbackNotice = '';
    }
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
    if (changed) {
      this.stop();
    } else {
      this.emit();
    }
  }

  getMode(): TtsEngineMode {
    return this.mode;
  }

  setProfanityFilter(enabled: boolean): void {
    this.profanityFilter = enabled;
  }

  setSmartSave(enabled: boolean): void {
    this.smartSave = enabled;
  }

  private playReactionCueForItem(item: TtsQueueItem): void {
    if (this.muted || !this.enabled) return;
    const lbl = item.speakerLabel.toLowerCase();
    if (lbl.includes('bakso')) soundEngine.playTingTing();
    else if (lbl.includes('nasgor')) soundEngine.playTekTek();
    else if (lbl.includes('sidang') || lbl.includes('palu')) soundEngine.playKentonganHit(0.92);
    else if (lbl.includes('boss') || lbl.includes('razia')) soundEngine.playWhistle();
    else if (lbl.includes('menang') || lbl.includes('combo') || lbl.includes('milestone')) {
      soundEngine.playApplause();
    } else if (lbl.includes('hansip')) {
      soundEngine.playLaugh();
    } else {
      soundEngine.playClearThroat();
    }
  }

  private cancelCurrentPlayback(): void {
    this.speechGeneration += 1;
    if (this.delayTimer !== null) {
      window.clearTimeout(this.delayTimer);
      this.delayTimer = null;
    }
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore stop errors
      }
      this.activeBufferSource = null;
    }
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore stop errors
      }
      this.activeAudio = null;
    }
    this.activeUtterance = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) {
          synth.cancel();
        }
      } catch {
        // ignore synth errors
      }
    }
    this.processing = false;
  }

  skipCurrent(): void {
    this.cancelCurrentPlayback();
    if (this.queue.length > 0 && this.enabled && !this.muted) {
      void this.drainQueue();
      return;
    }
    if (this.status !== 'error') {
      this.status = 'idle';
      this.speakerLabel = '';
      this.currentText = '';
    }
    this.emit();
  }

  stop(): void {
    this.queue = [];
    this.cancelCurrentPlayback();
    if (this.status !== 'error') {
      this.status = 'idle';
      this.speakerLabel = '';
      this.currentText = '';
    }
    this.emit();
  }

  clearError(): void {
    if (this.status === 'error' || this.errorMessage) {
      this.errorMessage = '';
      if (!this.processing) {
        this.status = 'idle';
      }
      this.emit();
    }
  }

  private clearLikeBatch(): void {
    if (this.likeBatchTimer !== null) {
      window.clearTimeout(this.likeBatchTimer);
      this.likeBatchTimer = null;
    }
    this.pendingLikeNames = [];
    this.pendingLikeTotal = 0;
  }

  private scheduleLikeBatch(event: TikTokGameEvent): void {
    const label = event.nickname || event.username || 'warga';
    this.pendingLikeNames.push(label);
    this.pendingLikeTotal += Math.max(1, event.likes ?? 1);
    if (this.likeBatchTimer !== null) return;
    this.likeBatchTimer = window.setTimeout(() => {
      this.likeBatchTimer = null;
      const names = this.pendingLikeNames.splice(0);
      const total = this.pendingLikeTotal;
      this.pendingLikeTotal = 0;
      if (!this.enabled || this.muted || names.length === 0) return;
      const batched = buildBatchedLikeTtsItem(names, total);
      if (!batched) return;
      this.lastLikeTtsAt = Date.now();
      this.enqueue(batched);
    }, 3500);
  }

  speakMilestone(milestone: number, triggerUser: string): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.clearLikeBatch();
    const item = buildMilestoneTtsItem(milestone, triggerUser);
    this.enqueue(item);
  }

  speakBlackout(active: boolean): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildBlackoutTtsItem(active));
  }

  speakPollResult(poll: LivePoll): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildPollResultTtsItem(poll));
  }

  speakDawnReport(report: DawnReport): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildDawnReportTtsItem(report));
  }

  speakTapWarResult(tapWar: TapWarState): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildTapWarResultTtsItem(tapWar));
  }

  speakQuizResult(quiz: LiveQuizState): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildQuizResultTtsItem(quiz));
  }

  speakPatrol(triggerUser: string): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildPatrolTtsItem(triggerUser));
  }

  speakCommand(command: ChatCommandKind, nickname: string, pantun?: string): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildCommandTtsItem(command, nickname, pantun));
  }

  speakCombo(count: number, triggerUser: string): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildComboTtsItem(count, triggerUser));
  }

  speakGuardReply(
    replyText: string,
    guardName = 'Pak Satpam',
    targetNickname = 'warga',
    isVip = false
  ): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    const item = buildGuardReplyTtsItem(replyText, guardName, targetNickname, isVip);
    if (!item) return;
    this.enqueue(item);
  }

  speakDuetExchange(exchange: DuetExchange, guardName = 'Pak Satpam'): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    for (const line of exchange.lines) {
      const item = buildDuetLineTtsItem(line, guardName, exchange.id);
      if (item) this.enqueue(item);
    }
  }

  speakSocialWelcome(
    type: 'follow' | 'share' | 'join',
    nickname: string,
    guardName = 'Pak Satpam',
    visitCount = 1
  ): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    const item = buildSocialWelcomeTtsItem(type, nickname, guardName, visitCount);
    if (!item) return;
    this.enqueue(item);
  }

  speakBossAnnouncement(boss: BossBattleState, phase: 'start' | 'win' | 'lose'): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildBossAnnouncementTtsItem(boss, phase));
  }

  speakTrialAnnouncement(trial: TrialState, phase: 'start' | 'verdict'): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildTrialAnnouncementTtsItem(trial, phase));
  }

  speakVendorPass(kind: VendorCartKind): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    this.enqueue(buildVendorPassTtsItem(kind));
  }

  handleEvent(event: TikTokGameEvent, options: { wasSleeping?: boolean } = {}): void {
    if (!this.enabled || this.muted || typeof window === 'undefined') return;
    const now = Date.now();

    // Smart like-burst batching for non-waking taps so rapid taps never spam or get dropped
    if (event.type === 'like' && !options.wasSleeping) {
      this.scheduleLikeBatch(event);
      return;
    }

    const item = buildTtsItemForEvent(event, {
      wasSleeping: options.wasSleeping,
      now,
      lastLikeTtsAt: this.lastLikeTtsAt,
      profanityFilter: this.profanityFilter,
    });
    if (!item) return;
    this.enqueue(item);
  }

  speakManual(text: string, voice: TtsVoice = 'Charon'): boolean {
    if (typeof window === 'undefined') return false;
    this.unlock();
    if (!this.enabled) {
      this.enabled = true;
    }
    if (this.muted) {
      this.errorMessage = 'Suara sedang dibisukan. Nyalakan mute [M] untuk mendengar TTS.';
      this.status = 'error';
      this.emit();
      return false;
    }
    const item = buildManualTtsItem(text, voice);
    if (!item) return false;
    this.enqueue(item);
    return true;
  }

  speakTest(voice: TtsVoice = 'Charon'): void {
    if (typeof window === 'undefined') return;
    this.unlock();
    if (!this.enabled) {
      this.enabled = true;
    }
    if (this.muted) {
      this.errorMessage = 'Suara sedang dibisukan. Nyalakan mute [M] untuk mendengar TTS.';
      this.status = 'error';
      this.emit();
      return;
    }
    const item = buildTestTtsItem(voice);
    this.enqueue(item);
  }

  private enqueue(item: TtsQueueItem): void {
    const { nextQueue, interruptCurrent } = enqueueTtsItem(this.queue, item, 3);
    if (interruptCurrent) {
      this.stop();
    }
    this.queue = nextQueue;
    this.emit();
    if (!this.processing) {
      void this.drainQueue();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.processing) return;
    const myGen = this.speechGeneration;
    this.processing = true;

    while (this.queue.length > 0 && myGen === this.speechGeneration) {
      if (!this.enabled || this.muted) {
        this.queue = [];
        break;
      }

      const item = this.queue.shift()!;
      this.errorMessage = '';
      this.speakerLabel = item.speakerLabel;
      this.currentText = item.text;
      this.emit();

      if (item.delayMs > 0) {
        await this.sleep(item.delayMs);
        if (myGen !== this.speechGeneration || !this.enabled || this.muted) break;
      }

      if (this.mode === 'browser' || Date.now() < this.geminiCooldownUntil) {
        await this.speakViaBrowser(item, myGen);
      } else {
        await this.speakViaGemini(item, myGen);
      }
    }

    if (myGen === this.speechGeneration) {
      this.processing = false;
      if (this.status !== 'error') {
        this.status = 'idle';
        this.speakerLabel = '';
        this.currentText = '';
      }
      this.emit();
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.delayTimer = window.setTimeout(() => {
        this.delayTimer = null;
        resolve();
      }, ms);
    });
  }

  private async playWavViaAudioContext(bytes: Uint8Array, gen: number): Promise<boolean> {
    if (!this.audioCtx) return false;
    try {
      if (this.audioCtx.state === 'suspended') {
        await this.audioCtx.resume();
      }
      if (this.audioCtx.state !== 'running') return false;

      // Copy into an independent ArrayBuffer because decodeAudioData detaches the buffer
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const audioBuffer = await this.audioCtx.decodeAudioData(copy.buffer);
      if (gen !== this.speechGeneration || !this.audioCtx) return true;

      await new Promise<void>((resolve) => {
        const ctx = this.audioCtx!;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = 0.96;
        source.buffer = audioBuffer;
        source.connect(gain);
        gain.connect(ctx.destination);
        this.activeBufferSource = source;

        let doneCalled = false;
        const finish = () => {
          if (doneCalled) return;
          doneCalled = true;
          if (this.activeBufferSource === source) {
            this.activeBufferSource = null;
          }
          resolve();
        };

        source.onended = finish;
        source.start(0);
      });
      return true;
    } catch {
      return false;
    }
  }

  private async playWavViaHtmlAudio(blobUrl: string, gen: number): Promise<'ok' | 'autoplay' | 'error'> {
    return new Promise((resolve) => {
      const audio = new Audio(blobUrl);
      audio.volume = 0.96;
      this.activeAudio = audio;

      let settled = false;
      const finish = (outcome: 'ok' | 'autoplay' | 'error') => {
        if (settled) return;
        settled = true;
        if (this.activeAudio === audio) {
          this.activeAudio = null;
        }
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onErr);
        resolve(outcome);
      };

      const onEnded = () => finish('ok');
      const onErr = () => finish('error');

      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onErr);

      audio.play().catch((err: unknown) => {
        if (gen !== this.speechGeneration) {
          finish('ok');
          return;
        }
        const isAutoplay = err instanceof DOMException && err.name === 'NotAllowedError';
        finish(isAutoplay ? 'autoplay' : 'error');
      });
    });
  }

  private async speakViaGemini(item: TtsQueueItem, gen: number): Promise<void> {
    const cacheKey = `${item.voice}::${item.style}::${item.text}`;
    let entry = this.wavCache.get(cacheKey);

    if (!entry) {
      this.status = 'loading';
      this.emit();

      const controller = new AbortController();
      this.activeAbort = controller;

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: item.text,
            voice: item.voice,
            style: item.style,
            priority: item.priority,
            smartSave: this.smartSave,
          }),
          signal: controller.signal,
        });

        const payload = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          audio?: string;
          mimeType?: string;
          fallback?: string;
          code?: string;
          error?: string;
        };

        if (gen !== this.speechGeneration) return;

        if (!res.ok || !payload.ok || !payload.audio) {
          const isQuotaOrKey =
            res.status === 429 ||
            res.status === 503 ||
            res.status === 403 ||
            payload.code === 'QUOTA_EXCEEDED' ||
            payload.code === 'NO_KEY' ||
            payload.code === 'INVALID_KEY';
          this.geminiCooldownUntil = Date.now() + (payload.code === 'SMART_SAVE' ? 0 : isQuotaOrKey ? 5 * 60_000 : 30_000);
          this.fallbackNotice =
            payload.code === 'SMART_SAVE'
              ? 'Mode Hemat Kuota — memakai suara Browser / efek reaksi'
              : payload.code === 'QUOTA_EXCEEDED' || res.status === 429
                ? 'Kuota Gemini AI penuh — otomatis pakai suara Browser'
                : 'Gemini TTS tidak tersedia — otomatis pakai suara Browser';
          await this.speakViaBrowser(item, gen);
          return;
        }

        const bytes = base64ToUint8Array(payload.audio);
        const mimeType = payload.mimeType || 'audio/wav';
        const copyForBlob = new Uint8Array(bytes.byteLength);
        copyForBlob.set(bytes);
        const blobUrl = URL.createObjectURL(new Blob([copyForBlob], { type: mimeType }));
        entry = { bytes, mimeType, blobUrl };
        this.wavCache.set(cacheKey, entry);
        if (this.wavCache.size > MAX_CLIENT_CACHE) {
          const oldest = this.wavCache.entries().next().value;
          if (oldest) {
            URL.revokeObjectURL(oldest[1].blobUrl);
            this.wavCache.delete(oldest[0]);
          }
        }
      } catch (err: unknown) {
        if (gen !== this.speechGeneration) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        this.geminiCooldownUntil = Date.now() + 30_000;
        this.fallbackNotice = 'Koneksi /api/tts gagal — otomatis pakai suara Browser';
        await this.speakViaBrowser(item, gen);
        return;
      } finally {
        if (this.activeAbort === controller) {
          this.activeAbort = null;
        }
      }
    }

    if (gen !== this.speechGeneration || !entry) return;

    this.fallbackNotice = '';
    this.status = 'speaking';
    this.emit();

    const playedViaCtx = await this.playWavViaAudioContext(entry.bytes, gen);
    if (playedViaCtx || gen !== this.speechGeneration) return;

    const htmlOutcome = await this.playWavViaHtmlAudio(entry.blobUrl, gen);
    if (htmlOutcome === 'ok' || gen !== this.speechGeneration) return;

    if (htmlOutcome === 'autoplay') {
      this.status = 'error';
      this.errorMessage = 'Klik layar dulu agar browser mengizinkan pemutaran suara.';
      this.emit();
      return;
    }

    // Last resort if browser rejected WAV codec
    await this.speakViaBrowser(item, gen);
  }

  private async waitForVoices(timeoutMs = 350): Promise<SpeechSynthesisVoice[]> {
    const synth = window.speechSynthesis;
    const current = synth.getVoices();
    if (current.length > 0) return current;

    return new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        synth.removeEventListener?.('voiceschanged', onChanged);
        resolve(synth.getVoices());
      };
      const onChanged = () => finish();
      synth.addEventListener?.('voiceschanged', onChanged);
      window.setTimeout(finish, timeoutMs);
    });
  }

  private async speakViaBrowser(item: TtsQueueItem, gen: number): Promise<void> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.status = 'error';
      this.errorMessage = 'Browser ini tidak mendukung Web Speech API.';
      this.emit();
      return;
    }

    const synth = window.speechSynthesis;
    const voices = await this.waitForVoices(350);
    if (gen !== this.speechGeneration) return;

    // Chrome bug: calling cancel() synchronously right before speak() swallows the new utterance
    if (synth.speaking || synth.pending) {
      try {
        synth.cancel();
      } catch {
        // ignore cancel errors
      }
      await this.sleep(60);
      if (gen !== this.speechGeneration) return;
    }

    this.status = 'speaking';
    this.emit();

    await new Promise<void>((resolve) => {
      const utter = new SpeechSynthesisUtterance(item.text);
      this.activeUtterance = utter;
      utter.lang = 'id-ID';
      utter.rate = item.rate;
      utter.pitch = item.pitch;
      utter.volume = 1;

      const idVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
        voices.find((v) => /indonesia/i.test(v.name));
      if (idVoice) {
        utter.voice = idVoice;
      } else if (voices.length > 0) {
        const defaultVoice = voices.find((v) => v.default) || voices[0];
        if (defaultVoice) utter.voice = defaultVoice;
      }

      let settled = false;
      let started = false;

      // Chrome pauses long utterances after ~14s unless nudged with resume()
      const keepAlive = window.setInterval(() => {
        if (synth.speaking && synth.paused) {
          synth.resume();
        }
      }, 3500);

      const quotaHint = /kuota/i.test(this.fallbackNotice)
        ? 'Kuota Gemini TTS gratis (10x/hari) sedang habis & '
        : '';

      // Detect environments (e.g. headless Linux) where speechSynthesis has no voice engine
      const startWatchdog = window.setTimeout(
        () => {
          if (!settled && !started && !synth.speaking) {
            if (gen === this.speechGeneration) {
              this.status = 'error';
              this.errorMessage =
                voices.length === 0
                  ? `${quotaHint}browser tanpa suara Web Speech (pakai efek reaksi lokal).`
                  : `${quotaHint}suara browser terblokir. Klik layar lalu tekan Tes Suara.`;
              this.playReactionCueForItem(item);
              this.emit();
            }
            try {
              synth.cancel();
            } catch {
              // ignore
            }
            done();
          }
        },
        voices.length === 0 ? 1200 : 2500
      );

      const safetyTimer = window.setTimeout(() => {
        done();
      }, 12_000);

      const done = () => {
        if (settled) return;
        settled = true;
        window.clearInterval(keepAlive);
        window.clearTimeout(startWatchdog);
        window.clearTimeout(safetyTimer);
        if (this.activeUtterance === utter) {
          this.activeUtterance = null;
        }
        resolve();
      };

      utter.onstart = () => {
        started = true;
        window.clearTimeout(startWatchdog);
      };
      utter.onend = done;
      utter.onerror = (ev) => {
        const errCode = (ev as SpeechSynthesisErrorEvent).error;
        if (errCode !== 'interrupted' && errCode !== 'canceled' && gen === this.speechGeneration) {
          this.status = 'error';
          this.errorMessage = `${quotaHint}suara Web Speech gagal (${errCode || 'tidak tersedia'}) — memutar efek reaksi.`;
          this.playReactionCueForItem(item);
          this.emit();
        }
        done();
      };

      try {
        if (synth.paused) {
          synth.resume();
        }
        synth.speak(utter);
      } catch {
        done();
      }
    });
  }

  dispose(): void {
    this.clearLikeBatch();
    this.stop();
    for (const entry of this.wavCache.values()) {
      URL.revokeObjectURL(entry.blobUrl);
    }
    this.wavCache.clear();
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}

export const ttsEngine = new RondaTtsEngine();
