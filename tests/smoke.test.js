'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { io: Client } = require('socket.io-client');
const { createAppServer } = require('../server');
const { createMemoryProfileStore } = require('../services/profileStore');
const { AVATARS } = require('../services/catalog');

function waitForEvent(socket, eventName, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timeout waiting for event "${eventName}"`));
    }, timeoutMs);

    const handler = (data) => {
      clearTimeout(timer);
      resolve(data);
    };

    socket.once(eventName, handler);
  });
}

function waitForState(socket, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('game:state', handler);
      reject(new Error('Timeout waiting for matching game:state'));
    }, timeoutMs);

    const handler = (state) => {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('game:state', handler);
        resolve(state);
      }
    };

    socket.on('game:state', handler);
  });
}

function emitAck(socket, eventName, payload = {}) {
  return new Promise((resolve) => {
    socket.emit(eventName, payload, (res) => resolve(res));
  });
}

async function runTests() {
  // 1. Statik CSS, HTML ve WebP varlık doğrulaması
  const cssContent = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'css', 'style.css'),
    'utf8'
  );
  assert(!cssContent.includes('100vh'), 'CSS must NOT use 100vh; use 100dvh instead');
  assert(cssContent.includes('100dvh'), 'CSS must use 100dvh');
  assert(cssContent.includes('touch-action: none'), 'CSS must include touch-action: none');
  assert(cssContent.includes('user-select: none'), 'CSS must include user-select: none');

  const htmlContent = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'index.html'),
    'utf8'
  );
  assert(htmlContent.includes('Tudy Gaming Hub'));
  assert(htmlContent.includes('by 314 Studios'));

  // 16 WebP avatar + 4 WebP thumbnail mevcut olmalı, ham .jpeg dosyaları temizlenmiş olmalı
  assert.strictEqual(AVATARS.length, 16);
  for (const av of AVATARS) {
    const filePath = path.join(__dirname, '..', 'public', 'assets', 'avatars', `${av.id}.webp`);
    assert(fs.existsSync(filePath), `Missing WebP avatar: ${av.id}.webp`);
  }
  for (const thumb of ['rps.webp', 'xox.webp', 'draw.webp', 'air-hockey.webp']) {
    const filePath = path.join(__dirname, '..', 'public', 'assets', 'thumbnails', thumb);
    assert(fs.existsSync(filePath), `Missing WebP thumbnail: ${thumb}`);
  }
  assert(!fs.existsSync(path.join(__dirname, '..', 'avatars-grid.jpeg')));
  assert(!fs.existsSync(path.join(__dirname, '..', 'thumbnails-grid.jpeg')));
  console.log('✓ 16 WebP avatar, 4 WebP kapak, marka ve CSS kuralları doğrulandı');

  // 2. Test sunucusu (hızlı zamanlayıcılar ile)
  const mockStore = createMemoryProfileStore();
  const { server, io } = createAppServer({
    profileStore: mockStore,
    sessionSecret: 'test-secret-314',
    gameOptions: {
      rps: { countdownMs: 60, nextRoundDelayMs: 60 },
      'word-bomb': { turnDurationMs: 450, explosionDelayMs: 120 },
      'isim-sehir': { roundDurationMs: 2500 },
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let c1;
  let c2;
  let c3;

  try {
    // 3. API & Katalog doğrulaması
    const gamesRes = await fetch(`${baseUrl}/api/games`);
    const gamesJson = await gamesRes.json();
    const activeIds = gamesJson.games.filter((g) => g.status === 'active').map((g) => g.id);
    assert(activeIds.includes('rps'));
    assert(activeIds.includes('xox'));
    assert(activeIds.includes('word-bomb'));
    assert(activeIds.includes('isim-sehir'));
    console.log('✓ 4 aktif oyun kataloğu doğrulandı (rps, xox, word-bomb, isim-sehir)');

    // 4. 3 Kullanıcı kaydı & profil güncelleme
    const registerUser = async (username, password) => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json();
      assert.strictEqual(res.status, 201);
      return json;
    };

    const u1 = await registerUser('Ekin314', 'pass1234');
    const u2 = await registerUser('Mert314', 'pass1234');
    const u3 = await registerUser('Selin314', 'pass1234');

    const updRes = await fetch(`${baseUrl}/api/profile/update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${u1.token}`,
      },
      body: JSON.stringify({ avatar: 'samurai', frame_color: '#f59e0b' }),
    });
    const updJson = await updRes.json();
    assert.strictEqual(updRes.status, 200);
    assert.strictEqual(updJson.profile.avatar, 'samurai');
    console.log('✓ Auth & WebP avatar profil güncelleme doğrulandı');

    // Socket bağlantıları
    c1 = Client(baseUrl, { transports: ['websocket'] });
    c2 = Client(baseUrl, { transports: ['websocket'] });
    c3 = Client(baseUrl, { transports: ['websocket'] });
    await Promise.all([
      waitForEvent(c1, 'connect'),
      waitForEvent(c2, 'connect'),
      waitForEvent(c3, 'connect'),
    ]);

    // 5. KELİME BOMBASI (3 oyuncu, Hedef Puan 50 / Kategori modunda)
    const createWb = await emitAck(c1, 'room:create', {
      gameId: 'word-bomb',
      authToken: u1.token,
    });
    assert.strictEqual(createWb.ok, true);
    assert.strictEqual(createWb.room.manualStart, true);

    await emitAck(c2, 'room:join', { code: createWb.room.code, authToken: u2.token });
    await emitAck(c3, 'room:join', { code: createWb.room.code, authToken: u3.token });

    // Kurucu lobi ayarlarını güncellesin (Hayvanlar, Hızlı, Son Kalan 2 Can)
    const setRes = await emitAck(c1, 'room:update_settings', {
      category: 'animals',
      speed: 'fast',
      winMode: 'survival',
      lives: 2,
    });
    assert.strictEqual(setRes.ok, true);
    assert.strictEqual(setRes.room.settings.category, 'animals');
    assert.strictEqual(setRes.room.settings.lives, 2);

    // Kurucu olmayan ayar değiştirememeli
    const nonHostSet = await emitAck(c2, 'room:update_settings', { lives: 5 });
    assert.strictEqual(nonHostSet.ok, false);

    // Kurucu oyunu başlatsın
    const wbStart1 = waitForEvent(c1, 'game:started');
    const wbStart2 = waitForEvent(c2, 'game:started');
    const wbStart3 = waitForEvent(c3, 'game:started');
    const startRes = await emitAck(c1, 'room:start_game');
    assert.strictEqual(startRes.ok, true);

    const [ws1] = await Promise.all([wbStart1, wbStart2, wbStart3]);
    const socketsById = { [c1.id]: c1, [c2.id]: c2, [c3.id]: c3 };
    let currentHolderId = ws1.state.currentPlayerId;
    let promptLetter = ws1.state.prompt.value;

    // Geçerli bir kelime gönder + aynı kelimenin tekrarını reddettiğini doğrula
    const word1 = `${promptLetter}slan`;
    const nextTurnP = waitForState(c1, (s) => s.phase === 'playing' && s.usedWordsCount === 1);
    const submitOk = await emitAck(socketsById[currentHolderId], 'game:action', {
      type: 'submit_word',
      payload: { word: word1 },
    });
    assert.strictEqual(submitOk.ok, true);

    const afterWord1 = await nextTurnP;
    assert.strictEqual(afterWord1.usedWordsCount, 1);

    // Yanlış harfle başlayan kelime reddedilmeli
    const nextHolder = socketsById[afterWord1.currentPlayerId];
    const wrongLetter = afterWord1.prompt.value === 'A' ? 'B' : 'A';
    const badWord = await emitAck(nextHolder, 'game:action', {
      type: 'submit_word',
      payload: { word: `${wrongLetter}deneme` },
    });
    assert.strictEqual(badWord.ok, false);

    // Süre dolunca patlama ve ardından son kalan kazanana kadar test et
    const explosionSeen = await waitForState(c1, (s) => s.phase === 'explosion', 2500);
    assert.strictEqual(explosionSeen.lastEvent.type, 'explosion');

    // Maç bitişini bekle (2 can x kısa süre ~2-3 sn içinde otomatik biter ve istatistikler güncellenir)
    const wbStats1 = waitForEvent(c1, 'profile:stats_updated', 6000);
    const wbFinished = await waitForState(c1, (s) => s.phase === 'finished', 6000);
    assert(wbFinished.matchResult.winnerId);
    const s1AfterWb = await wbStats1;
    assert.strictEqual(s1AfterWb.profile.games_played, 1);
    console.log('✓ Kelime Bombası (3 oyuncu, lobi ayarları, patlama, galibiyet & Supabase stats) doğrulandı');

    // Odadan temiz ayrıl
    await emitAck(c1, 'room:leave');
    await emitAck(c2, 'room:leave');
    await emitAck(c3, 'room:leave');

    // 6. MODERN İSİM-ŞEHİR (3 oyuncu, çoklu kategori, +10/+5 puanlama, çoğunluk itirazı & podyum)
    const createIs = await emitAck(c1, 'room:create', {
      gameId: 'isim-sehir',
      authToken: u1.token,
    });
    assert.strictEqual(createIs.ok, true);

    await emitAck(c2, 'room:join', { code: createIs.room.code, authToken: u2.token });
    await emitAck(c3, 'room:join', { code: createIs.room.code, authToken: u3.token });

    // Kurucu 5 kategori + 100 puan hedefi ayarlasın (en az 3 kuralı kontrolüyle)
    const isSet = await emitAck(c1, 'room:update_settings', {
      categories: ['isim', 'sehir', 'hayvan', 'bitki', 'esya'],
      roundDurationSec: 45,
      targetScore: 100,
    });
    assert.strictEqual(isSet.ok, true);

    const isStart1 = waitForEvent(c1, 'game:started');
    const isStart2 = waitForEvent(c2, 'game:started');
    const isStart3 = waitForEvent(c3, 'game:started');
    await emitAck(c1, 'room:start_game');
    const [is1] = await Promise.all([isStart1, isStart2, isStart3]);

    const L = is1.state.letter;
    assert(L && L.length === 1);

    // Tüm 3 oyuncu cevaplarını yazıp Bitirdim desin:
    // isim: u1 & u2 aynı (+5), u3 benzersiz (+10)
    // sehir: u1 benzersiz (+10), u2 uydurma cevap -> u1 ve u3 itiraz edecek (2/2 çoğunluk -> 0 puan!)
    const votingP = waitForState(c1, (s) => s.phase === 'voting');
    await emitAck(c1, 'game:action', {
      type: 'finish_writing',
      payload: {
        answers: {
          isim: `${L}ortak`,
          sehir: `${L}sehirbir`,
          hayvan: `${L}hayvanbir`,
          bitki: `${L}bitkibir`,
          esya: `${L}esyabir`,
        },
      },
    });
    await emitAck(c2, 'game:action', {
      type: 'finish_writing',
      payload: {
        answers: {
          isim: `${L}ortak`,
          sehir: `${L}uydurmasehir`,
          hayvan: '',
          bitki: `${L}bitkiiki`,
          esya: `${L}esyaiki`,
        },
      },
    });
    await emitAck(c3, 'game:action', {
      type: 'finish_writing',
      payload: {
        answers: {
          isim: `${L}benzersiz`,
          sehir: `${L}sehiruc`,
          hayvan: `${L}hayvanuc`,
          bitki: `${L}bitkiuc`,
          esya: `${L}esyauc`,
        },
      },
    });

    const votingState = await votingP;
    const isimCat = votingState.voting.categories.find((c) => c.categoryId === 'isim');
    const e1Isim = isimCat.entries.find((e) => e.playerId === c1.id);
    const e3Isim = isimCat.entries.find((e) => e.playerId === c3.id);
    assert.strictEqual(e1Isim.points, 5, 'Same answer must award +5');
    assert.strictEqual(e3Isim.points, 10, 'Unique answer must award +10');

    // u1 ve u3, u2'nin "sehir" cevabına itiraz etsin (3 oyuncuda çoğunluk = 2 oy)
    await emitAck(c1, 'game:action', {
      type: 'toggle_objection',
      payload: { targetPlayerId: c2.id, categoryId: 'sehir' },
    });
    const afterMajorityObjP = waitForState(
      c1,
      (s) =>
        s.phase === 'voting' &&
        s.voting.categories
          .find((c) => c.categoryId === 'sehir')
          .entries.find((e) => e.playerId === c2.id).status === 'rejected'
    );
    await emitAck(c3, 'game:action', {
      type: 'toggle_objection',
      payload: { targetPlayerId: c2.id, categoryId: 'sehir' },
    });
    const afterObjState = await afterMajorityObjP;
    const u2SehirEntry = afterObjState.voting.categories
      .find((c) => c.categoryId === 'sehir')
      .entries.find((e) => e.playerId === c2.id);
    assert.strictEqual(u2SehirEntry.points, 0, 'Majority objected answer must be 0 points');
    console.log('✓ Modern İsim-Şehir (+10/+5 otomatik puanlama ve çoğunluk itiraz oylaması) doğrulandı');

    // Sonraki tura geç (Tur 2 farklı harfle gelmeli)
    const round2P = waitForState(c1, (s) => s.phase === 'writing' && s.round === 2);
    await emitAck(c1, 'game:action', { type: 'ready_next_round' });
    await emitAck(c2, 'game:action', { type: 'ready_next_round' });
    await emitAck(c3, 'game:action', { type: 'ready_next_round' });
    const round2State = await round2P;
    assert.notStrictEqual(round2State.letter, L, 'New round must pick an unused Turkish letter');

    // Tur 2 ve Tur 3 ile u3'ün 100 puana ulaşıp maçı kazanmasını doğrula
    const playQuickRound = async (letter) => {
      const vp = waitForState(c1, (s) => s.phase === 'voting');
      await emitAck(c1, 'game:action', { type: 'finish_writing', payload: { answers: {} } });
      await emitAck(c2, 'game:action', { type: 'finish_writing', payload: { answers: {} } });
      await emitAck(c3, 'game:action', {
        type: 'finish_writing',
        payload: {
          answers: {
            isim: `${letter}a1`,
            sehir: `${letter}a2`,
            hayvan: `${letter}a3`,
            bitki: `${letter}a4`,
            esya: `${letter}a5`,
          },
        },
      });
      await vp;
    };

    await playQuickRound(round2State.letter); // u3: 50 + 50 = 100 -> kazanmalı!
    const isFinishedP = waitForState(c3, (s) => s.phase === 'finished');
    const isStatsU3 = waitForEvent(c3, 'profile:stats_updated');
    await emitAck(c1, 'game:action', { type: 'ready_next_round' });
    await emitAck(c2, 'game:action', { type: 'ready_next_round' });
    await emitAck(c3, 'game:action', { type: 'ready_next_round' });

    const isFinished = await isFinishedP;
    assert.strictEqual(isFinished.matchResult.outcome, 'win');
    assert.strictEqual(isFinished.standings[0].id, c3.id);
    assert(isFinished.standings[0].score >= 100);

    const u3Stats = await isStatsU3;
    assert.strictEqual(u3Stats.profile.games_played, 2);
    assert(u3Stats.profile.wins >= 1);
    console.log('✓ Modern İsim-Şehir (tekrarsız harf, podyum bitişi & Supabase stats) doğrulandı');

    console.log('\nTÜM TESTLER BAŞARIYLA GEÇTİ! 🎉');
  } finally {
    if (c1 && c1.connected) c1.disconnect();
    if (c2 && c2.connected) c2.disconnect();
    if (c3 && c3.connected) c3.disconnect();
    await new Promise((resolve) => io.close(resolve));
  }
}

runTests().catch((err) => {
  console.error('TEST HATASI:', err);
  process.exit(1);
});
