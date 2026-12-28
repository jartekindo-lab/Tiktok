import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addEventIdIfNew,
  advanceNightClock,
  applyBossDamage,
  applyLikeEnergy,
  buildGuardCommentReply,
  censorProfanity,
  classifyGiftTier,
  computePosLevel,
  computeSocialWelcomeLine,
  computeTimeOfDayPalette,
  createBossBattle,
  createPoll,
  createTapWar,
  createTrial,
  drainEnergy,
  formatNightClock,
  generateFunnyKtp,
  isDawnRoosterWindow,
  matchesBossAttackKeyword,
  matchesCatchKeyword,
  matchesQuizAnswer,
  matchesSpawnKeyword,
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
  QUIZ_BANK,
  resolveBubbleStacks,
  resolveHallOfFameBadge,
  resolveLikeMilestone,
  resolvePollWinner,
  resolveResidentRank,
  resolveSecurityStatus,
  resolveTrialVerdict,
  SCENARIO_CONFIGS,
  updateHallOfFame,
  updateLeaderboard,
} from './rules';

test('matchesSpawnKeyword detects Indonesian greeting and gate keywords', () => {
  assert.equal(matchesSpawnKeyword('Assalamualaikum pak satpam!'), true);
  assert.equal(matchesSpawnKeyword('punten lewat pak mau pulang'), true);
  assert.equal(matchesSpawnKeyword('Permisi, buka portal dong'), true);
  assert.equal(matchesSpawnKeyword('keren banget bang'), false);
  assert.equal(matchesSpawnKeyword('   '), false);
});

test('classifyGiftTier maps coin ranges accurately', () => {
  assert.equal(classifyGiftTier(1), 'small');
  assert.equal(classifyGiftTier(10), 'small');
  assert.equal(classifyGiftTier(11), 'medium');
  assert.equal(classifyGiftTier(99), 'medium');
  assert.equal(classifyGiftTier(100), 'large');
  assert.equal(classifyGiftTier(2999), 'large');
});

test('pickRandomDisturbance selects among all 5 disturbances', () => {
  assert.equal(pickRandomDisturbance(() => 0.05), 'cats');
  assert.equal(pickRandomDisturbance(() => 0.25), 'nasgor');
  assert.equal(pickRandomDisturbance(() => 0.5), 'pocong');
  assert.equal(pickRandomDisturbance(() => 0.7), 'maling');
  assert.equal(pickRandomDisturbance(() => 0.95), 'brong');
});

test('pickKtpInspection returns valid and warning statuses', () => {
  const ok = pickKtpInspection(() => 0.05);
  assert.equal(ok.isWarning, false);
  assert.ok(ok.label.length > 0);
  const missing = pickKtpInspection(() => 0.7);
  assert.equal(missing.kind, 'missing');
  assert.equal(missing.isWarning, true);
});

test('resolveLikeMilestone detects milestone crossings accurately', () => {
  const noCross = resolveLikeMilestone(10, 40, 50);
  assert.equal(noCross.crossed, false);
  assert.equal(noCross.nextMilestoneLikes, 50);

  const crossed = resolveLikeMilestone(44, 52, 50);
  assert.equal(crossed.crossed, true);
  assert.equal(crossed.milestone, 50);
  assert.equal(crossed.nextMilestoneLikes, 100);
});

test('computeTimeOfDayPalette smoothly transitions midnight -> mist -> dawn', () => {
  const midnight = computeTimeOfDayPalette(23 * 60);
  const mist = computeTimeOfDayPalette(2 * 60 + 30);
  const dawn = computeTimeOfDayPalette(4 * 60 + 50);
  assert.equal(midnight.phase, 'midnight');
  assert.equal(mist.phase, 'mist');
  assert.equal(dawn.phase, 'dawn');
  assert.ok(dawn.starAlpha < midnight.starAlpha);
  assert.ok(dawn.horizon[0] > midnight.horizon[0]);
});

