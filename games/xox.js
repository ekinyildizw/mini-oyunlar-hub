'use strict';

const WINNING_LINES = [
  [0, 1, 2], // Üst satır
  [3, 4, 5], // Orta satır
  [6, 7, 8], // Alt satır
  [0, 3, 6], // Sol sütun
  [1, 4, 7], // Orta sütun
  [2, 5, 8], // Sağ sütun
  [0, 4, 8], // Ana çapraz
  [2, 4, 6], // Ters çapraz
];

/**
 * 3x3 XOX tahtasını sunucu tarafında değerlendirir.
 * Kazanan varsa { symbol, line } döner; yoksa null.
 */
function checkWinner(board) {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { symbol: board[a], line };
    }
  }
  return null;
}

class XoxSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;

    this.destroyed = false;
    this.matchCount = 0;
    this.scores = {};
    this.draws = 0;
    this.startingPlayerIndex = 0;

    for (const player of this.room.players) {
      this.scores[player.id] = 0;
    }

    this.startNewMatch();
  }

  startNewMatch() {
    this.matchCount += 1;
    this.board = Array(9).fill(null);
    this.phase = 'playing'; // 'playing' | 'finished'
    this.winnerId = null;
    this.winningLine = null;
    this.isDraw = false;
    this.lastMoveIndex = null;
    this.rematchRequests = new Set();

    const pStart = this.room.players[this.startingPlayerIndex % this.room.players.length];
    const pSecond = this.room.players[(this.startingPlayerIndex + 1) % this.room.players.length];

    this.symbols = {};
    if (pStart) this.symbols[pStart.id] = 'X';
    if (pSecond) this.symbols[pSecond.id] = 'O';

    this.currentTurnId = pStart ? pStart.id : null;
  }

  getPlayer(playerId) {
    return this.room.players.find((p) => p.id === playerId) || null;
  }

  getOpponent(playerId) {
    return this.room.players.find((p) => p.id !== playerId) || null;
  }

  getStateForPlayer(playerId) {
    const me = this.getPlayer(playerId);
    const opponent = this.getOpponent(playerId);

    const outcome =
      this.phase !== 'finished'
        ? null
        : this.isDraw
          ? 'draw'
          : this.winnerId === playerId
            ? 'win'
            : 'lose';

    return {
      gameId: 'xox',
      matchCount: this.matchCount,
      phase: this.phase,
      board: [...this.board],
      currentTurnId: this.currentTurnId,
      isMyTurn: this.phase === 'playing' && this.currentTurnId === playerId,
      lastMoveIndex: this.lastMoveIndex,
      winningLine: this.winningLine ? [...this.winningLine] : null,
      draws: this.draws,
      me: me
        ? {
            id: me.id,
            nickname: me.nickname,
            avatar: me.avatar,
            frameColor: me.frameColor,
            symbol: this.symbols[me.id] || 'X',
            score: this.scores[me.id] || 0,
          }
        : null,
      opponent: opponent
        ? {
            id: opponent.id,
            nickname: opponent.nickname,
            avatar: opponent.avatar,
            frameColor: opponent.frameColor,
            symbol: this.symbols[opponent.id] || 'O',
            score: this.scores[opponent.id] || 0,
          }
        : null,
      matchResult:
        this.phase === 'finished'
          ? {
              winnerId: this.winnerId,
              isDraw: this.isDraw,
              outcome,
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

    if (type === 'move') {
      return this.handleMove(playerId, payload.index);
    }

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  handleMove(playerId, index) {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Bu maç zaten tamamlandı.' };
    }

    if (!this.getPlayer(playerId)) {
      return { ok: false, error: 'Bu odada oyuncu değilsin.' };
    }

    if (this.currentTurnId !== playerId) {
      return { ok: false, error: 'Sıra henüz sende değil.' };
    }

    if (!Number.isInteger(index) || index < 0 || index > 8) {
      return { ok: false, error: 'Geçersiz kare seçimi.' };
    }

    if (this.board[index] !== null) {
      return { ok: false, error: 'Bu kare zaten dolu.' };
    }

    const symbol = this.symbols[playerId];
    this.board[index] = symbol;
    this.lastMoveIndex = index;

    const winInfo = checkWinner(this.board);
    if (winInfo) {
      this.phase = 'finished';
      this.winnerId = playerId;
      this.winningLine = winInfo.line;
      this.isDraw = false;
      this.scores[playerId] = (this.scores[playerId] || 0) + 1;
      this.currentTurnId = null;

      this.broadcastState();
      if (this.onMatchEnd) {
        this.onMatchEnd({
          gameId: 'xox',
          winnerId: playerId,
          isDraw: false,
          players: this.room.players,
        });
      }
      return { ok: true };
    }

    const boardFull = this.board.every((cell) => cell !== null);
    if (boardFull) {
      this.phase = 'finished';
      this.winnerId = null;
      this.winningLine = null;
      this.isDraw = true;
      this.draws += 1;
      this.currentTurnId = null;

      this.broadcastState();
      if (this.onMatchEnd) {
        this.onMatchEnd({
          gameId: 'xox',
          winnerId: null,
          isDraw: true,
          players: this.room.players,
        });
      }
      return { ok: true };
    }

    const opponent = this.getOpponent(playerId);
    this.currentTurnId = opponent ? opponent.id : null;
    this.broadcastState();
    return { ok: true };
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
      // Her rövanşta ilk başlayan oyuncu (X) değişir
      this.startingPlayerIndex = (this.startingPlayerIndex + 1) % this.room.players.length;
      this.startNewMatch();
      this.broadcastEvent('rematch_started', { matchCount: this.matchCount });
      this.broadcastState();
      return { ok: true, restarted: true };
    }

    this.broadcastState();
    return { ok: true, restarted: false };
  }

  destroy() {
    this.destroyed = true;
  }
}

module.exports = {
  meta: {
    id: 'xox',
    name: 'XOX (Tic-Tac-Toe)',
    shortDescription: 'Klasik 3x3 strateji düellosu! Üç sembolü hizalayan ilk oyuncu kazanır.',
    description:
      'Arkadaşınla gerçek zamanlı 3x3 XOX kapışması. Sırayla hamleni yap, yatay, dikey veya çapraz üçlüyü tamamla!',
    icon: '❌',
    accent: 'sky',
    minPlayers: 2,
    maxPlayers: 2,
    status: 'active',
    badge: '2 Oyuncu • 3x3 Strateji',
    rules: [
      'X sembolüne sahip oyuncu ilk hamleyi yapar.',
      'Yatay, dikey veya çapraz olarak 3 sembolünü hizalayan kazanır.',
      'Rövanşlarda başlangıç sırası oyuncular arasında değişir ve oda skoru korunur.',
    ],
  },
  WINNING_LINES,
  checkWinner,
  createSession(room, emitToPlayer, options) {
    return new XoxSession(room, emitToPlayer, options);
  },
};
