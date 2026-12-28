import test from 'node:test';
import assert from 'node:assert/strict';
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
  normalizeTtsCachePhrase,
  sanitizeForSpeech,
} from './ttsScripts';

test('sanitizeForSpeech strips emojis, underscores, and excess punctuation', () => {
  assert.equal(sanitizeForSpeech('@budi_ojol!! 🔥✨ Assalamualaikum???'), 'budi ojol! Assalamualaikum?');
  assert.equal(sanitizeForSpeech('   '), '');
});

test('buildTtsItemForEvent crafts lively Indonesian dialogue per TikTok event', () => {
  const comment = buildTtsItemForEvent(
    {
      id: 'c1',
      source: 'simulator',
      timestamp: 1000,
      type: 'comment',
      username: 'budi_ojol',
      nickname: 'Budi Ojol',
      comment: 'Assalamualaikum pak satpam!',
      shouldSpawnResident: true,
    },
    { now: 1000 }
  );
  assert.ok(comment);
  assert.equal(comment.priority, 'low');
  assert.match(comment.text, /Budi Ojol/);
  assert.match(comment.text, /Assalamualaikum/);

  const coffee = buildTtsItemForEvent(
    {
      id: 'g1',
      source: 'simulator',
      timestamp: 2000,
      type: 'gift',
      username: 'siti_kos',
      nickname: 'Siti',
      giftName: 'Kopi Susu',
      coins: 5,
      tier: 'small',
      smallEffect: 'coffee',
    },
    { now: 2000, rng: () => 0 }
  );
  assert.ok(coffee);
  assert.equal(coffee.voice, 'Charon');
  assert.equal(coffee.priority, 'normal');
  assert.match(coffee.text, /Kopi Susu/);

  const nasgor = buildTtsItemForEvent(
    {
      id: 'g2',
      source: 'simulator',
      timestamp: 3000,
      type: 'gift',
      username: 'rizky',
      nickname: 'Rizky',
      giftName: 'Donat',
      coins: 30,
      tier: 'medium',
      disturbance: 'nasgor',
    },
    { now: 3000, rng: () => 0 }
  );
  assert.ok(nasgor);
  assert.equal(nasgor.speakerLabel, 'Bang Nasgor');
  assert.match(nasgor.text, /Tek-tek/);

  const maling = buildTtsItemForEvent(
    {
      id: 'g2b',
      source: 'simulator',
      timestamp: 3100,
      type: 'gift',
      username: 'rizky',
      nickname: 'Rizky',
      giftName: 'Donat',
      coins: 30,
      tier: 'medium',
      disturbance: 'maling',
    },
    { now: 3100, rng: () => 0 }
  );
  assert.ok(maling);
  assert.match(maling.text, /maling ayam/i);

  const brong = buildTtsItemForEvent(
    {
      id: 'g2c',
      source: 'simulator',
      timestamp: 3200,
      type: 'gift',
      username: 'dika',
      nickname: 'Dika',
      giftName: 'Kopi',
      coins: 25,
      tier: 'medium',
      disturbance: 'brong',
    },
    { now: 3200, rng: () => 0 }
  );
  assert.ok(brong);
  assert.match(brong.text, /brong/i);

  const razia = buildTtsItemForEvent(
    {
      id: 'g3',
      source: 'simulator',
      timestamp: 4000,
      type: 'gift',
      username: 'pak_rt',
      nickname: 'Pak RT',
      giftName: 'Singa Sultan',
      coins: 500,
      tier: 'large',
    },
    { now: 4000, rng: () => 0 }
  );
  assert.ok(razia);
  assert.equal(razia.priority, 'high');
  assert.equal(razia.voice, 'Fenrir');
  assert.match(razia.text, /Razia/i);
});

test('buildMilestoneTtsItem and buildBatchedLikeTtsItem produce lively summaries', () => {
  const ms = buildMilestoneTtsItem(50, 'Budi Ojol');
  assert.equal(ms.priority, 'high');
  assert.match(ms.text, /50/);

  const batch1 = buildBatchedLikeTtsItem(['Budi'], 12);
  assert.ok(batch1);
  assert.match(batch1.text, /Budi/);

  const batch3 = buildBatchedLikeTtsItem(['Budi', 'Siti', 'Dika', 'Nina'], 24);
  assert.ok(batch3);
  assert.match(batch3.text, /2 warga lainnya/);
});