test('energy math clamps cleanly between 0 and 100', () => {
  assert.equal(applyLikeEnergy(95, 10), 100);
  assert.equal(applyLikeEnergy(40, 2), 47);
  assert.equal(drainEnergy(2, 10, false), 2);
  assert.equal(drainEnergy(35, 60, false), 32);
  assert.ok(drainEnergy(50, 2, true) > drainEnergy(50, 2, false));
});

test('night clock formats and loops from 23:00 through 05:00', () => {
  assert.equal(formatNightClock(23 * 60), '23:00');
  assert.equal(formatNightClock(24 * 60 + 5), '00:05');
  assert.equal(formatNightClock(advanceNightClock(23 * 60 + 55, 10)), '00:05');
  assert.equal(formatNightClock(advanceNightClock(4 * 60 + 50, 20)), '23:10');
});

test('updateLeaderboard merges duplicate users, sorts desc, and caps length', () => {
  let board = updateLeaderboard([], 'budi', 'Budi', 10, 'Mawar', 3);
  board = updateLeaderboard(board, 'siti', 'Siti', 50, 'Donat', 3);
  board = updateLeaderboard(board, 'budi', 'Budi Ojol', 100, 'Topi', 3);
  board = updateLeaderboard(board, 'dika', 'Dika', 20, 'Kopi', 3);
  board = updateLeaderboard(board, 'nina', 'Nina', 5, 'Mawar', 3);

  assert.equal(board.length, 3);
  assert.equal(board[0].username, 'budi');
  assert.equal(board[0].coins, 110);
  assert.equal(board[1].username, 'siti');
  assert.equal(board[2].username, 'dika');
});

test('resolveSecurityStatus honors Kacau > Waspada > Aman precedence', () => {
  const now = 10_000;
  assert.equal(
    resolveSecurityStatus({
      now,
      raidEndsAt: now + 5000,
      disturbanceEndsAt: now + 2000,
      guardSleepEndsAt: now + 2000,
      portalEnergy: 90,
    }),
    'Kacau'
  );
  assert.equal(
    resolveSecurityStatus({
      now,
      raidEndsAt: 0,
      disturbanceEndsAt: now + 3000,
      guardSleepEndsAt: 0,
      portalEnergy: 90,
    }),
    'Waspada'
  );
  assert.equal(
    resolveSecurityStatus({
      now,
      raidEndsAt: 0,
      disturbanceEndsAt: 0,
      guardSleepEndsAt: 0,
      portalEnergy: 20,
    }),
    'Waspada'
  );
  assert.equal(
    resolveSecurityStatus({
      now,
      raidEndsAt: 0,
      disturbanceEndsAt: 0,
      guardSleepEndsAt: 0,
      portalEnergy: 75,
    }),
    'Aman'
  );
});

test('addEventIdIfNew prevents duplicate event processing', () => {
  const seen = new Set<string>();
  assert.equal(addEventIdIfNew(seen, 'evt-1', 2), true);
  assert.equal(addEventIdIfNew(seen, 'evt-1', 2), false);
  assert.equal(addEventIdIfNew(seen, 'evt-2', 2), true);
  assert.equal(addEventIdIfNew(seen, 'evt-3', 2), true);
  assert.equal(seen.size, 2);
});

test('normalizeIncomingTikFinityPayload parses TikFinity chat, like, and gift payloads', () => {
  const chat = normalizeIncomingTikFinityPayload(
    { event: 'chat', data: { uniqueId: '@andi_kos', comment: 'assalamualaikum pak' } },
    'tikfinity',
    1000,
    () => 0.1
  );
  assert.equal(chat?.type, 'comment');
  assert.equal(chat?.username, 'andi_kos');
  assert.equal(chat?.shouldSpawnResident, true);
  assert.ok(chat?.ktp);

  const gift = normalizeIncomingTikFinityPayload(
    {
      event: 'gift',
      data: { uniqueId: 'sultan99', giftName: 'Singa', diamondCount: 500, repeatCount: 1 },
    },
    'tikfinity',
    2000,
    () => 0.5
  );
  assert.equal(gift?.type, 'gift');
  assert.equal(gift?.tier, 'large');
  assert.equal(gift?.coins, 500);

  const pendingStreak = normalizeIncomingTikFinityPayload(
    {
      event: 'gift',
      data: { uniqueId: 'sultan99', giftName: 'Mawar', diamondCount: 1, giftType: 1, repeatEnd: false },
    },
    'tikfinity',
    3000
  );
  assert.equal(pendingStreak, null);
});

