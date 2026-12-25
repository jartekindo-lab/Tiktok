import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addEventIdIfNew,
  advanceNightClock,
  applyLikeEnergy,
  censorProfanity,
  classifyGiftTier,
  computeTimeOfDayPalette,
  createPoll,
  drainEnergy,
  formatNightClock,
  matchesSpawnKeyword,
  normalizeIncomingTikFinityPayload,
  parsePollVote,
  pickKtpInspection,
  pickRandomDisturbance,
  resolveBubbleStacks,
  resolveLikeMilestone,
  resolvePollWinner,
  resolveSecurityStatus,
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

