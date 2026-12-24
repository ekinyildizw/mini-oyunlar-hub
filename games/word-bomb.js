'use strict';

const CATEGORIES = [
  { id: 'free', label: 'Serbest (Genel)' },
  { id: 'fruits_veggies', label: 'Meyveler & Sebzeler' },
  { id: 'animals', label: 'Hayvanlar' },
  { id: 'cities', label: 'Şehirler' },
  { id: 'foods', label: 'Yemekler' },
  { id: 'movies_series', label: 'Dizi / Film' },
];

const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const SPEEDS = {
  slow: { id: 'slow', label: 'Yavaş (15 sn)', durationMs: 15000 },
  normal: { id: 'normal', label: 'Normal (10 sn)', durationMs: 10000 },
  fast: { id: 'fast', label: 'Hızlı (7 sn)', durationMs: 7000 },
};

const VALID_LIVES = [2, 3, 5];
const VALID_TARGET_SCORES = [50, 100, 150];

// Serbest mod için yaygın ve keyifli 2 harfli Türkçe heceler
const TURKISH_SYLLABLES = [
  'KA', 'EL', 'AR', 'BA', 'MA', 'SA', 'TA', 'DE', 'GE', 'YA',
  'AL', 'AN', 'ER', 'İN', 'OL', 'OR', 'AK', 'AT', 'EK', 'EN',
  'LA', 'LE', 'RA', 'RE', 'SE', 'TE', 'DA', 'DO', 'KO', 'SO',
  'TO', 'KU', 'SU', 'TU', 'Bİ', 'Dİ', 'Gİ', 'Kİ', 'Mİ', 'Sİ',
  'Yİ', 'ÇA', 'ŞA', 'GÜ', 'SÜ', 'BÜ', 'GÖ', 'AY', 'EY', 'ME',
  'NE', 'PA', 'PE', 'BO', 'ÇA', 'DÜ', 'İŞ', 'İL', 'İK', 'UN',
];