test('censorProfanity masks Indonesian bad words cleanly', () => {
  assert.equal(censorProfanity('Halo pak, jangan kampret ya'), 'Halo pak, jangan k****** ya');
  assert.equal(censorProfanity('Assalamualaikum pak satpam'), 'Assalamualaikum pak satpam');
});

test('parsePollVote and poll lifecycle resolve winners correctly', () => {
  assert.equal(parsePollVote('1'), 'A');
  assert.equal(parsePollVote('#1 boleh masuk'), 'A');
  assert.equal(parsePollVote('2'), 'B');
  assert.equal(parsePollVote('suruh pulang'), null);
  assert.equal(parsePollVote('pulang'), 'B');

  const poll = createPoll('Warga boleh masuk?', 'Masuk', 'Pulang', 1000, 10000);
  assert.equal(resolvePollWinner(poll), 'tie');
  poll.votesA = 7;
  poll.votesB = 3;
  assert.equal(resolvePollWinner(poll), 'A');
});

test('resolveBubbleStacks shifts colliding lower-priority bubbles upward', () => {
  const placed = resolveBubbleStacks(
    [
      { id: 'disturb', x: 200, y: 400, width: 140, height: 26, priority: 2 },
      { id: 'resident', x: 210, y: 404, width: 140, height: 24, priority: 1 },
    ],
    6,
    120
  );
  const dY = placed.get('disturb')!;
  const rY = placed.get('resident')!;
  assert.equal(dY, 400);
  assert.ok(rY <= dY - 26 - 6, `Expected resident bubble above disturbance (${rY} <= ${dY - 32})`);
});

test('quiz bank, answer matching, and exclusion work reliably', () => {
  assert.ok(QUIZ_BANK.length >= 8);
  const first = pickQuizQuestion(undefined, () => 0);
  assert.equal(first.id, QUIZ_BANK[0].id);
  const next = pickQuizQuestion(first.id, () => 0);
  assert.notEqual(next.id, first.id);

  assert.equal(matchesQuizAnswer('Jawabannya ' + first.answerDisplay + '!', first.keywords), true);
  assert.equal(matchesQuizAnswer('gak tau deh pak', first.keywords), false);
});

test('matchesCatchKeyword and createTapWar support viewer chase mini-game', () => {
  assert.equal(matchesCatchKeyword('TANGKAP malingnya pak!'), true);
  assert.equal(matchesCatchKeyword('ayo kejar terus'), true);
  assert.equal(matchesCatchKeyword('sergap bang hansip'), true);
  assert.equal(matchesCatchKeyword('makan nasi goreng dulu'), false);

  const war = createTapWar('maling', 1000, 10, 10_000);
  assert.equal(war.kind, 'maling');
  assert.equal(war.goal, 10);
  assert.equal(war.progress, 0);
  assert.equal(war.endsAt, 11_000);
  assert.equal(war.resolved, false);
  assert.match(war.targetLabel, /Maling/i);
});

test('isDawnRoosterWindow detects 04:30 through 05:05 accurately', () => {
  assert.equal(isDawnRoosterWindow(23 * 60), false);
  assert.equal(isDawnRoosterWindow(4 * 60 + 29), false);
  assert.equal(isDawnRoosterWindow(4 * 60 + 30), true);
  assert.equal(isDawnRoosterWindow(5 * 60), true);
  assert.equal(isDawnRoosterWindow(5 * 60 + 6), false);
});

test('parseChatCommand and pickPantun handle viewer slash/bang commands', () => {
  assert.equal(parseChatCommand('!joget'), 'joget');
  assert.equal(parseChatCommand('!KOPI panas'), 'kopi');
  assert.equal(parseChatCommand('!senter'), 'senter');
  assert.equal(parseChatCommand('!pantun dong'), 'pantun');
  assert.equal(parseChatCommand('halo pak'), null);
  assert.ok(pickPantun(() => 0).length > 10);
});

