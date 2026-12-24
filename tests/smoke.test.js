'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { io: Client } = require('socket.io-client');
const { createAppServer } = require('../server');

function waitForEvent(socket, eventName, timeoutMs = 4000) {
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

function waitForState(socket, predicate, timeoutMs = 4000) {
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
  // 1. Statik CSS mobil/responsive kuralları kontrolü
  const cssContent = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'css', 'style.css'),
    'utf8'
  );
  assert(!cssContent.includes('100vh'), 'CSS must NOT use 100vh; use 100dvh instead');
  assert(cssContent.includes('100dvh'), 'CSS must use 100dvh');
  assert(cssContent.includes('touch-action: none'), 'CSS must include touch-action: none');
  assert(cssContent.includes('user-select: none'), 'CSS must include user-select: none');
  console.log('✓ CSS mobil & responsive kuralları doğrulandı (100dvh, touch-action, user-select)');

  // 2. Test sunucusunu kısa oyun zamanlayıcılarıyla başlat
  const { server, io } = createAppServer({
    gameOptions: {
      rps: {
        countdownMs: 120,
        nextRoundDelayMs: 140,
      },
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let c1;
  let c2;

  try {
    // 3. HTTP uçları kontrolü
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthRes.status, 200);
    assert.strictEqual(healthJson.ok, true);

    const gamesRes = await fetch(`${baseUrl}/api/games`);
    const gamesJson = await gamesRes.json();
    assert(Array.isArray(gamesJson.games));
    assert(gamesJson.games.some((g) => g.id === 'rps' && g.status === 'active'));
    assert(gamesJson.games.some((g) => g.status === 'coming_soon'));

    const indexRes = await fetch(`${baseUrl}/`);
    const indexHtml = await indexRes.text();
    assert(indexHtml.includes('lang="tr"'));
    assert(indexHtml.includes('Mini Oyunlar'));
    console.log('✓ HTTP uçları (/health, /api/games, /) doğrulandı');

    // 4. Socket bağlantıları ve oda akışı
    c1 = Client(baseUrl, { transports: ['websocket'] });
    c2 = Client(baseUrl, { transports: ['websocket'] });
    await Promise.all([waitForEvent(c1, 'connect'), waitForEvent(c2, 'connect')]);

    const createRes = await emitAck(c1, 'room:create', {
      gameId: 'rps',
      nickname: 'Ekin',
    });
    assert.strictEqual(createRes.ok, true);
    assert(/^[A-Z2-9]{4,5}$/.test(createRes.room.code), 'Room code format check');
    const roomCode = createRes.room.code;

    // Davet linki ön izleme endpointi
    const previewRes = await fetch(`${baseUrl}/api/rooms/${roomCode}`);
    const previewJson = await previewRes.json();
    assert.strictEqual(previewRes.status, 200);
    assert.strictEqual(previewJson.room.code, roomCode);
    assert.strictEqual(previewJson.room.hostNickname, 'Ekin');
    console.log(`✓ Oda oluşturma ve davet ön izleme doğrulandı (Kod: ${roomCode})`);

    // 2. oyuncu katıldığında oyun otomatik başlamalı
    const startP1 = waitForEvent(c1, 'game:started');
    const startP2 = waitForEvent(c2, 'game:started');
    const joinRes = await emitAck(c2, 'room:join', {
      code: roomCode,
      nickname: 'Mert',
    });
    assert.strictEqual(joinRes.ok, true);

    const [started1, started2] = await Promise.all([startP1, startP2]);
    assert.strictEqual(started1.gameId, 'rps');
    assert.strictEqual(started1.state.phase, 'choosing');
    assert.strictEqual(started2.state.phase, 'choosing');
    console.log('✓ Odaya katılma ve maç başlangıcı doğrulandı');

    // 5. Hamle gizliliği doğrulaması (Player 1 seçer, Player 2 hamleyi GÖREMEZ)
    const p2StateAfterP1Choice = waitForState(c2, (s) => s.opponent && s.opponent.hasChosen);
    const pick1 = await emitAck(c1, 'game:action', {
      type: 'choose',
      payload: { choice: 'rock' },
    });
    assert.strictEqual(pick1.ok, true);

    const stateSeenByP2 = await p2StateAfterP1Choice;
    assert.strictEqual(stateSeenByP2.opponent.hasChosen, true);
    assert.strictEqual(stateSeenByP2.lastRound, null);
    assert(!JSON.stringify(stateSeenByP2).includes('rock'), 'Opponent secret move must NOT leak!');
    console.log('✓ Sunucu taraflı hamle gizliliği doğrulandı (rakip hamlesi sızmıyor)');

    // 6. Tur 1: Berabere (rock vs rock -> skor 0-0)
    const drawResultP1 = waitForState(c1, (s) => s.phase === 'round_result');
    const drawNextP1 = waitForState(c1, (s) => s.phase === 'choosing' && s.round === 2);
    await emitAck(c2, 'game:action', { type: 'choose', payload: { choice: 'rock' } });

    const r1 = await drawResultP1;
    assert.strictEqual(r1.lastRound.outcome, 'draw');
    assert.strictEqual(r1.me.score, 0);
    assert.strictEqual(r1.opponent.score, 0);
    await drawNextP1;
    console.log('✓ Berabere tur ve otomatik yeni tur geçişi doğrulandı');

    // 7. 3 tur üst üste Player 1 kazansın (rock vs scissors) -> İlk 3 kazanır
    for (let winCount = 1; winCount <= 3; winCount += 1) {
      const targetPhase = winCount === 3 ? 'finished' : 'round_result';
      const resultPromise = waitForState(c1, (s) => s.phase === targetPhase);
      const nextRoundPromise =
        winCount < 3
          ? waitForState(c1, (s) => s.phase === 'choosing' && s.round === winCount + 2)
          : Promise.resolve(null);

      await emitAck(c1, 'game:action', { type: 'choose', payload: { choice: 'rock' } });
      await emitAck(c2, 'game:action', { type: 'choose', payload: { choice: 'scissors' } });

      const resState = await resultPromise;
      assert.strictEqual(resState.me.score, winCount);
      assert.strictEqual(resState.opponent.score, 0);

      if (winCount === 3) {
        assert.strictEqual(resState.phase, 'finished');
        assert.strictEqual(resState.matchResult.outcome, 'win');
        assert.strictEqual(resState.history.length, 4);
      } else {
        await nextRoundPromise;
      }
    }
    console.log('✓ İlk 3 kazanır maç sonu, skor ve tur özeti doğrulandı');

    // 8. Rematch (Tekrar Oyna) akışı
    const p2SeesRematchReq = waitForState(c2, (s) => s.rematch && s.rematch.opponentRequested);
    const rematch1 = await emitAck(c1, 'game:rematch');
    assert.strictEqual(rematch1.ok, true);
    assert.strictEqual(rematch1.restarted, false);
    await p2SeesRematchReq;

    const p1Restarted = waitForState(c1, (s) => s.matchCount === 2 && s.phase === 'choosing');
    const rematch2 = await emitAck(c2, 'game:rematch');
    assert.strictEqual(rematch2.ok, true);
    assert.strictEqual(rematch2.restarted, true);
    const freshState = await p1Restarted;
    assert.strictEqual(freshState.me.score, 0);
    assert.strictEqual(freshState.opponent.score, 0);
    assert.strictEqual(freshState.round, 1);
    console.log('✓ Aynı odada Tekrar Oyna (Rematch) doğrulandı');

    // 9. Bağlantı kopması bildirimi
    const disconnectNotif = waitForEvent(c1, 'room:opponent_left');
    c2.disconnect();
    const leftPayload = await disconnectNotif;
    assert.strictEqual(leftPayload.nickname, 'Mert');
    assert.strictEqual(leftPayload.reason, 'disconnected');
    console.log('✓ Rakip bağlantı kopma bildirimi doğrulandı');

    console.log('\nTÜM TESTLER BAŞARIYLA GEÇTİ! 🎉');
  } finally {
    if (c1 && c1.connected) c1.disconnect();
    if (c2 && c2.connected) c2.disconnect();
    await new Promise((resolve) => io.close(resolve));
  }
}

runTests().catch((err) => {
  console.error('TEST HATASI:', err);
  process.exit(1);
});
