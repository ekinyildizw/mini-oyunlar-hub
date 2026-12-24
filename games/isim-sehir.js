'use strict';

const ALL_CATEGORIES = [
  { id: 'isim', label: 'İsim' },
  { id: 'sehir', label: 'Şehir' },
  { id: 'hayvan', label: 'Hayvan' },
  { id: 'bitki', label: 'Bitki' },
  { id: 'esya', label: 'Eşya' },
  { id: 'dizi_film', label: 'Dizi / Film' },
  { id: 'yemek', label: 'Yemek' },
  { id: 'ulke', label: 'Ülke' },
];

const VALID_CATEGORY_IDS = new Set(ALL_CATEGORIES.map((c) => c.id));
const CATEGORY_LABEL_MAP = Object.fromEntries(ALL_CATEGORIES.map((c) => [c.id, c.label]));

const VALID_DURATIONS = [30, 45, 60, 90];
const VALID_TARGET_SCORES = [100, 150, 200, 300];

// Oynanabilir Türkçe harfler (Ğ, I, J gibi çok zor harfler hariç)
const PLAYABLE_LETTERS = [
  'A', 'B', 'C', 'Ç', 'D', 'E', 'F', 'G', 'H', 'İ',
  'K', 'L', 'M', 'N', 'O', 'Ö', 'P', 'R', 'S', 'Ş',
  'T', 'U', 'Ü', 'V', 'Y', 'Z',
];

const DEFAULT_SETTINGS = {
  categories: ['isim', 'sehir', 'hayvan', 'bitki', 'esya'],
  roundDurationSec: 60,
  targetScore: 100,
};

function sanitizeSettings(raw = {}) {
  let categories = DEFAULT_SETTINGS.categories;
  if (Array.isArray(raw.categories)) {
    const unique = [];
    for (const id of raw.categories) {
      if (VALID_CATEGORY_IDS.has(id) && !unique.includes(id)) {
        unique.push(id);
      }
    }
    if (unique.length >= 3) {
      categories = unique;
    }
  }

  const parsedDur = Number(raw.roundDurationSec);
  const roundDurationSec = VALID_DURATIONS.includes(parsedDur)
    ? parsedDur
    : DEFAULT_SETTINGS.roundDurationSec;

  const parsedTarget = Number(raw.targetScore);
  const targetScore = VALID_TARGET_SCORES.includes(parsedTarget)
    ? parsedTarget
    : DEFAULT_SETTINGS.targetScore;

  return {
    categories,
    roundDurationSec,
    targetScore,
  };
}