test('hall of fame merging, badge tiers, pos level, gift combos, and scenarios work accurately', () => {
  assert.equal(resolveHallOfFameBadge(20), 'Warga Teladan');
  assert.equal(resolveHallOfFameBadge(100), 'Penjaga Kompleks');
  assert.equal(resolveHallOfFameBadge(250), 'Juragan Kopi');
  assert.equal(resolveHallOfFameBadge(600), 'Bos Ronda');

  let hof = updateHallOfFame([], 'budi', 'Budi', 120);
  hof = updateHallOfFame(hof, 'budi', 'Budi', 400);
  assert.equal(hof.length, 1);
  assert.equal(hof[0].totalCoins, 520);
  assert.equal(hof[0].totalGifts, 2);
  assert.equal(hof[0].badge, 'Bos Ronda');

  assert.equal(computePosLevel(0, 0), 0);
  assert.equal(computePosLevel(100, 0), 1);
  assert.equal(computePosLevel(220, 0), 2);
  assert.equal(computePosLevel(500, 0), 3);

  const c1 = nextGiftCombo(null, 'Siti', 'Mawar', 1000, 10_000);
  assert.equal(c1.count, 1);
  const c2 = nextGiftCombo(c1, 'Budi', 'Kopi', 5000, 10_000);
  assert.equal(c2.count, 2);
  const cReset = nextGiftCombo(c2, 'Nina', 'Donat', 20_000, 10_000);
  assert.equal(cReset.count, 1);

  assert.ok(SCENARIO_CONFIGS.start_live.presets.autoDemo === true);
  assert.ok(SCENARIO_CONFIGS.hype.fireworks === true);
  assert.equal(SCENARIO_CONFIGS.sahur.presets.theme, 'ramadan');
});

test('buildGuardCommentReply generates warm contextual Indonesian guard replies', () => {
  const salam = buildGuardCommentReply('Assalamualaikum pak!', 'Budi Ojol', { guardName: 'Pak Darto' }, () => 0);
  assert.match(salam, /Waalaikumsalam/i);
  assert.match(salam, /Budi Ojol/);

  const kopi = buildGuardCommentReply('Mau ngopi bareng nggak?', 'Siti', {}, () => 0);
  assert.match(kopi, /kopi/i);
  assert.match(kopi, /Siti/);

  const padam = buildGuardCommentReply('Halo pak', 'Rizky', { blackoutActive: true }, () => 0);
  assert.match(padam, /padam|gelap/i);

  const general = buildGuardCommentReply('Lagi santai nih', 'Nina', {}, () => 0);
  assert.match(general, /Nina/);
});

test('normalizeIncomingTikFinityPayload parses follow, share, and member/join events', () => {
  const fol = normalizeIncomingTikFinityPayload(
    { event: 'follow', data: { uniqueId: 'rizky_warga', nickname: 'Rizky' } },
    'tikfinity',
    100
  );
  assert.equal(fol?.type, 'follow');
  assert.equal(fol?.nickname, 'Rizky');

  const sh = normalizeIncomingTikFinityPayload(
    { event: 'share', data: { uniqueId: 'siti_kos' } },
    'tikfinity',
    200
  );
  assert.equal(sh?.type, 'share');

  const jn = normalizeIncomingTikFinityPayload(
    { event: 'member', data: { uniqueId: 'andi_baru', nickname: 'Andi' } },
    'tikfinity',
    300
  );
  assert.equal(jn?.type, 'join');
});

test('generateFunnyKtp creates deterministic 16-digit NIK and marks VIP Sultans', () => {
  const k1 = generateFunnyKtp('budi_ojol', 'Budi Ojol', 3, undefined, false, 'k1');
  const k2 = generateFunnyKtp('budi_ojol', 'Budi Ojol', 3, undefined, false, 'k2');
  assert.equal(k1.nik, k2.nik);
  assert.match(k1.nik, /^\d{16}$/);
  assert.equal(k1.visitCount, 3);
  assert.equal(k1.isVip, false);

  const vip = generateFunnyKtp('sultan_rt', 'Pak RT', 7, undefined, true, 'kv');
  assert.equal(vip.isVip, true);
  assert.match(vip.pekerjaan, /Sultan/i);
});

