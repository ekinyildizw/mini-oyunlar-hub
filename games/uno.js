'use strict';

const COLORS = ['red', 'blue', 'green', 'yellow'];
const COLOR_LABELS = {
  red: 'Kırmızı',
  blue: 'Mavi',
  green: 'Yeşil',
  yellow: 'Sarı',
};

const VALID_HAND_SIZES = [5, 7, 9];

const DEFAULT_SETTINGS = {
  initialHandSize: 7,
  allowStacking: true,
};

function sanitizeSettings(raw = {}) {
  const parsedHand = Number(raw.initialHandSize);
  const initialHandSize = VALID_HAND_SIZES.includes(parsedHand)
    ? parsedHand
    : DEFAULT_SETTINGS.initialHandSize;
  const allowStacking =
    typeof raw.allowStacking === 'boolean'
      ? raw.allowStacking
      : DEFAULT_SETTINGS.allowStacking;

  return { initialHandSize, allowStacking };
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Standart 108 kartlık UNO destesi oluşturur.
 */
function createUnoDeck() {
  const deck = [];
  let seq = 1;
  const pushCard = (color, value) => {
    deck.push({ id: `c_${seq++}`, color, value });
  };

  for (const color of COLORS) {
    pushCard(color, '0');
    for (let n = 1; n <= 9; n += 1) {
      pushCard(color, String(n));
      pushCard(color, String(n));
    }
    for (const action of ['skip', 'reverse', 'draw2']) {
      pushCard(color, action);
      pushCard(color, action);
    }
  }

  for (let i = 0; i < 4; i += 1) {
    pushCard('wild', 'wild');
    pushCard('wild', 'wild4');
  }

  return shuffleArray(deck);
}

class UnoSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;
    this.settings = sanitizeSettings(room.settings || {});

    this.destroyed = false;
    this.matchCount = 0;
    this.startNewMatch();
  }

  startNewMatch() {
    this.matchCount += 1;
    this.phase = 'playing'; // 'playing' | 'finished'
    this.drawPile = createUnoDeck();
    this.discardPile = [];
    this.hands = {};
    this.saidUno = {};
    this.playerOrder = this.room.players.map((p) => p.id);
    this.currentTurnIndex = 0;
    this.direction = 1; // 1 = saat yönü, -1 = ters yön
    this.pendingDraw = 0;
    this.hasDrawnThisTurn = false;
    this.winnerId = null;
    this.rematchRequests = new Set();

    // Kartları dağıt
    for (const p of this.room.players) {
      this.hands[p.id] = [];
      this.saidUno[p.id] = false;
      for (let i = 0; i < this.settings.initialHandSize; i += 1) {
        this.hands[p.id].push(this.drawOneFromDeck());
      }
    }

    // Başlangıç kartı mutlaka standart bir sayı kartı olsun
    let firstCardIndex = this.drawPile.findIndex(
      (c) => c.color !== 'wild' && /^[0-9]$/.test(c.value)
    );
    if (firstCardIndex === -1) firstCardIndex = 0;
    const [firstCard] = this.drawPile.splice(firstCardIndex, 1);
    this.discardPile.push(firstCard);
    this.activeColor = firstCard.color;
    this.lastEvent = {
      type: 'start',
      message: `Oyun başladı! Açılış kartı: ${COLOR_LABELS[firstCard.color]} ${firstCard.value}`,
    };
  }

  drawOneFromDeck() {
    if (this.drawPile.length === 0) {
      if (this.discardPile.length <= 1) {
        this.drawPile = createUnoDeck();
      } else {
        const top = this.discardPile.pop();
        this.drawPile = shuffleArray(this.discardPile);
        this.discardPile = [top];
      }
    }
    return this.drawPile.pop();
  }

  getTopCard() {
    return this.discardPile[this.discardPile.length - 1] || null;
  }

  getCurrentPlayerId() {
    if (this.playerOrder.length === 0) return null;
    return this.playerOrder[this.currentTurnIndex % this.playerOrder.length] || null;
  }

  advanceTurn(steps = 1) {
    const len = this.playerOrder.length;
    if (len === 0) return;
    this.currentTurnIndex = (((this.currentTurnIndex + this.direction * steps) % len) + len) % len;
    this.hasDrawnThisTurn = false;
  }

  isCardPlayable(card) {
    const top = this.getTopCard();
    if (!top || !card) return false;

    // Ceza kartı (+2 / +4) birikmişse
    if (this.pendingDraw > 0) {
      if (!this.settings.allowStacking) return false;
      if (top.value === 'draw2') {
        return card.value === 'draw2' || card.value === 'wild4';
      }
      if (top.value === 'wild4') {
        return card.value === 'wild4';
      }
      return false;
    }

    if (card.color === 'wild') return true;
    if (card.color === this.activeColor) return true;
    if (card.value === top.value) return true;
    return false;
  }

  handleAction(playerId, type, payload = {}) {
    if (this.destroyed) return { ok: false, error: 'Oyun oturumu sonlandı.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Bu maç zaten tamamlandı.' };
    if (!this.hands[playerId]) return { ok: false, error: 'Bu odada oyuncu değilsin.' };

    if (type === 'play_card') return this.handlePlayCard(playerId, payload);
    if (type === 'draw_card') return this.handleDrawCard(playerId);
    if (type === 'pass_turn') return this.handlePassTurn(playerId);
    if (type === 'call_uno') return this.handleCallUno(playerId);
    if (type === 'catch_uno') return this.handleCatchUno(playerId, payload);

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  handlePlayCard(playerId, { cardId, chosenColor } = {}) {
    if (this.getCurrentPlayerId() !== playerId) {
      return { ok: false, error: 'Sıra şu anda sende değil.' };
    }

    const hand = this.hands[playerId];
    const cardIdx = hand.findIndex((c) => c.id === cardId);
    if (cardIdx === -1) {
      return { ok: false, error: 'Bu kart elinde bulunmuyor.' };
    }

    const card = hand[cardIdx];
    if (!this.isCardPlayable(card)) {
      return {
        ok: false,
        error:
          this.pendingDraw > 0
            ? `Şu anda +${this.pendingDraw} cezası var — uygun kart ekle veya kart çek!`
            : 'Bu kart şu anda oynanamaz.',
      };
    }

    let nextColor = card.color;
    if (card.color === 'wild') {
      if (!COLORS.includes(chosenColor)) {
        return { ok: false, error: 'Joker kartı için bir renk seçmelisin.' };
      }
      nextColor = chosenColor;
    }

    hand.splice(cardIdx, 1);
    this.discardPile.push(card);
    this.activeColor = nextColor;

    // 2'den fazla kart kaldıysa UNO bayrağını sıfırla
    if (hand.length > 1) {
      this.saidUno[playerId] = false;
    }

    const player = this.room.players.find((p) => p.id === playerId);
    const nick = player ? player.nickname : 'Oyuncu';

    // El bittiyse KAZANDI!
    if (hand.length === 0) {
      this.phase = 'finished';
      this.winnerId = playerId;
      this.pendingDraw = 0;
      this.lastEvent = {
        type: 'win',
        message: `🏆 ${nick} son kartını oynayarak UNO maçını kazandı!`,
      };
      this.broadcastState();
      if (this.onMatchEnd) {
        this.onMatchEnd({
          gameId: 'uno',
          winnerId: playerId,
          isDraw: false,
          players: this.room.players,
        });
      }
      return { ok: true };
    }

    // Özel kart etkileri
    if (card.value === 'skip') {
      this.lastEvent = {
        type: 'action',
        message: `🚫 ${nick} Atla oynadı! Sıradaki oyuncu atlandı.`,
      };
      this.advanceTurn(2);
    } else if (card.value === 'reverse') {
      if (this.playerOrder.length === 2) {
        // Resmi 2 kişilik UNO kuralı: Reverse = Skip
        this.lastEvent = {
          type: 'action',
          message: `🔄 ${nick} Yön Değiştir oynadı! Sıra tekrar ${nick} oyuncusunda.`,
        };
        this.advanceTurn(2);
      } else {
        this.direction *= -1;
        this.lastEvent = {
          type: 'action',
          message: `🔄 ${nick} oyun yönünü tersine çevirdi!`,
        };
        this.advanceTurn(1);
      }
    } else if (card.value === 'draw2') {
      if (this.settings.allowStacking) {
        this.pendingDraw += 2;
        this.lastEvent = {
          type: 'draw',
          message: `⚡ ${nick} +2 oynadı! Biriken ceza: +${this.pendingDraw} kart.`,
        };
        this.advanceTurn(1);
      } else {
        this.advanceTurn(1);
        const victimId = this.getCurrentPlayerId();
        const victim = this.room.players.find((p) => p.id === victimId);
        for (let i = 0; i < 2; i += 1) {
          this.hands[victimId].push(this.drawOneFromDeck());
        }
        this.saidUno[victimId] = false;
        this.lastEvent = {
          type: 'draw',
          message: `⚡ ${nick} +2 oynadı! ${victim ? victim.nickname : 'Oyuncu'} 2 kart çekti ve turu atlandı.`,
        };
        this.advanceTurn(1);
      }
    } else if (card.value === 'wild4') {
      if (this.settings.allowStacking) {
        this.pendingDraw += 4;
        this.lastEvent = {
          type: 'wild4',
          message: `🌈 ${nick} +4 Joker oynadı (${COLOR_LABELS[nextColor]})! Biriken ceza: +${this.pendingDraw} kart.`,
        };
        this.advanceTurn(1);
      } else {
        this.advanceTurn(1);
        const victimId = this.getCurrentPlayerId();
        const victim = this.room.players.find((p) => p.id === victimId);
        for (let i = 0; i < 4; i += 1) {
          this.hands[victimId].push(this.drawOneFromDeck());
        }
        this.saidUno[victimId] = false;
        this.lastEvent = {
          type: 'wild4',
          message: `🌈 ${nick} +4 Joker oynadı (${COLOR_LABELS[nextColor]})! ${victim ? victim.nickname : 'Oyuncu'} 4 kart çekti.`,
        };
        this.advanceTurn(1);
      }
    } else if (card.value === 'wild') {
      this.lastEvent = {
        type: 'wild',
        message: `🌈 ${nick} rengi ${COLOR_LABELS[nextColor]} yaptı!`,
      };
      this.advanceTurn(1);
    } else {
      this.lastEvent = {
        type: 'play',
        message: `${nick}: ${COLOR_LABELS[card.color]} ${card.value}`,
      };
      this.advanceTurn(1);
    }

    this.broadcastState();
    return { ok: true };
  }

  handleDrawCard(playerId) {
    if (this.getCurrentPlayerId() !== playerId) {
      return { ok: false, error: 'Sıra şu anda sende değil.' };
    }

    const player = this.room.players.find((p) => p.id === playerId);
    const nick = player ? player.nickname : 'Oyuncu';

    // Birikmiş +2/+4 cezası varsa tümünü çekip sırayı geçir
    if (this.pendingDraw > 0) {
      const amount = this.pendingDraw;
      for (let i = 0; i < amount; i += 1) {
        this.hands[playerId].push(this.drawOneFromDeck());
      }
      this.saidUno[playerId] = false;
      this.pendingDraw = 0;
      this.lastEvent = {
        type: 'penalty_drawn',
        message: `🃏 ${nick} ceza olarak ${amount} kart çekti!`,
      };
      this.advanceTurn(1);
      this.broadcastState();
      return { ok: true };
    }

    if (this.hasDrawnThisTurn) {
      return { ok: false, error: 'Bu turda zaten kart çektin. Oynayabilir veya Pas Geçebilirsin.' };
    }

    const drawn = this.drawOneFromDeck();
    this.hands[playerId].push(drawn);
    this.saidUno[playerId] = false;

    if (this.isCardPlayable(drawn)) {
      this.hasDrawnThisTurn = true;
      this.lastEvent = {
        type: 'drawn_playable',
        message: `${nick} desteden 1 kart çekti.`,
      };
    } else {
      this.lastEvent = {
        type: 'drawn_pass',
        message: `${nick} desteden 1 kart çekti ve sıra geçti.`,
      };
      this.advanceTurn(1);
    }

    this.broadcastState();
    return { ok: true };
  }

  handlePassTurn(playerId) {
    if (this.getCurrentPlayerId() !== playerId) {
      return { ok: false, error: 'Sıra şu anda sende değil.' };
    }
    if (!this.hasDrawnThisTurn) {
      return { ok: false, error: 'Pas geçmek için önce desteden 1 kart çekmelisin.' };
    }
    const player = this.room.players.find((p) => p.id === playerId);
    this.lastEvent = {
      type: 'pass',
      message: `${player ? player.nickname : 'Oyuncu'} pas geçti.`,
    };
    this.advanceTurn(1);
    this.broadcastState();
    return { ok: true };
  }

  handleCallUno(playerId) {
    const hand = this.hands[playerId];
    if (!hand || hand.length > 2) {
      return { ok: false, error: 'UNO demek için elinde 1 veya 2 kart kalmış olmalıdır.' };
    }
    this.saidUno[playerId] = true;
    const player = this.room.players.find((p) => p.id === playerId);
    this.lastEvent = {
      type: 'uno_shout',
      message: `🔥 ${player ? player.nickname : 'Oyuncu'} "UNO!" diye bağırdı!`,
    };
    this.broadcastState();
    return { ok: true };
  }

  handleCatchUno(catcherId, { targetPlayerId } = {}) {
    if (!targetPlayerId || targetPlayerId === catcherId) {
      return { ok: false, error: 'Geçersiz yakalama hedefi.' };
    }
    const targetHand = this.hands[targetPlayerId];
    if (!targetHand || targetHand.length !== 1 || this.saidUno[targetPlayerId]) {
      return { ok: false, error: 'Bu oyuncu yakalanamaz (ya UNO dedi ya da 1 kartı yok).' };
    }

    for (let i = 0; i < 2; i += 1) {
      targetHand.push(this.drawOneFromDeck());
    }
    this.saidUno[targetPlayerId] = false;

    const catcher = this.room.players.find((p) => p.id === catcherId);
    const target = this.room.players.find((p) => p.id === targetPlayerId);
    this.lastEvent = {
      type: 'uno_caught',
      message: `🚨 ${catcher ? catcher.nickname : 'Oyuncu'}, ${target ? target.nickname : 'Oyuncu'} oyuncusunu UNO demeden yakaladı (+2 kart)!`,
    };
    this.broadcastState();
    return { ok: true };
  }

  onPlayerLeave(leavingPlayerId) {
    const wasCurrent = this.getCurrentPlayerId() === leavingPlayerId;
    const leavingHand = this.hands[leavingPlayerId] || [];
    for (const c of leavingHand) this.drawPile.unshift(c);
    delete this.hands[leavingPlayerId];
    delete this.saidUno[leavingPlayerId];
    this.rematchRequests.delete(leavingPlayerId);

    const idx = this.playerOrder.indexOf(leavingPlayerId);
    this.playerOrder = this.playerOrder.filter((id) => id !== leavingPlayerId);

    if (this.playerOrder.length < 2) {
      return false;
    }

    if (idx !== -1 && idx < this.currentTurnIndex) {
      this.currentTurnIndex -= 1;
    }
    this.currentTurnIndex = this.currentTurnIndex % this.playerOrder.length;
    if (wasCurrent) {
      this.hasDrawnThisTurn = false;
    }

    this.broadcastState();
    return true;
  }

  requestRematch(playerId) {
    if (this.destroyed) return { ok: false, error: 'Oyun oturumu sonlandı.' };
    if (this.phase !== 'finished') return { ok: false, error: 'Maç henüz bitmedi.' };

    this.rematchRequests.add(playerId);
    const allReady =
      this.room.players.length >= 2 &&
      this.room.players.every((p) => this.rematchRequests.has(p.id));

    if (allReady) {
      this.startNewMatch();
      this.broadcastEvent('rematch_started', { matchCount: this.matchCount });
      this.broadcastState();
      return { ok: true, restarted: true };
    }

    this.broadcastState();
    return { ok: true, restarted: false };
  }

  getStandings() {
    return [...this.room.players]
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        frameColor: p.frameColor,
        cardCount: (this.hands[p.id] || []).length,
        isWinner: p.id === this.winnerId,
      }))
      .sort((a, b) => a.cardCount - b.cardCount);
  }

  getStateForPlayer(playerId) {
    const currentId = this.phase === 'finished' ? null : this.getCurrentPlayerId();
    const isMyTurn = this.phase === 'playing' && currentId === playerId;
    const myHandRaw = this.hands[playerId] || [];

    return {
      gameId: 'uno',
      matchCount: this.matchCount,
      phase: this.phase,
      settings: { ...this.settings },
      topCard: this.getTopCard(),
      activeColor: this.activeColor,
      drawPileCount: this.drawPile.length,
      direction: this.direction,
      pendingDraw: this.pendingDraw,
      hasDrawnThisTurn: isMyTurn ? this.hasDrawnThisTurn : false,
      currentPlayerId: currentId,
      isMyTurn,
      lastEvent: this.lastEvent,
      meId: playerId,
      mySaidUno: Boolean(this.saidUno[playerId]),
      myHand: myHandRaw.map((c) => ({
        ...c,
        playable: isMyTurn && this.isCardPlayable(c),
      })),
      players: this.playerOrder
        .map((id) => this.room.players.find((p) => p.id === id))
        .filter(Boolean)
        .map((p) => {
          const count = (this.hands[p.id] || []).length;
          return {
            id: p.id,
            nickname: p.nickname,
            avatar: p.avatar,
            frameColor: p.frameColor,
            cardCount: count,
            saidUno: Boolean(this.saidUno[p.id]),
            canBeCaught: p.id !== playerId && count === 1 && !this.saidUno[p.id],
            isCurrentTurn: p.id === currentId,
          };
        }),
      standings: this.phase === 'finished' ? this.getStandings() : null,
      matchResult:
        this.phase === 'finished'
          ? {
              winnerId: this.winnerId,
              outcome: this.winnerId === playerId ? 'win' : 'lose',
            }
          : null,
      rematch: {
        myRequested: this.rematchRequests.has(playerId),
        readyCount: this.rematchRequests.size,
        totalPlayers: this.room.players.length,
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
  }
}

module.exports = {
  meta: {
    id: 'uno',
    name: 'UNO (Online)',
    shortDescription: 'Renkleri eşleştir, +2 ve +4 kartlarıyla arkadaşlarını şaşırt, son kartta UNO demeyi unutma!',
    description:
      '2–8 kişilik tam kurallı 108 kartlık online UNO. Yön Değiştir, Atla, +2/+4 üst üste ekleme ve UNO yakalama cezalarıyla parti eğlencesi!',
    icon: '🃏',
    coverStyle: 'uno',
    minPlayers: 2,
    maxPlayers: 8,
    manualStart: true,
    status: 'active',
    badge: '2–8 Oyuncu • Kart',
    rules: [
      'Aynı renk veya aynı sayı/sembolle eşleşen kartı oyna ya da Joker ile rengi değiştir.',
      'Elinde son 1 kart kaldığında "UNO!" butonuna bas; unutursan arkadaşların seni yakalayıp +2 kart çektirebilir!',
      'Elindeki tüm kartları ilk bitiren oyuncu maçı kazanır.',
    ],
    settingsConfig: {
      handSizeOptions: [
        { value: 5, label: '5 Kart (Hızlı)' },
        { value: 7, label: '7 Kart (Klasik)' },
        { value: 9, label: '9 Kart (Uzun)' },
      ],
      defaults: DEFAULT_SETTINGS,
    },
  },
  COLORS,
  DEFAULT_SETTINGS,
  sanitizeSettings,
  createUnoDeck,
  createSession(room, emitToPlayer, options) {
    return new UnoSession(room, emitToPlayer, options);
  },
};
