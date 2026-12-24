'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { io: Client } = require('socket.io-client');
const { createAppServer } = require('../server');
const { createMemoryProfileStore } = require('../services/profileStore');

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
  // 1. Statik CSS & HTML marka/responsive doğrulaması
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
  assert(htmlContent.includes('Tudy Gaming Hub'), 'HTML must include Tudy Gaming Hub');
  assert(htmlContent.includes('by 314 Studios'), 'HTML must include by 314 Studios');
  console.log('✓ Marka (Tudy Gaming Hub / by 314 Studios) ve CSS kuralları doğrulandı');

  // 2. Bellek içi Supabase-uyumlu store ile test sunucusu başlat
  const mockStore = createMemoryProfileStore();
  const { server, io } = createAppServer({
    profileStore: mockStore,
    sessionSecret: 'test-secret-314',
    gameOptions: {
      rps: {
        countdownMs: 80,
        nextRoundDelayMs: 90,
      },
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  let c1;
  let c2;

  try {
    // 3. HTTP uçları & katalog doğrulaması
    const healthRes = await fetch(`${baseUrl}/health`);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthRes.status, 200);
    assert.strictEqual(healthJson.ok, true);
    assert.strictEqual(healthJson.supabaseConnected, true);

    const gamesRes = await fetch(`${baseUrl}/api/games`);
    const gamesJson = await gamesRes.json();
    assert(gamesJson.games.some((g) => g.id === 'rps' && g.status === 'active'));
    assert(gamesJson.games.some((g) => g.id === 'xox' && g.status === 'active'));
    assert(gamesJson.games.some((g) => g.status === 'coming_soon'));

    const catalogRes = await fetch(`${baseUrl}/api/catalog`);
    const catalogJson = await catalogRes.json();
    assert(catalogJson.avatars.length >= 12 && catalogJson.avatars.length <= 16);
    assert(catalogJson.frameColors.length >= 6 && catalogJson.frameColors.length <= 8);
    console.log(
      `✓ API uçları doğrulandı (RPS + XOX aktif, ${catalogJson.avatars.length} avatar, ${catalogJson.frameColors.length} çerçeve rengi)`
    );

    // 4. Auth Register, Duplicate kontrolü, Login & Profile Update
    const reg1Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Ekin314', password: 'secretPassword1' }),
    });
    const reg1 = await reg1Res.json();
    assert.strictEqual(reg1Res.status, 201);
    assert.strictEqual(reg1.ok, true);
    assert(reg1.token);
    assert.strictEqual(reg1.profile.username, 'Ekin314');

    // Şifre hashinin düz metin olmadığını doğrula
    const rawUser1 = await mockStore.findByUsername('Ekin314');
    assert(rawUser1.password_hash.includes(':'));
    assert(!rawUser1.password_hash.includes('secretPassword1'));

    // Aynı kullanıcı adı ile ikinci kayıt engellenmeli (büyük/küçük harf duyarsız)
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'ekin314', password: 'anotherPassword' }),
    });
    const dupJson = await dupRes.json();
    assert.strictEqual(dupRes.status, 409);
    assert.strictEqual(dupJson.ok, false);

    // 2. kullanıcıyı oluştur
    const reg2Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Mert314', password: 'secretPassword2' }),
    });
    const reg2 = await reg2Res.json();
    assert.strictEqual(reg2Res.status, 201);

    // Hatalı şifre ile giriş reddedilmeli
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Ekin314', password: 'wrongPassword' }),
    });
    assert.strictEqual(badLoginRes.status, 401);

    // Doğru şifre ile giriş
    const goodLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Ekin314', password: 'secretPassword1' }),
    });
    const goodLogin = await goodLoginRes.json();
    assert.strictEqual(goodLoginRes.status, 200);
    assert.strictEqual(goodLogin.profile.username, 'Ekin314');

    // Profil avatar ve çerçeve rengi güncelleme
    const updRes = await fetch(`${baseUrl}/api/profile/update`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reg1.token}`,
      },
      body: JSON.stringify({ avatar: 'fox', frame_color: '#38bdf8' }),
    });
    const updJson = await updRes.json();
    assert.strictEqual(updRes.status, 200);
    assert.strictEqual(updJson.profile.avatar, 'fox');
    assert.strictEqual(updJson.profile.frame_color, '#38bdf8');
    console.log('✓ Auth (register/login/scryptSync) ve Profil (avatar/frame_color) doğrulandı');

    // 5. Socket bağlantıları
    c1 = Client(baseUrl, { transports: ['websocket'] });
    c2 = Client(baseUrl, { transports: ['websocket'] });
    await Promise.all([waitForEvent(c1, 'connect'), waitForEvent(c2, 'connect')]);

    // 6. RPS (Taş-Kağıt-Makas) maçı + avatar taşıma + otomatik istatistik artışı
    const createRps = await emitAck(c1, 'room:create', {
      gameId: 'rps',
      authToken: reg1.token,
    });
    assert.strictEqual(createRps.ok, true);
    assert.strictEqual(createRps.room.players[0].avatar, 'fox');
    assert.strictEqual(createRps.room.players[0].frameColor, '#38bdf8');

    const rpsStart1 = waitForEvent(c1, 'game:started');
    const rpsStart2 = waitForEvent(c2, 'game:started');
    await emitAck(c2, 'room:join', {
      code: createRps.room.code,
      authToken: reg2.token,
    });
    const [startedRps1] = await Promise.all([rpsStart1, rpsStart2]);
    assert.strictEqual(startedRps1.state.me.avatar, 'fox');

    // Gizlilik kontrolü + 3-0 galibiyet
    const statsUpd1 = waitForEvent(c1, 'profile:stats_updated');
    const statsUpd2 = waitForEvent(c2, 'profile:stats_updated');
    for (let winCount = 1; winCount <= 3; winCount += 1) {
      const targetPhase = winCount === 3 ? 'finished' : 'round_result';
      const resultP = waitForState(c1, (s) => s.phase === targetPhase);
      const nextP =
        winCount < 3
          ? waitForState(c1, (s) => s.phase === 'choosing' && s.round === winCount + 1)
          : Promise.resolve(null);

      await emitAck(c1, 'game:action', { type: 'choose', payload: { choice: 'rock' } });
      await emitAck(c2, 'game:action', { type: 'choose', payload: { choice: 'scissors' } });

      const st = await resultP;
      assert.strictEqual(st.me.score, winCount);
      if (winCount < 3) await nextP;
    }

    const [p1AfterRps, p2AfterRps] = await Promise.all([statsUpd1, statsUpd2]);
    assert.strictEqual(p1AfterRps.profile.games_played, 1);
    assert.strictEqual(p1AfterRps.profile.wins, 1);
    assert.strictEqual(p2AfterRps.profile.games_played, 1);
    assert.strictEqual(p2AfterRps.profile.wins, 0);
    console.log('✓ Taş-Kağıt-Makas maçı ve otomatik Supabase istatistik güncellemesi doğrulandı');

    // Odadan ayrıl
    const opponentLeftP = waitForEvent(c2, 'room:opponent_left');
    await emitAck(c1, 'room:leave');
    await opponentLeftP;

    // 7. XOX (Tic-Tac-Toe) tam maç + sıra doğrulama + kazanan çizgi + rematch + beraberlik
    const createXox = await emitAck(c1, 'room:create', {
      gameId: 'xox',
      authToken: reg1.token,
    });
    assert.strictEqual(createXox.ok, true);

    const xoxStart1 = waitForEvent(c1, 'game:started');
    const xoxStart2 = waitForEvent(c2, 'game:started');
    await emitAck(c2, 'room:join', {
      code: createXox.room.code,
      authToken: reg2.token,
    });
    const [x1Start, x2Start] = await Promise.all([xoxStart1, xoxStart2]);
    assert.strictEqual(x1Start.gameId, 'xox');
    assert.strictEqual(x1Start.state.isMyTurn, true);
    assert.strictEqual(x1Start.state.me.symbol, 'X');
    assert.strictEqual(x2Start.state.isMyTurn, false);
    assert.strictEqual(x2Start.state.me.symbol, 'O');

    // Sırası gelmeyen oyuncunun hamlesi reddedilmeli
    const illegalTurn = await emitAck(c2, 'game:action', {
      type: 'move',
      payload: { index: 0 },
    });
    assert.strictEqual(illegalTurn.ok, false);

    // X üst satırı kazansın: X(0), O(3), X(1), O(4), X(2)
    const xoxFinishP = waitForState(c1, (s) => s.phase === 'finished');
    const xoxStats1 = waitForEvent(c1, 'profile:stats_updated');
    const xoxStats2 = waitForEvent(c2, 'profile:stats_updated');

    assert.strictEqual((await emitAck(c1, 'game:action', { type: 'move', payload: { index: 0 } })).ok, true);
    // Dolu kareye hamle reddedilmeli
    assert.strictEqual((await emitAck(c2, 'game:action', { type: 'move', payload: { index: 0 } })).ok, false);
    assert.strictEqual((await emitAck(c2, 'game:action', { type: 'move', payload: { index: 3 } })).ok, true);
    assert.strictEqual((await emitAck(c1, 'game:action', { type: 'move', payload: { index: 1 } })).ok, true);
    assert.strictEqual((await emitAck(c2, 'game:action', { type: 'move', payload: { index: 4 } })).ok, true);
    assert.strictEqual((await emitAck(c1, 'game:action', { type: 'move', payload: { index: 2 } })).ok, true);

    const xoxEnd = await xoxFinishP;
    assert.deepStrictEqual(xoxEnd.winningLine, [0, 1, 2]);
    assert.strictEqual(xoxEnd.matchResult.outcome, 'win');
    assert.strictEqual(xoxEnd.me.score, 1);

    const [p1AfterXox, p2AfterXox] = await Promise.all([xoxStats1, xoxStats2]);
    assert.strictEqual(p1AfterXox.profile.games_played, 2);
    assert.strictEqual(p1AfterXox.profile.wins, 2);
    assert.strictEqual(p2AfterXox.profile.games_played, 2);
    assert.strictEqual(p2AfterXox.profile.wins, 0);
    console.log('✓ XOX kazanan çizgi, sıra/kare doğrulama ve istatistik güncellemesi doğrulandı');

    // 8. XOX Rematch -> başlangıç sırası c2'ye (X) geçmeli ve berabere test edilmeli
    const rematchReadyP = waitForState(c2, (s) => s.matchCount === 2 && s.phase === 'playing');
    await emitAck(c1, 'game:rematch');
    await emitAck(c2, 'game:rematch');
    const rematchStateC2 = await rematchReadyP;
    assert.strictEqual(rematchStateC2.isMyTurn, true);
    assert.strictEqual(rematchStateC2.me.symbol, 'X');
    assert.strictEqual(rematchStateC2.opponent.score, 1);

    // Berabere tahta: c2(X), c1(O)
    // X O X
    // X O O
    // O X X
    const drawMoves = [
      [c2, 0],
      [c1, 1],
      [c2, 2],
      [c1, 4],
      [c2, 3],
      [c1, 5],
      [c2, 7],
      [c1, 6],
      [c2, 8],
    ];
    const drawFinishP = waitForState(c2, (s) => s.phase === 'finished');
    const drawStats1 = waitForEvent(c1, 'profile:stats_updated');
    const drawStats2 = waitForEvent(c2, 'profile:stats_updated');

    for (const [sock, idx] of drawMoves) {
      const mv = await emitAck(sock, 'game:action', { type: 'move', payload: { index: idx } });
      assert.strictEqual(mv.ok, true);
    }

    const drawEnd = await drawFinishP;
    assert.strictEqual(drawEnd.matchResult.outcome, 'draw');
    assert.strictEqual(drawEnd.draws, 1);

    const [p1AfterDraw, p2AfterDraw] = await Promise.all([drawStats1, drawStats2]);
    assert.strictEqual(p1AfterDraw.profile.games_played, 3);
    assert.strictEqual(p1AfterDraw.profile.wins, 2);
    assert.strictEqual(p2AfterDraw.profile.games_played, 3);
    assert.strictEqual(p2AfterDraw.profile.wins, 0);
    console.log('✓ XOX Rematch (sıra değişimi), beraberlik ve istatistik güncellemesi doğrulandı');

    // 9. Bağlantı kopması bildirimi
    const disconnectNotif = waitForEvent(c1, 'room:opponent_left');
    c2.disconnect();
    const leftPayload = await disconnectNotif;
    assert.strictEqual(leftPayload.nickname, 'Mert314');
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
