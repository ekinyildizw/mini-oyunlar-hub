'use strict';

const TABLE_W = 900;
const TABLE_H = 450;
const RAIL = 34;
const BALL_R = 13;
const POCKET_CAPTURE_R = 24;

const POCKETS = [
  { x: RAIL + 2, y: RAIL + 2 },
  { x: TABLE_W / 2, y: RAIL - 4 },
  { x: TABLE_W - RAIL - 2, y: RAIL + 2 },
  { x: RAIL + 2, y: TABLE_H - RAIL - 2 },
  { x: TABLE_W / 2, y: TABLE_H - RAIL + 4 },
  { x: TABLE_W - RAIL - 2, y: TABLE_H - RAIL - 2 },
];

const MAX_SHOT_SPEED = 24;
const FRICTION = 0.986;
const STOP_SPEED = 0.08;
const WALL_RESTITUTION = 0.86;
const BALL_RESTITUTION = 0.94;
const MAX_SIM_STEPS = 420;

function getBallGroup(id) {
  if (id === 0) return 'cue';
  if (id === 8) return 'eight';
  return id >= 1 && id <= 7 ? 'solids' : 'stripes';
}

function createInitialRack() {
  const balls = [];
  balls.push({ id: 0, x: 230, y: TABLE_H / 2, vx: 0, vy: 0, potted: false });

  // 15 topluk standart 8-Top üçgeni (köşelerde 1 düz + 1 çizgili, ortada 8 numara)
  const rackOrder = [
    1,
    9, 2,
    3, 8, 10,
    11, 4, 12, 5,
    6, 13, 7, 14, 15,
  ];

  const startX = 640;
  const startY = TABLE_H / 2;
  const spacing = BALL_R * 2 + 1.2;
  const dx = spacing * Math.cos(Math.PI / 6);

  let idx = 0;
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col <= row; col += 1) {
      const id = rackOrder[idx];
      idx += 1;
      const x = startX + row * dx;
      const y = startY + (col - row / 2) * spacing;
      balls.push({ id, x, y, vx: 0, vy: 0, potted: false });
    }
  }

  return balls;
}

function isSpotClear(balls, x, y, ignoreId = 0) {
  if (
    x < RAIL + BALL_R + 2 ||
    x > TABLE_W - RAIL - BALL_R - 2 ||
    y < RAIL + BALL_R + 2 ||
    y > TABLE_H - RAIL - BALL_R - 2
  ) {
    return false;
  }
  const minDist = BALL_R * 2 + 2;
  for (const b of balls) {
    if (b.potted || b.id === ignoreId) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < minDist) return false;
  }
  return true;
}

function findSafeCueSpot(balls) {
  const candidates = [
    { x: 230, y: TABLE_H / 2 },
    { x: 230, y: TABLE_H / 2 - 48 },
    { x: 230, y: TABLE_H / 2 + 48 },
    { x: 180, y: TABLE_H / 2 },
    { x: 280, y: TABLE_H / 2 },
  ];
  for (const pt of candidates) {
    if (isSpotClear(balls, pt.x, pt.y, 0)) return pt;
  }
  for (let x = 140; x <= 760; x += 34) {
    for (let y = 90; y <= 360; y += 34) {
      if (isSpotClear(balls, x, y, 0)) return { x, y };
    }
  }
  return { x: 230, y: TABLE_H / 2 };
}

function computeDefaultAimAngle(balls, playerGroup) {
  const cue = balls.find((b) => b.id === 0 && !b.potted);
  if (!cue) return 0;

  // Uygun hedef toplardan en yakınına otomatik nişan al
  let targets = balls.filter((b) => {
    if (b.potted || b.id === 0) return false;
    if (!playerGroup) return b.id !== 8;
    return getBallGroup(b.id) === playerGroup;
  });

  if (targets.length === 0) {
    targets = balls.filter((b) => !b.potted && b.id === 8);
  }
  if (targets.length === 0) {
    targets = balls.filter((b) => !b.potted && b.id !== 0);
  }

  let best = null;
  let bestDist = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - cue.x, t.y - cue.y);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }

  return best ? Math.atan2(best.y - cue.y, best.x - cue.x) : 0;
}