test('like TTS respects cooldown except when waking sleeping Pak Satpam', () => {
  const throttled = buildTtsItemForEvent(
    {
      id: 'l1',
      source: 'simulator',
      timestamp: 5000,
      type: 'like',
      username: 'dika',
      nickname: 'Dika',
      likes: 6,
    },
    { now: 5000, lastLikeTtsAt: 2000, likeCooldownMs: 12000, wasSleeping: false }
  );
  assert.equal(throttled, null);

  const wakeUp = buildTtsItemForEvent(
    {
      id: 'l2',
      source: 'simulator',
      timestamp: 5000,
      type: 'like',
      username: 'dika',
      nickname: 'Dika',
      likes: 6,
    },
    { now: 5000, lastLikeTtsAt: 4900, likeCooldownMs: 12000, wasSleeping: true }
  );
  assert.ok(wakeUp);
  assert.equal(wakeUp.priority, 'high');
  assert.match(wakeUp.text, /Kaget/i);
});

test('enqueueTtsItem prioritizes high events and caps low-priority backlog', () => {
  const c1 = buildManualTtsItem('satu', 'Puck', '1')!;
  const c2 = buildManualTtsItem('dua', 'Puck', '2')!;
  const g1 = buildManualTtsItem('gift', 'Charon', '3')!;
  c1.priority = 'low';
  c2.priority = 'low';
  g1.priority = 'normal';

  const r1 = enqueueTtsItem([c1, c2], g1, 2);
  assert.equal(r1.interruptCurrent, false);
  assert.equal(r1.nextQueue.length, 2);
  assert.equal(r1.nextQueue[1].id, '3');

  const high = buildManualTtsItem('razia', 'Fenrir', '4')!;
  high.priority = 'high';
  const r2 = enqueueTtsItem(r1.nextQueue, high, 2);
  assert.equal(r2.interruptCurrent, true);
  assert.deepEqual(
    r2.nextQueue.map((i) => i.id),
    ['4']
  );
});

test('blackout, poll, dawn report TTS and profanity filter work cleanly', () => {
  const bOn = buildBlackoutTtsItem(true);
  assert.equal(bOn.priority, 'high');
  assert.match(bOn.text, /padam/i);

  const bOff = buildBlackoutTtsItem(false);
  assert.match(bOff.text, /nyala/i);

  const p = buildPollResultTtsItem({
    id: 'p1',
    question: 'Masuk?',
    optionA: 'Boleh',
    optionB: 'Pulang',
    votesA: 8,
    votesB: 2,
    endsAt: 0,
    resolved: true,
    winner: 'A',
  });
  assert.match(p.text, /Boleh/);
  assert.match(p.text, /8/);

  const dawn = buildDawnReportTtsItem({
    id: 'd1',
    shiftNumber: 2,
    totalPassed: 12,
    totalLikes: 150,
    totalDisturbances: 3,
    totalRaids: 1,
    topSultan: { username: 'rt', nickname: 'Pak RT', coins: 200, lastGift: 'Singa' },
    newPassedRecord: true,
    newLikesRecord: false,
    generatedAt: 1000,
  });
  assert.match(dawn.text, /12 warga/);
  assert.match(dawn.text, /Pak RT/);

  const censored = buildTtsItemForEvent(
    {
      id: 'c-bad',
      source: 'simulator',
      timestamp: 1000,
      type: 'comment',
      username: 'user1',
      nickname: 'User',
      comment: 'halo kampret pak',
      shouldSpawnResident: true,
    },
    { profanityFilter: true }
  );
  assert.ok(censored);
  assert.ok(!/kampret/i.test(censored.text));
});

test('tap war, quiz result, and patrol TTS scripts generate lively Indonesian copy', () => {
  const won = buildTapWarResultTtsItem({
    id: 'tw1',
    kind: 'maling',
    targetLabel: 'Maling Ayam',
    progress: 10,
    goal: 10,
    endsAt: 0,
    resolved: true,
    won: true,
  });
  assert.equal(won.priority, 'high');
  assert.match(won.text, /ditangkap|berhasil/i);

  const lost = buildTapWarResultTtsItem({
    id: 'tw2',
    kind: 'pocong',
    targetLabel: 'Pocong Nyasar',
    progress: 4,
    goal: 10,
    endsAt: 0,
    resolved: true,
    won: false,
  });
  assert.match(lost.text, /kabur|lolos|gagal/i);

  const quizWin = buildQuizResultTtsItem({
    id: 'q1',
    question: 'Tebak?',
    hint: 'Hint',
    answerDisplay: 'Bantal',
    endsAt: 0,
    resolved: true,
    winnerName: 'Siti',
  });
  assert.equal(quizWin.priority, 'high');
  assert.match(quizWin.text, /Siti/);
  assert.match(quizWin.text, /Bantal/);

  const patrol = buildPatrolTtsItem('Pak RT');
  assert.equal(patrol.priority, 'high');
  assert.match(patrol.text, /patroli/i);
  assert.match(patrol.text, /Pak RT/);
});