test('Boss Battle creation, attack keyword matching, damage accumulation, and win state', () => {
  assert.equal(matchesBossAttackKeyword('Ayo SERANG bareng warga!'), true);
  assert.equal(matchesBossAttackKeyword('halo pak'), false);

  const boss = createBossBattle('maling_jumbo', 1000, 100, 45_000);
  assert.equal(boss.hp, 100);
  assert.equal(boss.resolved, false);

  const b1 = applyBossDamage(boss, 35, 'Budi', 1200, 35);
  assert.equal(b1.hp, 65);
  assert.equal(b1.topAttacker, 'Budi');
  assert.equal(b1.topDamage, 35);
  assert.equal(b1.resolved, false);

  const b2 = applyBossDamage(b1, 80, 'Siti', 1500, 80);
  assert.equal(b2.hp, 0);
  assert.equal(b2.topAttacker, 'Siti');
  assert.equal(b2.resolved, true);
  assert.equal(b2.won, true);
});

test('pickDuetExchange and computeSocialWelcomeLine produce contextual dialogue', () => {
  const rain = pickDuetExchange({ weatherMode: 'rain' }, () => 0, 500);
  assert.equal(rain.topic, 'hujan');
  assert.equal(rain.lines.length, 2);

  const normal = pickDuetExchange({ guardName: 'Pak Darto' }, () => 0, 600);
  assert.equal(normal.lines.length, 2);
  assert.match(normal.lines[1].text, /Darto/);

  const folLine = computeSocialWelcomeLine('follow', 'Budi', 'Pak Darto', 1, () => 0);
  assert.match(folLine, /follow/i);

  const joinRepeat = computeSocialWelcomeLine('join', 'Siti', 'Pak Darto', 4, () => 0);
  assert.match(joinRepeat, /ke-4/);
});

test('resolveResidentRank tiers warga from baru -> kos -> rt -> sultan and attaches to KTP', () => {
  assert.equal(resolveResidentRank(1, 0, false).id, 'baru');
  assert.equal(resolveResidentRank(2, 0, false).id, 'kos');
  assert.equal(resolveResidentRank(1, 10, false).id, 'kos');
  assert.equal(resolveResidentRank(6, 0, false).id, 'rt');
  assert.equal(resolveResidentRank(1, 40, false).id, 'rt');
  assert.equal(resolveResidentRank(1, 150, false).id, 'sultan');
  assert.equal(resolveResidentRank(1, 0, true).id, 'sultan');

  const ktp = generateFunnyKtp('budi', 'Budi', 7, undefined, false, 'k-rank', undefined, 0);
  assert.equal(ktp.rank?.id, 'rt');
  assert.equal(ktp.rank?.label, 'Pak RT');
});

test('Sidang Warga Bandel trial creation, vote parsing, and verdict resolution work cleanly', () => {
  assert.equal(parseTrialVote('1'), 'pushup');
  assert.equal(parseTrialVote('!pushup pak'), 'pushup');
  assert.equal(parseTrialVote('2'), 'kopi');
  assert.equal(parseTrialVote('!kopi pahit'), 'kopi');
  assert.equal(parseTrialVote('3'), 'bebas');
  assert.equal(parseTrialVote('bebasin aja'), 'bebas');
  assert.equal(parseTrialVote('halo pak'), null);

  const trial = createTrial('@budi_ojol', undefined, 1000, 20_000, () => 0);
  assert.equal(trial.defendantName, 'budi_ojol');
  assert.equal(trial.resolved, false);
  assert.equal(resolveTrialVerdict(trial), 'pushup');

  trial.votes = { pushup: 1, kopi: 4, bebas: 2 };
  assert.equal(resolveTrialVerdict(trial), 'kopi');

  trial.votes = { pushup: 1, kopi: 2, bebas: 5 };
  assert.equal(resolveTrialVerdict(trial), 'bebas');
});