function snapshotFrame(balls) {
  const frame = [];
  for (const b of balls) {
    if (!b.potted) {
      frame.push([b.id, Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10]);
    }
  }
  return frame;
}

/**
 * Sunucu taraflı 2D deterministik bilardo fizik simülasyonu.
 * Sadece vuruş anında (angle, power) çalışır; akıcı keyframe'ler üretir ve istemci 60 FPS interpole eder.
 */
function simulateShot(initialBalls, angle, power) {
  const balls = initialBalls.map((b) => ({ ...b, vx: 0, vy: 0 }));
  const cue = balls.find((b) => b.id === 0);
  if (!cue || cue.potted) {
    return { balls, frames: [], pottedThisShot: [], firstHitId: null };
  }

  const clampedPower = Math.max(0.08, Math.min(1, Number(power) || 0.5));
  const speed = clampedPower * MAX_SHOT_SPEED;
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;

  const frames = [snapshotFrame(balls)];
  const pottedThisShot = [];
  let firstHitId = null;

  const substeps = 2;

  for (let step = 0; step < MAX_SIM_STEPS; step += 1) {
    let anyMoving = false;

    for (let sub = 0; sub < substeps; sub += 1) {
      for (const b of balls) {
        if (b.potted) continue;
        b.x += b.vx / substeps;
        b.y += b.vy / substeps;

        let fellInPocket = false;
        for (const p of POCKETS) {
          if (Math.hypot(b.x - p.x, b.y - p.y) <= POCKET_CAPTURE_R) {
            b.potted = true;
            b.vx = 0;
            b.vy = 0;
            pottedThisShot.push(b.id);
            fellInPocket = true;
            break;
          }
        }
        if (fellInPocket) continue;

        const minX = RAIL + BALL_R;
        const maxX = TABLE_W - RAIL - BALL_R;
        const minY = RAIL + BALL_R;
        const maxY = TABLE_H - RAIL - BALL_R;

        if (b.x < minX) {
          b.x = minX;
          b.vx = Math.abs(b.vx) * WALL_RESTITUTION;
        } else if (b.x > maxX) {
          b.x = maxX;
          b.vx = -Math.abs(b.vx) * WALL_RESTITUTION;
        }

        if (b.y < minY) {
          b.y = minY;
          b.vy = Math.abs(b.vy) * WALL_RESTITUTION;
        } else if (b.y > maxY) {
          b.y = maxY;
          b.vy = -Math.abs(b.vy) * WALL_RESTITUTION;
        }
      }

      for (let i = 0; i < balls.length; i += 1) {
        const a = balls[i];
        if (a.potted) continue;
        for (let j = i + 1; j < balls.length; j += 1) {
          const b = balls[j];
          if (b.potted) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = BALL_R * 2;

          if (dist > 0 && dist < minDist) {
            if (firstHitId === null) {
              if (a.id === 0) firstHitId = b.id;
              else if (b.id === 0) firstHitId = a.id;
            }

            const nx = dx / dist;
            const ny = dy / dist;

            const overlap = (minDist - dist) / 2;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal < 0) {
              const impulse = (-(1 + BALL_RESTITUTION) * velAlongNormal) / 2;
              a.vx -= impulse * nx;
              a.vy -= impulse * ny;
              b.vx += impulse * nx;
              b.vy += impulse * ny;
            }
          }
        }
      }
    }

    for (const b of balls) {
      if (b.potted) continue;
      b.vx *= FRICTION;
      b.vy *= FRICTION;
      const spd = Math.hypot(b.vx, b.vy);
      if (spd < STOP_SPEED) {
        b.vx = 0;
        b.vy = 0;
      } else {
        anyMoving = true;
      }
    }

    // Her 2 adımda 1 keyframe (~30fps örnekleme) -> çok akıcı 60fps interpolasyon
    if (step % 2 === 0 || !anyMoving) {
      frames.push(snapshotFrame(balls));
    }

    if (!anyMoving) break;
  }

  return { balls, frames, pottedThisShot, firstHitId };
}

class BilliardsSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;
    this.customReplayDelayMs =
      typeof options.replayDelayMs === 'number' ? options.replayDelayMs : null;

    this.timers = new Set();
    this.destroyed = false;
    this.matchCount = 0;
    this.scores = {};
    this.startingIndex = 0;
    this.shotCounter = 0;

    for (const p of this.room.players) {
      this.scores[p.id] = 0;
    }

    this.startNewMatch();
  }

  schedule(fn, delayMs) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.destroyed) fn();
    }, delayMs);
    this.timers.add(t);
    return t;
  }

  clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  startNewMatch() {
    this.clearTimers();
    this.matchCount += 1;
    this.balls = createInitialRack();
    this.phase = 'aiming'; // 'aiming' | 'shooting' | 'ball_in_hand' | 'finished'
    this.groups = {};
    this.winnerId = null;
    this.winReason = null;
    this.rematchRequests = new Set();
    this.activeReplay = null;
    this.lastShotMessage = 'Açılış vuruşu! Masada nişan al ve gücü ayarlayıp vur.';

    const starter = this.room.players[this.startingIndex % this.room.players.length];
    this.currentTurnId = starter ? starter.id : null;
    this.aimState = {
      angle: computeDefaultAimAngle(this.balls, null),
      power: 0.72,
    };
  }

  getPlayer(id) {
    return this.room.players.find((p) => p.id === id) || null;
  }

  getOpponent(id) {
    return this.room.players.find((p) => p.id !== id) || null;
  }

  getRemainingIdsForGroup(group) {
    if (!group) return [];
    return this.balls
      .filter((b) => !b.potted && getBallGroup(b.id) === group)
      .map((b) => b.id);
  }

  countRemainingForGroup(group) {
    if (!group) return 7;
    return this.getRemainingIdsForGroup(group).length;
  }

  handleAction(playerId, type, payload = {}) {
    if (this.destroyed) return { ok: false, error: 'Oyun oturumu sonlandı.' };
    if (!this.getPlayer(playerId)) return { ok: false, error: 'Bu odada oyuncu değilsin.' };

    if (type === 'aim') {
      if (this.phase !== 'aiming' || this.currentTurnId !== playerId) return { ok: true };
      const angle = Number(payload.angle);
      const power = Number(payload.power);
      if (Number.isFinite(angle)) this.aimState.angle = angle;
      if (Number.isFinite(power)) this.aimState.power = Math.max(0.08, Math.min(1, power));

      const opp = this.getOpponent(playerId);
      if (opp) {
        this.emitToPlayer(opp.id, 'game:event', {
          type: 'opponent_aim',
          data: { ...this.aimState },
        });
      }
      return { ok: true };
    }

    if (type === 'place_cue') {
      return this.handlePlaceCue(playerId, payload);
    }

    if (type === 'shoot') {
      return this.handleShoot(playerId, payload);
    }

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  handlePlaceCue(playerId, { x, y } = {}) {
    if (this.phase !== 'ball_in_hand' || this.currentTurnId !== playerId) {
      return { ok: false, error: 'Şu anda el topu yerleştirilemez.' };
    }

    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
      return { ok: false, error: 'Geçersiz konum.' };
    }

    if (!isSpotClear(this.balls, nx, ny, 0)) {
      return { ok: false, error: 'Beyaz topu başka topların üzerine veya bant dışına koyamazsın.' };
    }

    const cue = this.balls.find((b) => b.id === 0);
    if (cue) {
      cue.x = nx;
      cue.y = ny;
      cue.potted = false;
      cue.vx = 0;
      cue.vy = 0;
    }

    this.phase = 'aiming';
    this.aimState = {
      angle: computeDefaultAimAngle(this.balls, this.groups[playerId] || null),
      power: 0.65,
    };
    this.lastShotMessage = 'Beyaz top yerleştirildi. Şimdi vuruşunu yap!';
    this.broadcastState();
    return { ok: true };
  }

  handleShoot(playerId, { angle, power } = {}) {
    if (this.phase !== 'aiming') {
      return { ok: false, error: 'Şu anda vuruş yapılamaz.' };
    }
    if (this.currentTurnId !== playerId) {
      return { ok: false, error: 'Vuruş sırası sende değil.' };
    }

    const numAngle = Number(angle);
    const numPower = Number(power);
    if (!Number.isFinite(numAngle) || !Number.isFinite(numPower)) {
      return { ok: false, error: 'Geçersiz vuruş açısı veya gücü.' };
    }

    const shooter = this.getPlayer(playerId);
    const opponent = this.getOpponent(playerId);
    const shooterGroupBefore = this.groups[playerId] || null;
    const remainingOwnBefore = this.countRemainingForGroup(shooterGroupBefore);

    // Vuruş öncesi konumları koru: animasyon bitene kadar istemciler final konuma zıplamaz!
    const ballsBeforeShot = this.balls.map((b) => ({ ...b }));
    const sim = simulateShot(ballsBeforeShot, numAngle, numPower);
    const ballsAfterShot = sim.balls;

    const cuePotted = sim.pottedThisShot.includes(0);
    const eightPotted = sim.pottedThisShot.includes(8);
    const nonCuePotted = sim.pottedThisShot.filter((id) => id !== 0 && id !== 8);

    let nextPhase = 'aiming';
    let nextTurnId = opponent ? opponent.id : playerId;
    let message = '';
    let matchWinnerId = null;
    let winReason = null;
    const nextGroups = { ...this.groups };

    if (eightPotted) {
      const canLegallyPotEight = shooterGroupBefore !== null && remainingOwnBefore === 0;
      if (canLegallyPotEight && !cuePotted) {
        matchWinnerId = playerId;
        winReason = 'eight_potted';
        message = `🎱 ${shooter.nickname} 8 numaralı siyah topu tertemiz sokarak maçı kazandı!`;
      } else {
        matchWinnerId = opponent ? opponent.id : null;
        winReason = cuePotted ? 'scratch_on_eight' : 'early_eight';
        message = cuePotted
          ? `⚠️ ${shooter.nickname} 8 numarayla birlikte beyaz topu soktu! ${opponent.nickname} kazandı!`
          : `⚠️ ${shooter.nickname} 8 numaralı topu erken soktu! ${opponent.nickname} kazandı!`;
      }
      nextPhase = 'finished';
    } else {
      let foul = false;
      let foulReason = '';

      if (cuePotted) {
        foul = true;
        foulReason = 'Beyaz top deliğe girdi (Faul)';
      } else if (sim.firstHitId === null) {
        foul = true;
        foulReason = 'Hiçbir topa temas edilmedi (Faul)';
      } else if (shooterGroupBefore !== null) {
        const hitGroup = getBallGroup(sim.firstHitId);
        const mustHitEight = remainingOwnBefore === 0;
        if (mustHitEight && hitGroup !== 'eight') {
          foul = true;
          foulReason = 'Önce 8 numaralı topa vurulmalıydı (Faul)';
        } else if (!mustHitEight && hitGroup !== shooterGroupBefore) {
          foul = true;
          foulReason = 'Önce kendi grubundaki bir topa vurulmalıydı (Faul)';
        }
      }

      if (!foul && shooterGroupBefore === null && nonCuePotted.length > 0) {
        const assigned = getBallGroup(nonCuePotted[0]);
        if (assigned === 'solids' || assigned === 'stripes') {
          nextGroups[playerId] = assigned;
          if (opponent) {
            nextGroups[opponent.id] = assigned === 'solids' ? 'stripes' : 'solids';
          }
        }
      }

      const activeGroup = nextGroups[playerId] || null;
      const pottedOwn = nonCuePotted.some((id) =>
        activeGroup ? getBallGroup(id) === activeGroup : true
      );

      if (foul) {
        const cue = ballsAfterShot.find((b) => b.id === 0);
        if (cue && cue.potted) {
          const spot = findSafeCueSpot(ballsAfterShot);
          cue.x = spot.x;
          cue.y = spot.y;
          cue.potted = false;
        }
        nextPhase = 'ball_in_hand';
        nextTurnId = opponent ? opponent.id : playerId;
        message = `⚠️ ${foulReason}! ${opponent.nickname} el topu (ball-in-hand) kazandı.`;
      } else if (pottedOwn) {
        nextPhase = 'aiming';
        nextTurnId = playerId;
        message = `🔥 ${shooter.nickname} topu deliğe soktu! Sıra devam ediyor.`;
      } else {
        nextPhase = 'aiming';
        nextTurnId = opponent ? opponent.id : playerId;
        message = `Sıra ${opponent.nickname} oyuncusuna geçti.`;
      }
    }

    // İstemci animasyon süresi + sunucu tarafında +260ms güvenli bekleme payı
    const animDurationMs =
      this.customReplayDelayMs !== null
        ? this.customReplayDelayMs
        : Math.max(550, Math.min(3400, sim.frames.length * 28));
    const serverHoldMs =
      this.customReplayDelayMs !== null ? this.customReplayDelayMs : animDurationMs + 260;

    this.shotCounter += 1;
    this.phase = 'shooting';
    // ÖNEMLİ: `this.balls` vuruş süresince BAŞLANGIÇ konumunda kalır, replay doğrudan state içinden gönderilir!
    this.balls = ballsBeforeShot;
    this.activeReplay = {
      shotId: this.shotCounter,
      frames: sim.frames,
      durationMs: animDurationMs,
      pottedThisShot: sim.pottedThisShot,
    };

    this.broadcastState();
    // Geriye dönük olay uyumu (testler ve dinleyiciler için)
    this.broadcastEvent('shot_replay', this.activeReplay);

    this.schedule(() => {
      this.balls = ballsAfterShot;
      this.groups = nextGroups;
      this.activeReplay = null;
      this.lastShotMessage = message;

      if (nextPhase === 'finished') {
        this.phase = 'finished';
        this.winnerId = matchWinnerId;
        this.winReason = winReason;
        if (matchWinnerId) {
          this.scores[matchWinnerId] = (this.scores[matchWinnerId] || 0) + 1;
        }
        this.broadcastState();
        if (this.onMatchEnd) {
          this.onMatchEnd({
            gameId: 'billiards',
            winnerId: this.winnerId,
            isDraw: false,
            players: this.room.players,
          });
        }
      } else {
        this.phase = nextPhase;
        this.currentTurnId = nextTurnId;
        this.aimState = {
          angle: computeDefaultAimAngle(this.balls, this.groups[nextTurnId] || null),
          power: 0.65,
        };
        this.broadcastState();
      }
    }, serverHoldMs);

    return { ok: true };
  }

  requestRematch(playerId) {
    if (this.destroyed) return { ok: false, error: 'Oyun oturumu sonlandı.' };
    if (this.phase !== 'finished') return { ok: false, error: 'Maç henüz bitmedi.' };

    this.rematchRequests.add(playerId);
    const allReady =
      this.room.players.length === 2 &&
      this.room.players.every((p) => this.rematchRequests.has(p.id));

    if (allReady) {
      this.startingIndex = (this.startingIndex + 1) % this.room.players.length;
      this.startNewMatch();
      this.broadcastEvent('rematch_started', { matchCount: this.matchCount });
      this.broadcastState();
      return { ok: true, restarted: true };
    }

    this.broadcastState();
    return { ok: true, restarted: false };
  }

  getStateForPlayer(playerId) {
    const me = this.getPlayer(playerId);
    const opp = this.getOpponent(playerId);
    const myGroup = me ? this.groups[me.id] || null : null;
    const oppGroup = opp ? this.groups[opp.id] || null : null;

    return {
      gameId: 'billiards',
      matchCount: this.matchCount,
      phase: this.phase,
      table: { width: TABLE_W, height: TABLE_H, rail: RAIL, ballR: BALL_R, pockets: POCKETS },
      currentTurnId: this.currentTurnId,
      isMyTurn:
        (this.phase === 'aiming' || this.phase === 'ball_in_hand') &&
        this.currentTurnId === playerId,
      aimState: { ...this.aimState },
      shotReplay: this.phase === 'shooting' ? this.activeReplay : null,
      lastShotMessage: this.lastShotMessage,
      balls: this.balls.map((b) => ({
        id: b.id,
        x: Math.round(b.x * 10) / 10,
        y: Math.round(b.y * 10) / 10,
        potted: b.potted,
      })),
      me: me
        ? {
            id: me.id,
            nickname: me.nickname,
            avatar: me.avatar,
            frameColor: me.frameColor,
            group: myGroup,
            remainingIds: this.getRemainingIdsForGroup(myGroup),
            remaining: this.countRemainingForGroup(myGroup),
            score: this.scores[me.id] || 0,
          }
        : null,
      opponent: opp
        ? {
            id: opp.id,
            nickname: opp.nickname,
            avatar: opp.avatar,
            frameColor: opp.frameColor,
            group: oppGroup,
            remainingIds: this.getRemainingIdsForGroup(oppGroup),
            remaining: this.countRemainingForGroup(oppGroup),
            score: this.scores[opp.id] || 0,
          }
        : null,
      matchResult:
        this.phase === 'finished'
          ? {
              winnerId: this.winnerId,
              winReason: this.winReason,
              outcome: this.winnerId === playerId ? 'win' : 'lose',
            }
          : null,
      rematch: {
        myRequested: this.rematchRequests.has(playerId),
        opponentRequested: opp ? this.rematchRequests.has(opp.id) : false,
      },
    };
  }

  broadcastState() {
    if (this.destroyed) return;
    for (const player of this.room.players) {
      this.emitToPlayer(player.id, 'game:state', this.getStateForPlayer(player.id));
    }
  }

  broadcastEvent(type, data = {}) {
    if (this.destroyed) return;
    for (const player of this.room.players) {
      this.emitToPlayer(player.id, 'game:event', { type, data });
    }
  }

  destroy() {
    this.destroyed = true;
    this.clearTimers();
  }
}

module.exports = {
  meta: {
    id: 'billiards',
    name: '8-Top Bilardo',
    shortDescription: '60 FPS 2D Canvas fizik motorlu online bilardo! Düz veya çizgili toplarını temizle, 8 numarayla bitir.',
    description:
      '2 kişilik gerçek zamanlı 8-Top Bilardo. Fare veya parmakla nişan al, vuruş gücünü ayarla, faulde El Topu kazan ve siyah 8 numaralı topla zaferi al!',
    icon: '🎱',
    coverStyle: 'pool',
    minPlayers: 2,
    maxPlayers: 2,
    manualStart: false,
    status: 'active',
    badge: '2 Oyuncu • 2D Fizik',
    rules: [
      'İlk deliğe giren top Düz (1–7) veya Çizgili (9–15) grubunu belirler.',
      'Kendi toplarını bitirdikten sonra 8 numaralı siyah topu sokan kazanır (erken sokan kaybeder).',
      'Beyaz top deliğe girerse faul olur; rakibin beyaz topu masada istediği yere sürükleyip bırakabilir.',
    ],
  },
  simulateShot,
  createSession(room, emitToPlayer, options) {
    return new BilliardsSession(room, emitToPlayer, options);
  },
};
