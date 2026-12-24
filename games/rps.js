'use strict';

const VALID_CHOICES = new Set(['rock', 'paper', 'scissors']);

const CHOICE_META = {
  rock: { id: 'rock', label: 'Taş' },
  paper: { id: 'paper', label: 'Kağıt' },
  scissors: { id: 'scissors', label: 'Makas' },
};

const BEATS = {
  rock: 'scissors',
  paper: 'rock',
  scissors: 'paper',
};

const DEFAULT_TARGET_SCORE = 3;
const DEFAULT_COUNTDOWN_MS = 1400;
const DEFAULT_NEXT_ROUND_DELAY_MS = 2800;

/**
 * Pure server-side winner evaluation for Rock-Paper-Scissors.
 * Returns 'draw', 'p1', or 'p2'.
 */
function evaluateRound(choice1, choice2) {
  if (choice1 === choice2) return 'draw';
  return BEATS[choice1] === choice2 ? 'p1' : 'p2';
}

class RpsSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.targetScore = options.targetScore || DEFAULT_TARGET_SCORE;
    this.countdownMs =
      typeof options.countdownMs === 'number'
        ? options.countdownMs
        : DEFAULT_COUNTDOWN_MS;
    this.nextRoundDelayMs =
      typeof options.nextRoundDelayMs === 'number'
        ? options.nextRoundDelayMs
        : DEFAULT_NEXT_ROUND_DELAY_MS;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;

    this.timers = new Set();
    this.destroyed = false;

    this.resetMatchState();
  }

  resetMatchState() {
    this.clearTimers();
    this.round = 1;
    this.phase = 'choosing'; // 'choosing' | 'countdown' | 'round_result' | 'finished'
    this.choices = {};
    this.scores = {};
    this.history = [];
    this.lastRound = null;
    this.matchWinnerId = null;
    this.rematchRequests = new Set();
    this.matchCount = (this.matchCount || 0) + 1;

    for (const player of this.room.players) {
      this.scores[player.id] = 0;
    }
  }

  schedule(fn, delayMs) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.destroyed) {
        fn();
      }
    }, delayMs);
    this.timers.add(timer);
    return timer;
  }

  clearTimers() {
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  start() {
    this.broadcastState();
  }

  getOpponent(playerId) {
    return this.room.players.find((p) => p.id !== playerId) || null;
  }

  getPlayer(playerId) {
    return this.room.players.find((p) => p.id === playerId) || null;
  }

  getStateForPlayer(playerId) {
    const me = this.getPlayer(playerId);
    const opponent = this.getOpponent(playerId);

    const myChoice = this.choices[playerId] || null;
    const opponentHasChosen = opponent ? Boolean(this.choices[opponent.id]) : false;

    // Opponent's actual choice is NEVER exposed during 'choosing' or 'countdown'
    const showRoundChoices =
      this.phase === 'round_result' || this.phase === 'finished';

    let lastRoundForPlayer = null;
    if (this.lastRound && showRoundChoices) {
      const outcome =
        this.lastRound.winnerId === null
          ? 'draw'
          : this.lastRound.winnerId === playerId
            ? 'win'
            : 'lose';

      lastRoundForPlayer = {
        round: this.lastRound.round,
        myChoice: this.lastRound.choices[playerId] || null,
        opponentChoice: opponent ? this.lastRound.choices[opponent.id] || null : null,
        winnerId: this.lastRound.winnerId,
        outcome,
      };
    }

    const historyForPlayer = this.history.map((item) => ({
      round: item.round,
      myChoice: item.choices[playerId] || null,
      opponentChoice: opponent ? item.choices[opponent.id] || null : null,
      outcome:
        item.winnerId === null
          ? 'draw'
          : item.winnerId === playerId
            ? 'win'
            : 'lose',
    }));

    return {
      gameId: 'rps',
      matchCount: this.matchCount,
      round: this.round,
      targetScore: this.targetScore,
      phase: this.phase,
      countdownMs: this.countdownMs,
      nextRoundDelayMs: this.nextRoundDelayMs,
      me: me
        ? {
            id: me.id,
            nickname: me.nickname,
            avatar: me.avatar,
            frameColor: me.frameColor,
            score: this.scores[me.id] || 0,
          }
        : null,
      opponent: opponent
        ? {
            id: opponent.id,
            nickname: opponent.nickname,
            avatar: opponent.avatar,
            frameColor: opponent.frameColor,
            score: this.scores[opponent.id] || 0,
            hasChosen: opponentHasChosen,
          }
        : null,
      myChoice,
      lastRound: lastRoundForPlayer,
      history: historyForPlayer,
      matchResult:
        this.phase === 'finished'
          ? {
              winnerId: this.matchWinnerId,
              outcome: this.matchWinnerId === playerId ? 'win' : 'lose',
            }
          : null,
      rematch: {
        myRequested: this.rematchRequests.has(playerId),
        opponentRequested: opponent ? this.rematchRequests.has(opponent.id) : false,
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

  handleAction(playerId, type, payload = {}) {
    if (this.destroyed) {
      return { ok: false, error: 'Oyun oturumu sonlandı.' };
    }

    if (type === 'choose') {
      return this.handleChoice(playerId, payload.choice);
    }

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  handleChoice(playerId, choice) {
    if (this.phase !== 'choosing') {
      return { ok: false, error: 'Şu anda seçim yapılamaz.' };
    }

    if (!this.getPlayer(playerId)) {
      return { ok: false, error: 'Bu odada oyuncu değilsin.' };
    }

    if (!VALID_CHOICES.has(choice)) {
      return { ok: false, error: 'Geçersiz seçim.' };
    }

    if (this.choices[playerId]) {
      return { ok: false, error: 'Bu tur için seçimini zaten yaptın.' };
    }

    this.choices[playerId] = choice;

    const bothChosen =
      this.room.players.length === 2 &&
      this.room.players.every((p) => Boolean(this.choices[p.id]));

    if (!bothChosen) {
      this.broadcastState();
      return { ok: true };
    }

    // Both players locked in: enter synchronized countdown phase (choices stay hidden!)
    this.phase = 'countdown';
    this.broadcastState();

    this.schedule(() => {
      this.resolveRound();
    }, this.countdownMs);

    return { ok: true };
  }

  resolveRound() {
    if (this.destroyed || this.room.players.length < 2) return;

    const [p1, p2] = this.room.players;
    const c1 = this.choices[p1.id];
    const c2 = this.choices[p2.id];

    const evalResult = evaluateRound(c1, c2);
    let winnerId = null;

    if (evalResult === 'p1') {
      winnerId = p1.id;
      this.scores[p1.id] = (this.scores[p1.id] || 0) + 1;
    } else if (evalResult === 'p2') {
      winnerId = p2.id;
      this.scores[p2.id] = (this.scores[p2.id] || 0) + 1;
    }

    const roundSummary = {
      round: this.round,
      choices: {
        [p1.id]: c1,
        [p2.id]: c2,
      },
      winnerId,
    };

    this.lastRound = roundSummary;
    this.history.push(roundSummary);

    // Check if someone reached targetScore (first to 3 wins)
    if (winnerId && this.scores[winnerId] >= this.targetScore) {
      this.phase = 'finished';
      this.matchWinnerId = winnerId;
      this.broadcastState();
      if (this.onMatchEnd) {
        this.onMatchEnd({
          gameId: 'rps',
          winnerId,
          isDraw: false,
          players: this.room.players,
        });
      }
      return;
    }

    this.phase = 'round_result';
    this.broadcastState();

    this.schedule(() => {
      this.round += 1;
      this.choices = {};
      this.phase = 'choosing';
      this.broadcastState();
    }, this.nextRoundDelayMs);
  }

  requestRematch(playerId) {
    if (this.destroyed) {
      return { ok: false, error: 'Oyun oturumu sonlandı.' };
    }

    if (this.phase !== 'finished') {
      return { ok: false, error: 'Tekrar oyna yalnızca maç bitince kullanılabilir.' };
    }

    if (!this.getPlayer(playerId)) {
      return { ok: false, error: 'Bu odada oyuncu değilsin.' };
    }

    this.rematchRequests.add(playerId);

    const allReady =
      this.room.players.length === 2 &&
      this.room.players.every((p) => this.rematchRequests.has(p.id));

    if (allReady) {
      this.resetMatchState();
      this.broadcastEvent('rematch_started', { matchCount: this.matchCount });
      this.broadcastState();
      return { ok: true, restarted: true };
    }

    this.broadcastState();
    return { ok: true, restarted: false };
  }

  destroy() {
    this.destroyed = true;
    this.clearTimers();
  }
}

module.exports = {
  meta: {
    id: 'rps',
    name: 'Taş-Kağıt-Makas',
    shortDescription: 'Hızlı refleks ve akıl oyunu! İlk 3 puana ulaşan maçı kazanır.',
    description:
      'Arkadaşınla aynı odada gerçek zamanlı kapış. Her iki oyuncu da seçimini kilitlediğinde hamleler aynı anda açılır.',
    icon: '✊',
    accent: 'indigo',
    minPlayers: 2,
    maxPlayers: 2,
    status: 'active',
    badge: '2 Oyuncu • İlk 3 Kazanır',
    rules: [
      'Taş makası kırar, makas kağıdı keser, kağıt taşı sarar.',
      'İki oyuncu da seçimini yapana kadar hamleler gizli kalır.',
      'İlk 3 puana ulaşan oyuncu maçın galibi olur.',
    ],
  },
  CHOICE_META,
  evaluateRound,
  createSession(room, emitToPlayer, options) {
    return new RpsSession(room, emitToPlayer, options);
  },
};
