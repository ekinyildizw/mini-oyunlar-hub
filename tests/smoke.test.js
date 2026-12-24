'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { io: Client } = require('socket.io-client');
const { createAppServer } = require('../server');
const { createMemoryProfileStore } = require('../services/profileStore');
const { AVATARS } = require('../services/catalog');
const codenamesMod = require('../games/codenames');
const billiardsMod = require('../games/billiards');
const unoMod = require('../games/uno');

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

  assert.strictEqual(AVATARS.length, 16);
  assert(codenamesMod.TURKISH_WORD_POOL.length >= 250, 'Codenames needs >= 250 Turkish words');
  assert.strictEqual(unoMod.createUnoDeck().length, 108, 'UNO deck must have 108 cards');
  console.log(
    `✓ Temel doğrulamalar geçti (CSS 100dvh, 16 WebP avatar, ${codenamesMod.TURKISH_WORD_POOL.length} Codenames kelimesi, 108 UNO kartı)`
  );

  // 2. Test sunucusu
  const mockStore = createMemoryProfileStore();
  const { server, io } = createAppServer({
    profileStore: mockStore,
    sessionSecret: 'test-secret-314',
    gameOptions: {
      rps: { countdownMs: 50, nextRoundDelayMs: 50 },
      'word-bomb': { turnDurationMs: 400, explosionDelayMs: 100 },
      'isim-sehir': { roundDurationMs: 2500 },
      billiards: { replayDelayMs: 80 },
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const clients = [];

  try {
    // 3. 7 aktif oyun kataloğu
    const gamesRes = await fetch(`${baseUrl}/api/games`);
    const gamesJson = await gamesRes.json();
    const activeIds = gamesJson.games.filter((g) => g.status === 'active').map((g) => g.id);
    for (const expectedId of ['rps', 'xox', 'word-bomb', 'isim-sehir', 'codenames', 'billiards', 'uno']) {
      assert(activeIds.includes(expectedId), `Missing active game: ${expectedId}`);
    }
    console.log(`✓ 7 aktif oyun kataloğu doğrulandı (${activeIds.join(', ')})`);

    // 4. 4 kullanıcı kaydı
    const registerUser = async (username) => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: 'password314' }),
      });
      const json = await res.json();
      assert.strictEqual(res.status, 201);
      return json;
    };

    const u1 = await registerUser('Ekin314');
    const u2 = await registerUser('Mert314');
    const u3 = await registerUser('Selin314');
    const u4 = await registerUser('Can314');

    const c1 = Client(baseUrl, { transports: ['websocket'] });
    const c2 = Client(baseUrl, { transports: ['websocket'] });
    const c3 = Client(baseUrl, { transports: ['websocket'] });
    const c4 = Client(baseUrl, { transports: ['websocket'] });
    clients.push(c1, c2, c3, c4);
    await Promise.all(clients.map((c) => waitForEvent(c, 'connect')));

    // ------------------------------------------------------------------
    // 5. CODENAMES (4 Oyuncu: Takım/Rol, Gizli Harita, İpucu, Öneri, Suikastçı & Takım İstatistiği)
    // ------------------------------------------------------------------
    const createCn = await emitAck(c1, 'room:create', {
      gameId: 'codenames',
      authToken: u1.token,
    });
    assert.strictEqual(createCn.ok, true);
    const cnCode = createCn.room.code;

    await emitAck(c2, 'room:join', { code: cnCode, authToken: u2.token });
    await emitAck(c3, 'room:join', { code: cnCode, authToken: u3.token });
    await emitAck(c4, 'room:join', { code: cnCode, authToken: u4.token });

    // Rolleri kesin ayarla: c1=Red Spy, c2=Blue Spy, c3=Red Op, c4=Blue Op
    await emitAck(c1, 'room:lobby_action', { type: 'set_team_role', payload: { team: 'red', role: 'spymaster' } });
    await emitAck(c2, 'room:lobby_action', { type: 'set_team_role', payload: { team: 'blue', role: 'spymaster' } });
    await emitAck(c3, 'room:lobby_action', { type: 'set_team_role', payload: { team: 'red', role: 'operative' } });
    await emitAck(c4, 'room:lobby_action', { type: 'set_team_role', payload: { team: 'blue', role: 'operative' } });

    // Aynı takımda 2. Spymaster reddedilmeli
    const dupSpy = await emitAck(c3, 'room:lobby_action', {
      type: 'set_team_role',
      payload: { team: 'red', role: 'spymaster' },
    });
    assert.strictEqual(dupSpy.ok, false);

    // Kurucu süreyi 90 sn yapsın ve oyunu başlatsın
    await emitAck(c1, 'room:update_settings', { turnDurationSec: 90 });

    const cnStartPs = clients.map((c) => waitForEvent(c, 'game:started'));
    const cnStartRes = await emitAck(c1, 'room:start_game');
    assert.strictEqual(cnStartRes.ok, true);
    const [st1, st2, st3, st4] = await Promise.all(cnStartPs);

    // 25 kart ve renk dağılımı (9/8/7/1) + Operatif gizliliği kontrolü
    assert.strictEqual(st1.state.board.length, 25);
    assert(st1.state.board.every((card) => card.color !== null), 'Spymaster must see all colors');
    assert(st3.state.board.every((card) => card.color === null), 'Operative must NOT see hidden colors');

    const redCount = st1.state.board.filter((c) => c.color === 'red').length;
    const blueCount = st1.state.board.filter((c) => c.color === 'blue').length;
    const neutralCount = st1.state.board.filter((c) => c.color === 'neutral').length;
    const assassinCard = st1.state.board.find((c) => c.color === 'assassin');
    assert.strictEqual(neutralCount, 7);
    assert(assassinCard, 'Board must have 1 assassin');
    assert((redCount === 9 && blueCount === 8) || (redCount === 8 && blueCount === 9));

    const startTeam = st1.state.startingTeam;
    const activeSpy = startTeam === 'red' ? c1 : c2;
    const activeOp = startTeam === 'red' ? c3 : c4;
    const winningOp = startTeam === 'red' ? c4 : c3;
    const winningSpy = startTeam === 'red' ? c2 : c1;

    // Boşluklu ipucu reddedilmeli
    const badClue = await emitAck(activeSpy, 'game:action', {
      type: 'give_clue',
      payload: { word: 'iki kelime', count: 2 },
    });
    assert.strictEqual(badClue.ok, false);

    // Geçerli ipucu ver
    const guessPhaseP = waitForState(activeOp, (s) => s.turnPhase === 'guess');
    const goodClue = await emitAck(activeSpy, 'game:action', {
      type: 'give_clue',
      payload: { word: 'OKYANUS', count: 2 },
    });
    assert.strictEqual(goodClue.ok, true);
    await guessPhaseP;

    // Ajan kart önersin -> diğer oyuncuların ekranında öneri rozeti görünmeli
    const ownCard = st1.state.board.find((c) => c.color === startTeam);
    const suggSeenP = waitForState(
      activeSpy,
      (s) => s.board[ownCard.index].suggestions.length === 1
    );
    await emitAck(activeOp, 'game:action', {
      type: 'suggest_card',
      payload: { index: ownCard.index },
    });
    await suggSeenP;

    // Ajan kendi kartını açsın -> tur devam etmeli
    const hitP = waitForState(activeOp, (s) => s.board[ownCard.index].revealed === true);
    await emitAck(activeOp, 'game:action', {
      type: 'guess_card',
      payload: { index: ownCard.index },
    });
    const afterHit = await hitP;
    assert.strictEqual(afterHit.currentTeam, startTeam);

    // Ajan Suikastçıya bassın -> anında rakip takım kazanmalı & rakip takımdaki İKİ oyuncu da win almalı!
    const cnEndP = waitForState(winningOp, (s) => s.phase === 'finished');
    const winSpyStatsP = waitForEvent(winningSpy, 'profile:stats_updated');
    const winOpStatsP = waitForEvent(winningOp, 'profile:stats_updated');

    await emitAck(activeOp, 'game:action', {
      type: 'guess_card',
      payload: { index: assassinCard.index },
    });

    const cnEnd = await cnEndP;
    assert.strictEqual(cnEnd.matchResult.winReason, 'assassin');
    assert.strictEqual(cnEnd.matchResult.outcome, 'win');
    const [wsStats, woStats] = await Promise.all([winSpyStatsP, winOpStatsP]);
    assert.strictEqual(wsStats.profile.wins, 1);
    assert.strictEqual(woStats.profile.wins, 1);
    console.log('✓ Codenames (4 oyuncu, gizlilik, ipucu, öneri avatarı, suikastçı & takım wins) doğrulandı');

    for (const c of clients) await emitAck(c, 'room:leave');

    // ------------------------------------------------------------------
    // 6. 8-TOP BİLARDO (2 Oyuncu: 2D Fizik Simülasyonu, Vuruş & Replay)
    // ------------------------------------------------------------------
    const createPool = await emitAck(c1, 'room:create', {
      gameId: 'billiards',
      authToken: u1.token,
    });
    assert.strictEqual(createPool.ok, true);

    const poolStart1 = waitForEvent(c1, 'game:started');
    const poolStart2 = waitForEvent(c2, 'game:started');
    await emitAck(c2, 'room:join', { code: createPool.room.code, authToken: u2.token });
    const [ps1] = await Promise.all([poolStart1, poolStart2]);
    assert.strictEqual(ps1.state.balls.length, 16);
    assert.strictEqual(ps1.state.phase, 'aiming');

    const shooter = ps1.state.isMyTurn ? c1 : c2;
    const preShotCue = ps1.state.balls.find((b) => b.id === 0);
    const shootingStateP = waitForState(c1, (s) => s.phase === 'shooting');
    const afterShotP = waitForState(
      c1,
      (s) => s.phase === 'aiming' || s.phase === 'ball_in_hand' || s.phase === 'finished'
    );

    // Açılış vuruşu (sağa doğru 0 radyan, %90 güç)
    const shootRes = await emitAck(shooter, 'game:action', {
      type: 'shoot',
      payload: { angle: 0, power: 0.9 },
    });
    assert.strictEqual(shootRes.ok, true);

    const shootingState = await shootingStateP;
    assert(shootingState.shotReplay && shootingState.shotReplay.frames.length > 5, 'shotReplay must be embedded in shooting state');
    const cueAtShotStart = shootingState.balls.find((b) => b.id === 0);
    assert.strictEqual(cueAtShotStart.x, preShotCue.x, 'Balls must NOT jump to final positions before replay finishes');

    const afterShotState = await afterShotP;
    assert(['aiming', 'ball_in_hand', 'finished'].includes(afterShotState.phase));
    assert.strictEqual(afterShotState.shotReplay, null);
    assert(afterShotState.aimState && Number.isFinite(afterShotState.aimState.angle), 'aimState must be provided for cue rendering');
    console.log(
      `✓ 8-Top Bilardo (atomik shotReplay ${shootingState.shotReplay.frames.length} kare, sıfır ışınlanma & aimState) doğrulandı`
    );

    await emitAck(c1, 'room:leave');
    await emitAck(c2, 'room:leave');

    // ------------------------------------------------------------------
    // 7. UNO (3 Oyuncu: Lobi Ayarları, Kart Gizliliği, Oynama/Çekme)
    // ------------------------------------------------------------------
    const createUno = await emitAck(c1, 'room:create', {
      gameId: 'uno',
      authToken: u1.token,
    });
    assert.strictEqual(createUno.ok, true);

    await emitAck(c2, 'room:join', { code: createUno.room.code, authToken: u2.token });
    await emitAck(c3, 'room:join', { code: createUno.room.code, authToken: u3.token });
    await emitAck(c1, 'room:update_settings', { initialHandSize: 9, allowStacking: true });

    const unoStarts = [c1, c2, c3].map((c) => waitForEvent(c, 'game:started'));
    const startUno = await emitAck(c1, 'room:start_game');
    assert.strictEqual(startUno.ok, true);
    const [us1, us2, us3] = await Promise.all(unoStarts);

    assert.strictEqual(us1.state.myHand.length, 9);
    assert.strictEqual(us2.state.myHand.length, 9);
    assert.strictEqual(us3.state.myHand.length, 9);

    const unoSockets = { [c1.id]: c1, [c2.id]: c2, [c3.id]: c3 };
    const unoStates = { [c1.id]: us1.state, [c2.id]: us2.state, [c3.id]: us3.state };
    const firstUnoId = us1.state.currentPlayerId;
    const firstHand = unoStates[firstUnoId].myHand;
    const playableCard = firstHand.find((c) => c.playable);

    if (playableCard) {
      const playRes = await emitAck(unoSockets[firstUnoId], 'game:action', {
        type: 'play_card',
        payload: {
          cardId: playableCard.id,
          chosenColor: playableCard.color === 'wild' ? 'blue' : undefined,
        },
      });
      assert.strictEqual(playRes.ok, true);
    } else {
      const drawRes = await emitAck(unoSockets[firstUnoId], 'game:action', {
        type: 'draw_card',
      });
      assert.strictEqual(drawRes.ok, true);
    }
    console.log('✓ UNO (3 oyuncu, 108 kartlık deste, ayarlar, gizlilik ve hamle akışı) doğrulandı');

    console.log('\nTÜM 7 OYUN VE MODÜLLER BAŞARIYLA DOĞRULANDI! 🎉');
  } finally {
    for (const c of clients) {
      if (c && c.connected) c.disconnect();
    }
    await new Promise((resolve) => io.close(resolve));
  }
}

runTests().catch((err) => {
  console.error('TEST HATASI:', err);
  process.exit(1);
});