test('chat command and gift combo TTS items produce expressive Indonesian copy', () => {
  const dance = buildCommandTtsItem('joget', 'Budi');
  assert.match(dance.text, /joget|goyang/i);
  assert.match(dance.text, /Budi/);

  const pantun = buildCommandTtsItem('pantun', 'Siti', 'Minum kopi di pos ronda!');
  assert.match(pantun.text, /Siti/);
  assert.match(pantun.text, /kopi/i);

  const combo = buildComboTtsItem(4, 'Pak RT');
  assert.equal(combo.priority, 'high');
  assert.match(combo.text, /combo 4/i);
  assert.match(combo.speakerLabel, /x4/);
});

test('buildGuardReplyTtsItem creates Pak Satpam voice reply item and boosts VIP priority', () => {
  const item = buildGuardReplyTtsItem('Waalaikumsalam Budi! Aman terkendali!', 'Pak Darto', 'Budi');
  assert.ok(item);
  assert.equal(item.voice, 'Charon');
  assert.equal(item.priority, 'normal');
  assert.equal(item.speakerLabel, 'Pak Darto → Budi');
  assert.match(item.text, /Waalaikumsalam Budi/);
  assert.equal(buildGuardReplyTtsItem('   '), null);

  const vipItem = buildGuardReplyTtsItem('Siap Sultan!', 'Pak Darto', 'Pak RT', true);
  assert.ok(vipItem);
  assert.equal(vipItem.priority, 'high');
  assert.match(vipItem.speakerLabel, /^VIP /);
});

test('duet, social welcome, and boss announcement TTS builders assign distinct voices and priorities', () => {
  const sLine = buildDuetLineTtsItem({ speaker: 'satpam', text: 'Kopi mana bang?' }, 'Pak Darto', 'd1');
  const hLine = buildDuetLineTtsItem({ speaker: 'hansip', text: 'Sudah saya sruput pak!' }, 'Pak Darto', 'd1');
  assert.equal(sLine?.voice, 'Charon');
  assert.equal(hLine?.voice, 'Puck');
  assert.equal(hLine?.speakerLabel, 'Bang Hansip');

  const follow = buildSocialWelcomeTtsItem('follow', 'Nina', 'Pak Darto', 1);
  assert.equal(follow?.priority, 'normal');
  assert.match(follow?.text || '', /Nina/);

  const join = buildSocialWelcomeTtsItem('join', 'Dika', 'Pak Darto', 3);
  assert.equal(join?.priority, 'low');

  const bossStart = buildBossAnnouncementTtsItem(
    {
      id: 'b1',
      kind: 'maling_jumbo',
      name: 'Maling Jumbo',
      subtitle: 'Karung',
      hp: 100,
      maxHp: 100,
      endsAt: 0,
      topAttacker: '',
      topDamage: 0,
      lastHitAt: 0,
    },
    'start'
  );
  assert.equal(bossStart.priority, 'high');
  assert.match(bossStart.text, /Maling Jumbo/);

  const bossWin = buildBossAnnouncementTtsItem(
    {
      id: 'b1',
      kind: 'maling_jumbo',
      name: 'Maling Jumbo',
      subtitle: 'Karung',
      hp: 0,
      maxHp: 100,
      endsAt: 0,
      topAttacker: 'Budi',
      topDamage: 60,
      lastHitAt: 1,
      resolved: true,
      won: true,
    },
    'win'
  );
  assert.match(bossWin.text, /Budi/);
  assert.match(bossWin.text, /seratus koin/i);
});

test('normalizeTtsCachePhrase, trial announcements, and vendor pass TTS scripts work cleanly', () => {
  assert.equal(
    normalizeTtsCachePhrase('Waalaikumsalam, Budi!!  Aman...'),
    'waalaikumsalam budi aman'
  );

  const trialStart = buildTrialAnnouncementTtsItem(
    {
      id: 't1',
      defendantName: 'Budi',
      offense: 'Lupa salam',
      votes: { pushup: 0, kopi: 0, bebas: 0 },
      endsAt: 0,
    },
    'start'
  );
  assert.equal(trialStart.priority, 'high');
  assert.match(trialStart.text, /Budi/);
  assert.match(trialStart.text, /push up/i);

  const trialVerdict = buildTrialAnnouncementTtsItem(
    {
      id: 't1',
      defendantName: 'Budi',
      offense: 'Lupa salam',
      votes: { pushup: 0, kopi: 3, bebas: 1 },
      endsAt: 0,
      resolved: true,
      verdict: 'kopi',
    },
    'verdict'
  );
  assert.match(trialVerdict.text, /kopi pahit/i);

  const bakso = buildVendorPassTtsItem('bakso');
  assert.equal(bakso.speakerLabel, 'Abang Bakso');
  assert.match(bakso.text, /Bakso Malang/i);

  const nasgor = buildVendorPassTtsItem('nasgor');
  assert.equal(nasgor.speakerLabel, 'Bang Nasgor');
  assert.match(nasgor.text, /Nasi goreng/i);
});