// Kategori modunda kolay ve oynanabilir Türkçe başlangıç harfleri
const CATEGORY_LETTERS = {
  fruits_veggies: ['A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'H', 'İ', 'K', 'L', 'M', 'N', 'P', 'R', 'S', 'Ş', 'T', 'U', 'Ü', 'V', 'Y', 'Z'],
  animals: ['A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'H', 'İ', 'K', 'L', 'M', 'O', 'Ö', 'P', 'S', 'Ş', 'T', 'U', 'Y', 'Z'],
  cities: ['A', 'B', 'C', 'Ç', 'D', 'E', 'G', 'H', 'İ', 'K', 'L', 'M', 'N', 'O', 'Ö', 'P', 'R', 'S', 'Ş', 'T', 'U', 'Ü', 'V', 'Y', 'Z'],
  foods: ['A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'H', 'İ', 'K', 'L', 'M', 'N', 'O', 'P', 'R', 'S', 'Ş', 'T', 'U', 'Y', 'Z'],
  movies_series: ['A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'H', 'İ', 'K', 'L', 'M', 'N', 'O', 'Ö', 'P', 'R', 'S', 'Ş', 'T', 'U', 'Ü', 'V', 'Y', 'Z'],
};

const WORD_CHAR_REGEX = /^[a-zA-ZçğıöşüÇĞİÖŞÜ0-9\s'-]+$/;

function normalizeTurkishLower(str) {
  if (typeof str !== 'string') return '';
  return str.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
}

function normalizeTurkishUpper(str) {
  if (typeof str !== 'string') return '';
  return str.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR');
}

const DEFAULT_SETTINGS = {
  category: 'free',
  speed: 'normal',
  winMode: 'survival', // 'survival' | 'score'
  lives: 3,
  targetScore: 50,
};

function sanitizeSettings(raw = {}) {
  const category = CATEGORY_MAP[raw.category] ? raw.category : DEFAULT_SETTINGS.category;
  const speed = SPEEDS[raw.speed] ? raw.speed : DEFAULT_SETTINGS.speed;
  const winMode = raw.winMode === 'score' ? 'score' : 'survival';

  const parsedLives = Number(raw.lives);
  const lives = VALID_LIVES.includes(parsedLives) ? parsedLives : DEFAULT_SETTINGS.lives;

  const parsedTarget = Number(raw.targetScore);
  const targetScore = VALID_TARGET_SCORES.includes(parsedTarget)
    ? parsedTarget
    : DEFAULT_SETTINGS.targetScore;

  return {
    category,
    speed,
    winMode,
    lives,
    targetScore,
  };
}

class WordBombSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;
    this.settings = sanitizeSettings(room.settings || {});

    const baseDuration = SPEEDS[this.settings.speed].durationMs;
    this.turnDurationMs =
      typeof options.turnDurationMs === 'number' ? options.turnDurationMs : baseDuration;
    this.explosionDelayMs =
      typeof options.explosionDelayMs === 'number' ? options.explosionDelayMs : 1500;

    this.timers = new Set();
    this.destroyed = false;
    this.matchCount = 0;

    this.startNewMatch();
  }

  schedule(fn, delayMs) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.destroyed) fn();
    }, delayMs);
    this.timers.add(timer);
    return timer;
  }

  clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  pickNextPrompt() {
    if (this.settings.category === 'free') {
      let syllable = TURKISH_SYLLABLES[Math.floor(Math.random() * TURKISH_SYLLABLES.length)];
      if (this.currentPrompt && syllable === this.currentPrompt.value && TURKISH_SYLLABLES.length > 1) {
        const idx = (TURKISH_SYLLABLES.indexOf(syllable) + 1) % TURKISH_SYLLABLES.length;
        syllable = TURKISH_SYLLABLES[idx];
      }
      return {
        mode: 'syllable',
        value: syllable,
        categoryId: 'free',
        categoryLabel: CATEGORY_MAP.free.label,
      };
    }

    const letters = CATEGORY_LETTERS[this.settings.category] || CATEGORY_LETTERS.animals;
    let letter = letters[Math.floor(Math.random() * letters.length)];
    if (this.currentPrompt && letter === this.currentPrompt.value && letters.length > 1) {
      const idx = (letters.indexOf(letter) + 1) % letters.length;
      letter = letters[idx];
    }

    return {
      mode: 'category_letter',
      value: letter,
      categoryId: this.settings.category,
      categoryLabel: CATEGORY_MAP[this.settings.category].label,
    };
  }

  startNewMatch() {
    this.clearTimers();
    this.matchCount += 1;
    this.phase = 'playing'; // 'playing' | 'explosion' | 'finished'
    this.usedWords = new Set();
    this.recentWords = [];
    this.lastEvent = null;
    this.winnerId = null;
    this.rematchRequests = new Set();
    this.currentPrompt = null;

    this.playerOrder = this.room.players.map((p) => p.id);
    this.playerStats = {};
    for (const p of this.room.players) {
      this.playerStats[p.id] = {
        lives: this.settings.lives,
        score: 0,
        eliminated: false,
        wordsCount: 0,
      };
    }

    this.currentTurnIndex = Math.floor(Math.random() * Math.max(1, this.playerOrder.length));
    this.beginTurn();
  }

  getActivePlayers() {
    return this.room.players.filter((p) => {
      const st = this.playerStats[p.id];
      return st && !st.eliminated;
    });
  }

  getCurrentPlayerId() {
    if (this.playerOrder.length === 0) return null;
    return this.playerOrder[this.currentTurnIndex % this.playerOrder.length] || null;
  }

  advanceToNextAlivePlayer() {
    const aliveIds = new Set(this.getActivePlayers().map((p) => p.id));
    if (aliveIds.size === 0) return;

    for (let step = 1; step <= this.playerOrder.length; step += 1) {
      const candidateIdx = (this.currentTurnIndex + step) % this.playerOrder.length;
      const candidateId = this.playerOrder[candidateIdx];
      if (aliveIds.has(candidateId)) {
        this.currentTurnIndex = candidateIdx;
        return;
      }
    }
  }

  beginTurn() {
    this.clearTimers();
    if (this.destroyed || this.phase === 'finished') return;

    const alive = this.getActivePlayers();
    if (alive.length <= 1) {
      this.finishMatch(alive[0] ? alive[0].id : null);
      return;
    }

    this.phase = 'playing';
    this.currentPrompt = this.pickNextPrompt();
    this.turnStartedAt = Date.now();
    this.turnEndsAt = this.turnStartedAt + this.turnDurationMs;

    this.broadcastState();

    this.schedule(() => {
      this.handleBombExplosion();
    }, this.turnDurationMs);
  }

  handleBombExplosion() {
    if (this.destroyed || this.phase !== 'playing') return;

    const victimId = this.getCurrentPlayerId();
    const victim = this.room.players.find((p) => p.id === victimId);
    const st = this.playerStats[victimId];

    let eliminatedNow = false;
    if (st) {
      if (this.settings.winMode === 'survival') {
        st.lives = Math.max(0, st.lives - 1);
        if (st.lives <= 0) {
          st.eliminated = true;
          eliminatedNow = true;
        }
      } else {
        st.score = Math.max(0, st.score - 10);
      }
    }

    this.phase = 'explosion';
    this.turnEndsAt = null;
    this.lastEvent = {
      type: 'explosion',
      playerId: victimId,
      nickname: victim ? victim.nickname : 'Oyuncu',
      eliminated: eliminatedNow,
      winMode: this.settings.winMode,
      at: Date.now(),
    };

    this.broadcastState();

    const alive = this.getActivePlayers();
    if (this.settings.winMode === 'survival' && alive.length <= 1) {
      this.schedule(() => {
        this.finishMatch(alive[0] ? alive[0].id : null);
      }, this.explosionDelayMs);
      return;
    }

    this.schedule(() => {
      this.advanceToNextAlivePlayer();
      this.beginTurn();
    }, this.explosionDelayMs);
  }

  finishMatch(winnerId) {
    this.clearTimers();
    this.phase = 'finished';
    this.winnerId = winnerId || null;
    this.turnEndsAt = null;
    this.broadcastState();

    if (this.onMatchEnd) {
      this.onMatchEnd({
        gameId: 'word-bomb',
        winnerId: this.winnerId,
        isDraw: !this.winnerId,
        players: this.room.players,
      });
    }
  }

  validateWord(rawWord) {
    if (typeof rawWord !== 'string') {
      return { ok: false, error: 'Lütfen bir kelime yaz.' };
    }

    const displayWord = rawWord.trim().replace(/\s+/g, ' ');
    const lower = normalizeTurkishLower(displayWord);
    const upper = normalizeTurkishUpper(displayWord);

    if (!displayWord || !WORD_CHAR_REGEX.test(displayWord)) {
      return { ok: false, error: 'Yalnızca geçerli harfler kullanabilirsin.' };
    }

    const compactLen = lower.replace(/\s+/g, '').length;
    if (this.settings.category === 'free') {
      if (compactLen < 3) {
        return { ok: false, error: 'Kelime en az 3 harfli olmalıdır.' };
      }
      const targetSyllable = this.currentPrompt.value;
      if (!upper.includes(targetSyllable)) {
        return {
          ok: false,
          error: `Kelime "${targetSyllable}" hecesini içermelidir!`,
        };
      }
    } else {
      if (compactLen < 2) {
        return { ok: false, error: 'Kelime en az 2 harfli olmalıdır.' };
      }
      const targetLetter = this.currentPrompt.value;
      if (!upper.startsWith(targetLetter)) {
        return {
          ok: false,
          error: `Kelime "${targetLetter}" harfiyle başlamalıdır!`,
        };
      }
    }

    if (this.usedWords.has(lower)) {
      return { ok: false, error: `"${displayWord}" bu maçta zaten kullanıldı!` };
    }

    return { ok: true, displayWord, normalized: lower };
  }

  handleAction(playerId, type, payload = {}) {
    if (this.destroyed) {
      return { ok: false, error: 'Oyun oturumu sonlandı.' };
    }

    if (type === 'submit_word') {
      return this.handleSubmitWord(playerId, payload.word);
    }

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  handleSubmitWord(playerId, rawWord) {
    if (this.phase !== 'playing') {
      return { ok: false, error: 'Şu anda kelime gönderilemez.' };
    }

    const currentId = this.getCurrentPlayerId();
    if (currentId !== playerId) {
      return { ok: false, error: 'Bomba şu anda sende değil!' };
    }

    const check = this.validateWord(rawWord);
    if (!check.ok) {
      return check;
    }

    this.usedWords.add(check.normalized);
    const st = this.playerStats[playerId];
    if (st) {
      st.score += 10;
      st.wordsCount += 1;
    }

    const player = this.room.players.find((p) => p.id === playerId);
    const entry = {
      playerId,
      nickname: player ? player.nickname : 'Oyuncu',
      word: check.displayWord,
      prompt: this.currentPrompt.value,
      at: Date.now(),
    };
    this.recentWords.unshift(entry);
    if (this.recentWords.length > 8) this.recentWords.pop();

    this.lastEvent = {
      type: 'word_accepted',
      ...entry,
    };

    if (
      this.settings.winMode === 'score' &&
      st &&
      st.score >= this.settings.targetScore
    ) {
      this.finishMatch(playerId);
      return { ok: true };
    }

    this.advanceToNextAlivePlayer();
    this.beginTurn();
    return { ok: true };
  }

  onPlayerLeave(leavingPlayerId) {
    if (this.destroyed || this.phase === 'finished') return;

    const wasCurrent = this.getCurrentPlayerId() === leavingPlayerId;
    if (this.playerStats[leavingPlayerId]) {
      this.playerStats[leavingPlayerId].eliminated = true;
    }
    this.playerOrder = this.playerOrder.filter((id) => id !== leavingPlayerId);
    this.rematchRequests.delete(leavingPlayerId);

    const alive = this.getActivePlayers();
    if (alive.length <= 1) {
      this.finishMatch(alive[0] ? alive[0].id : null);
      return;
    }

    if (wasCurrent && this.phase === 'playing') {
      this.currentTurnIndex = this.currentTurnIndex % this.playerOrder.length;
      if (this.playerStats[this.getCurrentPlayerId()]?.eliminated) {
        this.advanceToNextAlivePlayer();
      }
      this.beginTurn();
    } else {
      this.broadcastState();
    }
  }

  requestRematch(playerId) {
    if (this.destroyed) {
      return { ok: false, error: 'Oyun oturumu sonlandı.' };
    }
    if (this.phase !== 'finished') {
      return { ok: false, error: 'Tekrar oyna yalnızca maç bitince kullanılabilir.' };
    }
    if (!this.room.players.some((p) => p.id === playerId)) {
      return { ok: false, error: 'Bu odada oyuncu değilsin.' };
    }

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
    return this.room.players
      .map((p) => {
        const st = this.playerStats[p.id] || { lives: 0, score: 0, eliminated: true, wordsCount: 0 };
        return {
          id: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          frameColor: p.frameColor,
          lives: st.lives,
          score: st.score,
          eliminated: st.eliminated,
          wordsCount: st.wordsCount,
          isWinner: p.id === this.winnerId,
        };
      })
      .sort((a, b) => {
        if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
        if (this.settings.winMode === 'survival') {
          if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
          if (b.lives !== a.lives) return b.lives - a.lives;
        }
        return b.score - a.score;
      });
  }

  getStateForPlayer(playerId) {
    const currentPlayerId = this.phase === 'finished' ? null : this.getCurrentPlayerId();
    const now = Date.now();
    const remainingMs =
      this.phase === 'playing' && this.turnEndsAt
        ? Math.max(0, this.turnEndsAt - now)
        : 0;

    return {
      gameId: 'word-bomb',
      matchCount: this.matchCount,
      phase: this.phase,
      settings: { ...this.settings },
      prompt: this.currentPrompt,
      currentPlayerId,
      isMyTurn: this.phase === 'playing' && currentPlayerId === playerId,
      turnDurationMs: this.turnDurationMs,
      remainingMs,
      serverNow: now,
      usedWordsCount: this.usedWords.size,
      recentWords: [...this.recentWords],
      lastEvent: this.lastEvent,
      meId: playerId,
      players: this.room.players.map((p) => {
        const st = this.playerStats[p.id] || { lives: 0, score: 0, eliminated: false, wordsCount: 0 };
        return {
          id: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          frameColor: p.frameColor,
          isHost: p.isHost,
          lives: st.lives,
          maxLives: this.settings.lives,
          score: st.score,
          wordsCount: st.wordsCount,
          eliminated: st.eliminated,
          isCurrentTurn: p.id === currentPlayerId,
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
    this.clearTimers();
  }
}

module.exports = {
  meta: {
    id: 'word-bomb',
    name: 'Kelime Bombası',
    shortDescription: 'Fitil yanıyor! Süre dolmadan uygun kelimeyi yaz ve bombayı sıradaki oyuncuya at.',
    description:
      '2–8 kişilik tempolu kelime parti oyunu. Serbest hece veya seçili kategori kurallarına göre kelime üret, bomba elinde patlamasın!',
    icon: '💣',
    coverStyle: 'word-bomb',
    minPlayers: 2,
    maxPlayers: 8,
    manualStart: true,
    status: 'active',
    badge: '2–8 Oyuncu • Parti',
    rules: [
      'Sıra sendeyken verilen heceyi içeren (veya kategori + harfe uyan) kelimeyi yazıp Enter’a bas.',
      'Aynı maçta kullanılan kelimeler tekrar kabul edilmez.',
      'Süre bitince bomba patlar; Son Kalan modunda can kaybedersin, Puan modunda -10 puan düşer.',
    ],
    settingsConfig: {
      categories: CATEGORIES,
      speeds: Object.values(SPEEDS),
      livesOptions: VALID_LIVES,
      targetScoreOptions: VALID_TARGET_SCORES,
      defaults: DEFAULT_SETTINGS,
    },
  },
  DEFAULT_SETTINGS,
  sanitizeSettings,
  createSession(room, emitToPlayer, options) {
    return new WordBombSession(room, emitToPlayer, options);
  },
};