function normalizeAnswer(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

function normalizeForComparison(raw) {
  return normalizeAnswer(raw).toLocaleLowerCase('tr-TR');
}

function startsWithTurkishLetter(answer, letter) {
  if (!answer || !letter) return false;
  const upper = answer.toLocaleUpperCase('tr-TR');
  return upper.startsWith(letter.toLocaleUpperCase('tr-TR'));
}

class IsimSehirSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;
    this.settings = sanitizeSettings(room.settings || {});

    this.roundDurationMs =
      typeof options.roundDurationMs === 'number'
        ? options.roundDurationMs
        : this.settings.roundDurationSec * 1000;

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

  startNewMatch() {
    this.clearTimers();
    this.matchCount += 1;
    this.round = 0;
    this.usedLetters = new Set();
    this.scores = {};
    this.winnerId = null;
    this.isDraw = false;
    this.rematchRequests = new Set();

    for (const p of this.room.players) {
      this.scores[p.id] = 0;
    }

    this.startNextRound();
  }

  pickNextLetter() {
    let pool = PLAYABLE_LETTERS.filter((l) => !this.usedLetters.has(l));
    if (pool.length === 0) {
      this.usedLetters.clear();
      pool = [...PLAYABLE_LETTERS];
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.usedLetters.add(chosen);
    return chosen;
  }

  startNextRound() {
    this.clearTimers();
    if (this.destroyed) return;

    this.round += 1;
    this.phase = 'writing'; // 'writing' | 'voting' | 'finished'
    this.currentLetter = this.pickNextLetter();
    this.roundStartedAt = Date.now();
    this.roundEndsAt = this.roundStartedAt + this.roundDurationMs;

    this.answers = {}; // playerId -> { [catId]: string }
    this.finishedWriting = new Set();
    this.objections = {}; // `${targetPlayerId}::${catId}` -> Set<voterId>
    this.readyForNextRound = new Set();

    for (const p of this.room.players) {
      this.answers[p.id] = {};
      for (const catId of this.settings.categories) {
        this.answers[p.id][catId] = '';
      }
    }

    this.broadcastState();

    this.schedule(() => {
      this.enterVotingPhase();
    }, this.roundDurationMs);
  }

  enterVotingPhase() {
    if (this.destroyed || this.phase !== 'writing') return;
    this.clearTimers();
    this.phase = 'voting';
    this.roundEndsAt = null;
    this.broadcastState();
  }

  /**
   * Mevcut turdaki tüm cevapların puanlarını itirazlara göre canlı hesaplar:
   * - Boş veya harf uyumsuz: 0 puan
   * - Çoğunluk itirazı (diğer oyuncuların >%50'si): 0 puan
   * - Benzersiz geçerli cevap: +10 puan
   * - Başka oyuncuyla aynı geçerli cevap: +5 puan
   */
  evaluateVotingResults() {
    const players = this.room.players;
    const eligibleVoters = Math.max(1, players.length - 1);
    const majorityThreshold = Math.floor(eligibleVoters / 2) + 1;

    const perPlayerRoundTotal = {};
    for (const p of players) {
      perPlayerRoundTotal[p.id] = 0;
    }

    const categoriesEval = this.settings.categories.map((catId) => {
      // 1. Her cevabın temel durumunu & itiraz durumunu belirle
      const rawEntries = players.map((p) => {
        const text = normalizeAnswer(this.answers[p.id] ? this.answers[p.id][catId] : '');
        const key = `${p.id}::${catId}`;
        const voters = this.objections[key] ? Array.from(this.objections[key]) : [];
        const rejectedByVotes = Boolean(text) && voters.length >= majorityThreshold;
        const wrongLetter = Boolean(text) && !startsWithTurkishLetter(text, this.currentLetter);

        return {
          playerId: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          frameColor: p.frameColor,
          text,
          normalized: normalizeForComparison(text),
          voters,
          voteCount: voters.length,
          majorityThreshold,
          rejectedByVotes,
          wrongLetter,
          isValid: Boolean(text) && !wrongLetter && !rejectedByVotes,
          points: 0,
          status: 'empty', // 'empty' | 'wrong_letter' | 'rejected' | 'unique' | 'duplicate'
        };
      });

      // 2. Geçerli cevaplar arasında benzersiz / aynı sayımı yap
      const counts = new Map();
      for (const item of rawEntries) {
        if (item.isValid) {
          counts.set(item.normalized, (counts.get(item.normalized) || 0) + 1);
        }
      }

      for (const item of rawEntries) {
        if (!item.text) {
          item.status = 'empty';
          item.points = 0;
        } else if (item.wrongLetter) {
          item.status = 'wrong_letter';
          item.points = 0;
        } else if (item.rejectedByVotes) {
          item.status = 'rejected';
          item.points = 0;
        } else {
          const sameCount = counts.get(item.normalized) || 1;
          if (sameCount === 1) {
            item.status = 'unique';
            item.points = 10;
          } else {
            item.status = 'duplicate';
            item.points = 5;
          }
        }
        perPlayerRoundTotal[item.playerId] += item.points;
      }

      return {
        categoryId: catId,
        label: CATEGORY_LABEL_MAP[catId] || catId,
        entries: rawEntries,
      };
    });

    return {
      categoriesEval,
      perPlayerRoundTotal,
      majorityThreshold,
    };
  }

  finalizeVotingAndContinue() {
    if (this.destroyed || this.phase !== 'voting') return;

    const { perPlayerRoundTotal } = this.evaluateVotingResults();
    for (const p of this.room.players) {
      this.scores[p.id] = (this.scores[p.id] || 0) + (perPlayerRoundTotal[p.id] || 0);
    }

    // Kazanma puanına ulaşan var mı?
    const reached = this.room.players.filter(
      (p) => (this.scores[p.id] || 0) >= this.settings.targetScore
    );

    if (reached.length > 0) {
      const sorted = [...this.room.players].sort(
        (a, b) => (this.scores[b.id] || 0) - (this.scores[a.id] || 0)
      );
      const topScore = this.scores[sorted[0].id] || 0;
      const topPlayers = sorted.filter((p) => (this.scores[p.id] || 0) === topScore);

      this.phase = 'finished';
      this.isDraw = topPlayers.length > 1;
      this.winnerId = this.isDraw ? null : sorted[0].id;
      this.broadcastState();

      if (this.onMatchEnd) {
        this.onMatchEnd({
          gameId: 'isim-sehir',
          winnerId: this.winnerId,
          isDraw: this.isDraw,
          players: this.room.players,
        });
      }
      return;
    }

    this.startNextRound();
  }

  handleAction(playerId, type, payload = {}) {
    if (this.destroyed) {
      return { ok: false, error: 'Oyun oturumu sonlandı.' };
    }
    if (!this.room.players.some((p) => p.id === playerId)) {
      return { ok: false, error: 'Bu odada oyuncu değilsin.' };
    }

    if (type === 'update_draft') {
      return this.handleUpdateDraft(playerId, payload.answers);
    }
    if (type === 'finish_writing') {
      return this.handleFinishWriting(playerId, payload.answers);
    }
    if (type === 'toggle_objection') {
      return this.handleToggleObjection(playerId, payload.targetPlayerId, payload.categoryId);
    }
    if (type === 'ready_next_round') {
      return this.handleReadyNextRound(playerId);
    }

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  saveAnswersForPlayer(playerId, answersObj) {
    if (!answersObj || typeof answersObj !== 'object') return;
    if (!this.answers[playerId]) this.answers[playerId] = {};
    for (const catId of this.settings.categories) {
      if (typeof answersObj[catId] === 'string') {
        this.answers[playerId][catId] = normalizeAnswer(answersObj[catId]);
      }
    }
  }

  handleUpdateDraft(playerId, answersObj) {
    if (this.phase !== 'writing') return { ok: true };
    this.saveAnswersForPlayer(playerId, answersObj);
    return { ok: true };
  }

  handleFinishWriting(playerId, answersObj) {
    if (this.phase !== 'writing') {
      return { ok: false, error: 'Yazma süresi sona erdi.' };
    }
    this.saveAnswersForPlayer(playerId, answersObj);
    this.finishedWriting.add(playerId);

    const allFinished = this.room.players.every((p) => this.finishedWriting.has(p.id));
    if (allFinished) {
      this.enterVotingPhase();
      return { ok: true };
    }

    this.broadcastState();
    return { ok: true };
  }

  handleToggleObjection(voterId, targetPlayerId, categoryId) {
    if (this.phase !== 'voting') {
      return { ok: false, error: 'Oylama aşaması aktif değil.' };
    }
    if (!this.settings.categories.includes(categoryId)) {
      return { ok: false, error: 'Geçersiz kategori.' };
    }
    if (!targetPlayerId || targetPlayerId === voterId) {
      return { ok: false, error: 'Kendi cevabına itiraz edemezsin.' };
    }
    if (!this.room.players.some((p) => p.id === targetPlayerId)) {
      return { ok: false, error: 'Hedef oyuncu bulunamadı.' };
    }

    const answerText = normalizeAnswer(
      this.answers[targetPlayerId] ? this.answers[targetPlayerId][categoryId] : ''
    );
    if (!answerText) {
      return { ok: false, error: 'Boş cevaba itiraz edilemez.' };
    }

    const key = `${targetPlayerId}::${categoryId}`;
    if (!this.objections[key]) {
      this.objections[key] = new Set();
    }
    if (this.objections[key].has(voterId)) {
      this.objections[key].delete(voterId);
    } else {
      this.objections[key].add(voterId);
    }

    // Bir itiraz değiştiğinde hazır onaylarını sıfırla ki herkes güncel puanı görsün
    this.readyForNextRound.clear();
    this.broadcastState();
    return { ok: true };
  }

  handleReadyNextRound(playerId) {
    if (this.phase !== 'voting') {
      return { ok: false, error: 'Şu anda sonraki tura geçilemez.' };
    }

    this.readyForNextRound.add(playerId);
    const allReady = this.room.players.every((p) => this.readyForNextRound.has(p.id));
    if (allReady) {
      this.finalizeVotingAndContinue();
      return { ok: true, advanced: true };
    }

    this.broadcastState();
    return { ok: true, advanced: false };
  }

  onPlayerLeave(leavingPlayerId) {
    if (this.destroyed || this.phase === 'finished') return;

    this.finishedWriting.delete(leavingPlayerId);
    this.readyForNextRound.delete(leavingPlayerId);
    this.rematchRequests.delete(leavingPlayerId);

    for (const voters of Object.values(this.objections)) {
      voters.delete(leavingPlayerId);
    }

    if (this.phase === 'writing') {
      const allFinished =
        this.room.players.length > 0 &&
        this.room.players.every((p) => this.finishedWriting.has(p.id));
      if (allFinished) {
        this.enterVotingPhase();
        return;
      }
    } else if (this.phase === 'voting') {
      const allReady =
        this.room.players.length > 0 &&
        this.room.players.every((p) => this.readyForNextRound.has(p.id));
      if (allReady) {
        this.finalizeVotingAndContinue();
        return;
      }
    }

    this.broadcastState();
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
    return [...this.room.players]
      .map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        frameColor: p.frameColor,
        score: this.scores[p.id] || 0,
        isWinner: !this.isDraw && p.id === this.winnerId,
      }))
      .sort((a, b) => b.score - a.score);
  }

  getStateForPlayer(playerId) {
    const now = Date.now();
    const remainingMs =
      this.phase === 'writing' && this.roundEndsAt
        ? Math.max(0, this.roundEndsAt - now)
        : 0;

    const voting = this.phase === 'voting' ? this.evaluateVotingResults() : null;

    return {
      gameId: 'isim-sehir',
      matchCount: this.matchCount,
      round: this.round,
      phase: this.phase,
      letter: this.currentLetter,
      usedLetters: Array.from(this.usedLetters),
      settings: {
        ...this.settings,
        categoryMeta: this.settings.categories.map((id) => ({
          id,
          label: CATEGORY_LABEL_MAP[id] || id,
        })),
      },
      roundDurationMs: this.roundDurationMs,
      remainingMs,
      meId: playerId,
      myAnswers: this.answers[playerId] ? { ...this.answers[playerId] } : {},
      myFinishedWriting: this.finishedWriting.has(playerId),
      finishedCount: this.finishedWriting.size,
      myReadyNextRound: this.readyForNextRound.has(playerId),
      readyNextCount: this.readyForNextRound.size,
      players: this.room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        frameColor: p.frameColor,
        isHost: p.isHost,
        score: this.scores[p.id] || 0,
        roundScore: voting ? voting.perPlayerRoundTotal[p.id] || 0 : 0,
        finishedWriting: this.finishedWriting.has(p.id),
        readyNextRound: this.readyForNextRound.has(p.id),
      })),
      voting: voting
        ? {
            majorityThreshold: voting.majorityThreshold,
            categories: voting.categoriesEval.map((cat) => ({
              categoryId: cat.categoryId,
              label: cat.label,
              entries: cat.entries.map((entry) => ({
                playerId: entry.playerId,
                nickname: entry.nickname,
                avatar: entry.avatar,
                frameColor: entry.frameColor,
                text: entry.text,
                points: entry.points,
                status: entry.status,
                voteCount: entry.voteCount,
                majorityThreshold: entry.majorityThreshold,
                iObjected: entry.voters.includes(playerId),
                canObject:
                  entry.playerId !== playerId &&
                  Boolean(entry.text) &&
                  !entry.wrongLetter,
              })),
            })),
          }
        : null,
      standings: this.phase === 'finished' ? this.getStandings() : null,
      matchResult:
        this.phase === 'finished'
          ? {
              winnerId: this.winnerId,
              isDraw: this.isDraw,
              outcome: this.isDraw
                ? 'draw'
                : this.winnerId === playerId
                  ? 'win'
                  : 'lose',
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
    id: 'isim-sehir',
    name: 'Modern İsim-Şehir',
    shortDescription: 'Seçili harfle kategorileri doldur, itiraz oylamasıyla puanları kap ve podyuma çık!',
    description:
      '2–8 kişilik modern klasik İsim-Şehir. Kendi kategorilerini, tur süreni ve kazanma puanını belirle; benzersiz cevaplarla +10 puan topla!',
    icon: '📝',
    coverStyle: 'isim-sehir',
    minPlayers: 2,
    maxPlayers: 8,
    manualStart: true,
    status: 'active',
    badge: '2–8 Oyuncu • Parti',
    rules: [
      'Her tur rastgele oynanabilir bir Türkçe harf seçilir (çıkan harf tekrar gelmez).',
      'Benzersiz cevap +10 puan, aynı cevap +5 puan, boş veya geçersiz cevap 0 puandır.',
      'Oylama ekranında uydurma cevaplara itiraz edebilirsin; çoğunluk geçersiz derse 0 puan alır.',
    ],
    settingsConfig: {
      categories: ALL_CATEGORIES,
      durations: VALID_DURATIONS,
      targetScores: VALID_TARGET_SCORES,
      minCategories: 3,
      defaults: DEFAULT_SETTINGS,
    },
  },
  ALL_CATEGORIES,
  PLAYABLE_LETTERS,
  DEFAULT_SETTINGS,
  sanitizeSettings,
  createSession(room, emitToPlayer, options) {
    return new IsimSehirSession(room, emitToPlayer, options);
  },
};
