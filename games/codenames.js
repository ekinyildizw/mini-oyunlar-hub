'use strict';

// 280+ özenle seçilmiş, çağrışımı zengin Türkçe Kod Adları kelime havuzu
const TURKISH_WORD_POOL = Array.from(
  new Set([
    'DENİZ', 'GÜNEŞ', 'YILDIZ', 'KÖPRÜ', 'ANAHTAR', 'GÖLGE', 'KARTAL', 'SAAT', 'PUSULA', 'KULE',
    'EJDERHA', 'ELMAS', 'HAZİNE', 'KORSAN', 'FIRTINA', 'VOLKAN', 'TİYATRO', 'MASKE', 'ŞİFRE', 'AJAN',
    'KAPTAN', 'LİMAN', 'ADA', 'ORMAN', 'ÇÖL', 'BUZUL', 'KUTUP', 'ROKET', 'GEZEGEN', 'UYDU',
    'LAZER', 'ROBOT', 'BÜYÜCÜ', 'ŞÖVALYE', 'KALE', 'TAÇ', 'KILIÇ', 'KALKAN', 'YAY', 'GEMİ',
    'DENİZALTI', 'HELİKOPTER', 'TREN', 'METRO', 'İSTASYON', 'BİLET', 'PASAPORT', 'BAVUL', 'HARİTA', 'DÜRBÜN',
    'AYNA', 'KRİSTAL', 'FENER', 'MUM', 'ATEŞ', 'DUMAN', 'KÜL', 'ŞİMŞEK', 'BULUT', 'YAĞMUR',
    'GÖKKUŞAĞI', 'RÜZGAR', 'DALGA', 'OKYANUS', 'NEHİR', 'ŞELALE', 'GÖL', 'KANYON', 'MAĞARA', 'ZİRVE',
    'DAĞ', 'TEPE', 'VADİ', 'YAYLA', 'TARLA', 'BAHÇE', 'ÇİÇEK', 'GÜL', 'PAPATYA', 'LALE',
    'KAKTÜS', 'PALMİYE', 'ÇINAR', 'MEŞE', 'YAPRAK', 'KÖK', 'TOHUM', 'MEYVE', 'ELMA', 'PORTAKAL',
    'LİMON', 'KİRAZ', 'ÇİLEK', 'KARPUZ', 'ÜZÜM', 'NAR', 'CEVİZ', 'FINDIK', 'BAL', 'ŞEKER',
    'KAHVE', 'ÇAY', 'SÜT', 'EKMEK', 'PEYNİR', 'ZEYTİN', 'ÇİKOLATA', 'DONDURMA', 'PASTA', 'BÖREK',
    'BAHARAT', 'TUZ', 'BİBER', 'SARIMSAK', 'SOĞAN', 'DOMATES', 'PATATES', 'MISIR', 'PİRİNÇ', 'UN',
    'ASLAN', 'KAPLAN', 'KURT', 'TİLKİ', 'AYI', 'PANDA', 'FİL', 'ZÜRAFA', 'ZEBRA', 'MAYMUN',
    'YUNUS', 'BALİNA', 'KÖPEKBALIĞI', 'AHTAPOT', 'DENİZANASI', 'PENGUEN', 'BAYKUŞ', 'ŞAHİN', 'PAPAĞAN', 'KUĞU',
    'KELEBEK', 'ARI', 'KARINCA', 'ÖRÜMCEK', 'AKREP', 'YILAN', 'TİMSAH', 'KAPLUMBAĞA', 'KURBAĞA', 'AT',
    'KEDİ', 'KÖPEK', 'TAVŞAN', 'SİNCAP', 'KİRPİ', 'GEYİK', 'DEVE', 'KANGURU', 'KOALA', 'FLAMİNGO',
    'DOKTOR', 'PİLOT', 'ASTRONOT', 'AŞÇI', 'RESSAM', 'MÜZİSYEN', 'YAZAR', 'MİMAR', 'MÜHENDİS', 'ÖĞRETMEN',
    'HAKİM', 'AVUKAT', 'POLİS', 'İTFAİYECİ', 'DEDEKTİF', 'CASUS', 'BİLİM', 'FİZİK', 'KİMYA', 'MATEMATİK',
    'TARİH', 'COĞRAFYA', 'FELSEFE', 'SANAT', 'SİNEMA', 'MÜZİK', 'OPERA', 'BALE', 'KONSER', 'SAHNE',
    'PİYANO', 'GİTAR', 'KEMAN', 'DAVUL', 'FLÜT', 'MİKROFON', 'KAMERA', 'EKRAN', 'KLAVYE', 'FARE',
    'İNTERNET', 'BULUT', 'VERİ', 'KOD', 'OYUN', 'ZAR', 'SATRANÇ', 'VEZİR', 'PİYON', 'FİL',
    'FUTBOL', 'BASKETBOL', 'TENİS', 'YÜZME', 'BOKS', 'OKÇULUK', 'KAYAK', 'SÖRF', 'MARATON', 'STADYUM',
    'KUPA', 'MADALYA', 'ŞAMPİYON', 'HAKEM', 'TAKIM', 'KAPTAN', 'FORMA', 'DÜDÜK', 'KALE', 'GOL',
    'İSTANBUL', 'ANKARA', 'İZMİR', 'ANTALYA', 'KAPADOKYA', 'BOĞAZ', 'SARAY', 'MÜZE', 'KÜTÜPHANE', 'ÜNİVERSİTE',
    'HASTANE', 'HAVALİMANI', 'OTEL', 'RESTORAN', 'PAZAR', 'FABRİKA', 'BANKA', 'BORSA', 'ALTIN', 'GÜMÜŞ',
    'BAKIR', 'DEMİR', 'ÇELİK', 'CAM', 'MERMER', 'TAHTA', 'KAĞIT', 'KALEM', 'DEFTER', 'KİTAP',
    'MEKTUP', 'ZARF', 'PUL', 'GAZETE', 'DERGİ', 'RADYO', 'TELEVİZYON', 'TELEFON', 'PİL', 'KABLO',
    'MOTOR', 'TEKERLEK', 'FREN', 'DİREKSİYON', 'VİTES', 'KANAT', 'PERVANE', 'ÇAPA', 'YELKEN', 'KÜREK',
    'ŞEMSİYE', 'GÖZLÜK', 'ŞAPKA', 'ELDİVEN', 'ATKI', 'PALTO', 'ÇİZME', 'KEMER', 'ÇANTA', 'CÜZDAN',
    'YÜZÜK', 'KOLYE', 'KÜPE', 'BİLEZİK', 'İNCİ', 'YAKUT', 'ZÜMRÜT', 'SAFİR', 'KADİFE', 'İPEK',
    'PAMUK', 'YÜN', 'DÜĞME', 'FERMUAR', 'İĞNE', 'İPLİK', 'MAKAS', 'ÇEKİÇ', 'TORNAVİDA', 'TESTERE',
    'MERDİVEN', 'ASANSÖR', 'BALKON', 'TERAS', 'ÇATI', 'BACA', 'PENCERE', 'KAPI', 'KİLİT', 'ZİL',
    'HALI', 'PERDE', 'KOLTUK', 'MASA', 'SANDALYE', 'YATAK', 'YASTIK', 'BATTANİYE', 'LAMBA', 'AVİZE',
    'BUZDOLABI', 'FIRIN', 'TAVA', 'TENCERE', 'BIÇAK', 'ÇATAL', 'KAŞIK', 'BARDAK', 'FİNCAN', 'TABAK',
    'RÜYA', 'KABUS', 'SIR', 'EFSANE', 'MASAL', 'DESTAN', 'ZAMAN', 'GELECEK', 'GEÇMİŞ', 'UZAY',
    'GALAKSİ', 'KARA', 'BEYAZ', 'KIRMIZI', 'MAVİ', 'YEŞİL', 'SARI', 'MOR', 'TURUNCU', 'PEMBE',
  ])
);

const VALID_TURN_TIMERS = [0, 60, 90]; // 0 = Sınırsız

const DEFAULT_SETTINGS = {
  turnDurationSec: 60,
};

function sanitizeSettings(raw = {}) {
  const parsed = Number(raw.turnDurationSec);
  const turnDurationSec = VALID_TURN_TIMERS.includes(parsed)
    ? parsed
    : DEFAULT_SETTINGS.turnDurationSec;
  return { turnDurationSec };
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeTurkishUpper(str) {
  if (typeof str !== 'string') return '';
  return str.trim().replace(/\s+/g, ' ').toLocaleUpperCase('tr-TR');
}

function getTeamCounts(room) {
  const red = room.players.filter((p) => p.team === 'red');
  const blue = room.players.filter((p) => p.team === 'blue');
  return { red, blue };
}

function onLobbyPlayerJoin(room, player) {
  const { red, blue } = getTeamCounts(room);
  const targetTeam = red.length <= blue.length ? 'red' : 'blue';
  const teamMembers = targetTeam === 'red' ? red : blue;
  const hasSpymaster = teamMembers.some((p) => p.role === 'spymaster');

  player.team = targetTeam;
  player.role = hasSpymaster ? 'operative' : 'spymaster';
}

function handleLobbyAction(room, playerId, type, payload = {}) {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return { ok: false, error: 'Oyuncu bulunamadı.' };

  if (type === 'set_team_role') {
    const team = payload.team === 'blue' ? 'blue' : payload.team === 'red' ? 'red' : player.team || 'red';
    const role = payload.role === 'spymaster' ? 'spymaster' : 'operative';

    if (role === 'spymaster') {
      const existingSpy = room.players.find(
        (p) => p.id !== playerId && p.team === team && p.role === 'spymaster'
      );
      if (existingSpy) {
        return {
          ok: false,
          error: `${team === 'red' ? 'Kırmızı' : 'Mavi'} takımda zaten bir İpucu Verici (${existingSpy.nickname}) var.`,
        };
      }
    }

    player.team = team;
    player.role = role;
    return { ok: true };
  }

  if (type === 'randomize_teams') {
    if (!player.isHost) {
      return { ok: false, error: 'Takımları yalnızca oda kurucusu rastgele dağıtabilir.' };
    }
    const shuffled = shuffleArray(room.players);
    shuffled.forEach((p, idx) => {
      p.team = idx % 2 === 0 ? 'red' : 'blue';
      p.role = idx < 2 ? 'spymaster' : 'operative';
    });
    return { ok: true };
  }

  return { ok: false, error: 'Bilinmeyen lobi komutu.' };
}

function validateStart(room) {
  if (room.players.length < 4) {
    return { ok: false, error: 'Codenames için en az 4 oyuncu gerekiyor (her takımda 1 İpucu Verici + 1 Ajan).' };
  }
  const { red, blue } = getTeamCounts(room);
  const redSpies = red.filter((p) => p.role === 'spymaster');
  const blueSpies = blue.filter((p) => p.role === 'spymaster');
  const redOps = red.filter((p) => p.role === 'operative');
  const blueOps = blue.filter((p) => p.role === 'operative');

  if (redSpies.length !== 1) {
    return { ok: false, error: 'Kırmızı takımda tam 1 İpucu Verici (Spymaster) olmalı.' };
  }
  if (blueSpies.length !== 1) {
    return { ok: false, error: 'Mavi takımda tam 1 İpucu Verici (Spymaster) olmalı.' };
  }
  if (redOps.length < 1) {
    return { ok: false, error: 'Kırmızı takımda en az 1 Ajan (Tahminci) olmalı.' };
  }
  if (blueOps.length < 1) {
    return { ok: false, error: 'Mavi takımda en az 1 Ajan (Tahminci) olmalı.' };
  }
  return { ok: true };
}

class CodenamesSession {
  constructor(room, emitToPlayer, options = {}) {
    this.room = room;
    this.emitToPlayer = emitToPlayer;
    this.onMatchEnd = typeof options.onMatchEnd === 'function' ? options.onMatchEnd : null;
    this.settings = sanitizeSettings(room.settings || {});
    this.turnDurationMs =
      typeof options.turnDurationMs === 'number'
        ? options.turnDurationMs
        : this.settings.turnDurationSec * 1000;

    this.timers = new Set();
    this.destroyed = false;
    this.matchCount = 0;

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
    this.phase = 'playing'; // 'playing' | 'finished'
    this.startingTeam = Math.random() < 0.5 ? 'red' : 'blue';
    this.currentTeam = this.startingTeam;
    this.turnPhase = 'clue'; // 'clue' | 'guess'
    this.currentClue = null;
    this.guessesRemaining = 0;
    this.clueHistory = [];
    this.lastEvent = null;
    this.winnerTeam = null;
    this.winReason = null;
    this.rematchRequests = new Set();
    this.suggestions = {}; // playerId -> cardIndex

    // 25 rastgele kelime ve 9 / 8 / 7 / 1 renk dağılımı
    const words = shuffleArray(TURKISH_WORD_POOL).slice(0, 25);
    const secondTeam = this.startingTeam === 'red' ? 'blue' : 'red';
    const colors = shuffleArray([
      ...Array(9).fill(this.startingTeam),
      ...Array(8).fill(secondTeam),
      ...Array(7).fill('neutral'),
      'assassin',
    ]);

    this.board = words.map((word, index) => ({
      index,
      word,
      color: colors[index],
      revealed: false,
      revealedBy: null,
    }));

    this.startTurnTimer();
  }

  startTurnTimer() {
    this.clearTimers();
    if (this.destroyed || this.phase !== 'playing') return;
    if (this.turnDurationMs > 0) {
      this.turnEndsAt = Date.now() + this.turnDurationMs;
      this.schedule(() => {
        if (this.phase === 'playing') {
          this.lastEvent = {
            type: 'timeout',
            team: this.currentTeam,
            message: `${this.currentTeam === 'red' ? 'Kırmızı' : 'Mavi'} takımın süresi doldu! Sıra rakibe geçti.`,
          };
          this.switchTeamTurn();
        }
      }, this.turnDurationMs);
    } else {
      this.turnEndsAt = null;
    }
  }

  switchTeamTurn() {
    this.currentTeam = this.currentTeam === 'red' ? 'blue' : 'red';
    this.turnPhase = 'clue';
    this.currentClue = null;
    this.guessesRemaining = 0;
    this.suggestions = {};
    this.startTurnTimer();
    this.broadcastState();
  }

  getRemainingCounts() {
    let red = 0;
    let blue = 0;
    for (const card of this.board) {
      if (!card.revealed) {
        if (card.color === 'red') red += 1;
        if (card.color === 'blue') blue += 1;
      }
    }
    return { red, blue };
  }

  finishMatch(winnerTeam, reason) {
    this.clearTimers();
    this.phase = 'finished';
    this.winnerTeam = winnerTeam;
    this.winReason = reason;
    this.turnEndsAt = null;
    this.suggestions = {};
    this.broadcastState();

    if (this.onMatchEnd) {
      const winnerIds = this.room.players
        .filter((p) => p.team === winnerTeam)
        .map((p) => p.id);
      this.onMatchEnd({
        gameId: 'codenames',
        winnerId: winnerIds[0] || null,
        winnerIds,
        isDraw: false,
        players: this.room.players,
      });
    }
  }

  handleAction(playerId, type, payload = {}) {
    if (this.destroyed) return { ok: false, error: 'Oyun oturumu sonlandı.' };
    const player = this.room.players.find((p) => p.id === playerId);
    if (!player) return { ok: false, error: 'Bu odada oyuncu değilsin.' };
    if (this.phase !== 'playing') return { ok: false, error: 'Bu maç zaten tamamlandı.' };

    if (type === 'give_clue') return this.handleGiveClue(player, payload);
    if (type === 'suggest_card') return this.handleSuggestCard(player, payload);
    if (type === 'guess_card') return this.handleGuessCard(player, payload);
    if (type === 'end_turn') return this.handleEndTurn(player);

    return { ok: false, error: 'Bilinmeyen oyun hamlesi.' };
  }

  handleGiveClue(player, { word, count } = {}) {
    if (player.team !== this.currentTeam || player.role !== 'spymaster') {
      return { ok: false, error: 'Şu anda yalnızca sırası gelen takımın İpucu Vericisi ipucu verebilir.' };
    }
    if (this.turnPhase !== 'clue') {
      return { ok: false, error: 'Bu tur için ipucu zaten verildi.' };
    }

    const cleanWord = normalizeTurkishUpper(word);
    if (!cleanWord || cleanWord.length < 2 || cleanWord.length > 24) {
      return { ok: false, error: 'İpucu 2 ile 24 karakter arasında tek bir kelime olmalıdır.' };
    }
    if (/\s/.test(cleanWord)) {
      return { ok: false, error: 'İpucu yalnızca TEK kelimeden oluşmalıdır (boşluk içeremez).' };
    }

    const unrevealedMatch = this.board.find(
      (c) => !c.revealed && (c.word === cleanWord || c.word.includes(cleanWord) && cleanWord.length >= 4 && cleanWord === c.word)
    );
    if (unrevealedMatch) {
      return { ok: false, error: 'Tahtadaki açık olmayan bir kelimeyi ipucu olarak veremezsin!' };
    }

    const num = Number(count);
    if (!Number.isInteger(num) || num < 1 || num > 9) {
      return { ok: false, error: 'İpucu sayısı 1 ile 9 arasında olmalıdır.' };
    }

    this.currentClue = {
      word: cleanWord,
      count: num,
      team: this.currentTeam,
      by: player.nickname,
    };
    this.clueHistory.unshift(this.currentClue);
    if (this.clueHistory.length > 14) this.clueHistory.pop();

    this.turnPhase = 'guess';
    // Resmi Codenames kuralı: verilen sayı + 1 bonus tahmin hakkı
    this.guessesRemaining = num + 1;
    this.suggestions = {};
    this.lastEvent = {
      type: 'clue',
      team: this.currentTeam,
      message: `${player.nickname} ipucu verdi: "${cleanWord} - ${num}"`,
    };

    this.startTurnTimer();
    this.broadcastState();
    return { ok: true };
  }

  handleSuggestCard(player, { index } = {}) {
    if (player.team !== this.currentTeam || player.role !== 'operative') {
      return { ok: true };
    }
    if (this.turnPhase !== 'guess') return { ok: true };

    if (index === null || index === undefined) {
      delete this.suggestions[player.id];
      this.broadcastState();
      return { ok: true };
    }

    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= 25 || this.board[idx].revealed) {
      return { ok: false, error: 'Geçersiz kart seçimi.' };
    }

    if (this.suggestions[player.id] === idx) {
      delete this.suggestions[player.id];
    } else {
      this.suggestions[player.id] = idx;
    }

    this.broadcastState();
    return { ok: true };
  }

  handleGuessCard(player, { index } = {}) {
    if (player.team !== this.currentTeam || player.role !== 'operative') {
      return { ok: false, error: 'Şu anda yalnızca sırası gelen takımın Ajanları tahmin yapabilir.' };
    }
    if (this.turnPhase !== 'guess') {
      return { ok: false, error: 'Önce İpucu Vericinin ipucu vermesi gerekiyor.' };
    }

    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= 25) {
      return { ok: false, error: 'Geçersiz kart.' };
    }

    const card = this.board[idx];
    if (card.revealed) {
      return { ok: false, error: 'Bu kart zaten açılmış.' };
    }

    card.revealed = true;
    card.revealedBy = player.nickname;

    // Bu karta yapılan önerileri temizle
    for (const [pid, sIdx] of Object.entries(this.suggestions)) {
      if (sIdx === idx) delete this.suggestions[pid];
    }

    const otherTeam = this.currentTeam === 'red' ? 'blue' : 'red';

    // 1. SUİKASTÇI (SİYAH) -> Anında kayıp!
    if (card.color === 'assassin') {
      this.lastEvent = {
        type: 'assassin',
        team: this.currentTeam,
        message: `💀 ${player.nickname} SUİKASTÇI kartını (${card.word}) açtı! ${otherTeam === 'red' ? 'Kırmızı' : 'Mavi'} Takım kazandı!`,
      };
      this.finishMatch(otherTeam, 'assassin');
      return { ok: true };
    }

    const remaining = this.getRemainingCounts();

    // 2. Kendi takımının rengi -> Doğru tahmin!
    if (card.color === this.currentTeam) {
      this.guessesRemaining -= 1;
      this.lastEvent = {
        type: 'hit',
        team: this.currentTeam,
        message: `✓ ${player.nickname} doğru bildi: ${card.word}!`,
      };

      if (remaining[this.currentTeam] === 0) {
        this.finishMatch(this.currentTeam, 'all_found');
        return { ok: true };
      }

      if (this.guessesRemaining <= 0) {
        this.switchTeamTurn();
        return { ok: true };
      }

      this.broadcastState();
      return { ok: true };
    }

    // 3. Rakip takımın rengi -> Tur biter (ve rakibin son kartıysa rakip kazanır!)
    if (card.color === otherTeam) {
      this.lastEvent = {
        type: 'opponent_card',
        team: this.currentTeam,
        message: `⚠️ ${player.nickname} rakip takımın kartını (${card.word}) açtı! Sıra geçti.`,
      };
      if (remaining[otherTeam] === 0) {
        this.finishMatch(otherTeam, 'opponent_revealed_last');
        return { ok: true };
      }
      this.switchTeamTurn();
      return { ok: true };
    }

    // 4. Tarafsız kart -> Tur biter
    this.lastEvent = {
      type: 'neutral',
      team: this.currentTeam,
      message: `• ${player.nickname} tarafsız kartı (${card.word}) açtı. Sıra rakibe geçti.`,
    };
    this.switchTeamTurn();
    return { ok: true };
  }

  handleEndTurn(player) {
    if (player.team !== this.currentTeam || player.role !== 'operative') {
      return { ok: false, error: 'Turu yalnızca sırası gelen takımın Ajanları bitirebilir.' };
    }
    if (this.turnPhase !== 'guess') {
      return { ok: false, error: 'Şu anda tur bitirilemez.' };
    }
    this.lastEvent = {
      type: 'end_turn',
      team: this.currentTeam,
      message: `${player.nickname} turu sonlandırdı. Sıra rakip takıma geçti.`,
    };
    this.switchTeamTurn();
    return { ok: true };
  }

  onPlayerLeave(leavingPlayerId) {
    delete this.suggestions[leavingPlayerId];
    this.rematchRequests.delete(leavingPlayerId);

    // Kalan oyuncular hala her takımda 1 spymaster + 1 ajan şartını sağlıyor mu?
    const check = validateStart(this.room);
    if (!check.ok) {
      return false; // Odayı güvenli şekilde kapat ve bildir
    }
    this.broadcastState();
    return true;
  }

  requestRematch(playerId) {
    if (this.destroyed) return { ok: false, error: 'Oyun oturumu sonlandı.' };
    if (this.phase !== 'finished') return { ok: false, error: 'Maç henüz bitmedi.' };

    this.rematchRequests.add(playerId);
    const allReady =
      this.room.players.length >= 4 &&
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

  getStateForPlayer(playerId) {
    const me = this.room.players.find((p) => p.id === playerId) || null;
    const isSpymaster = Boolean(me && me.role === 'spymaster');
    const canSeeKey = isSpymaster || this.phase === 'finished';
    const remaining = this.getRemainingCounts();
    const now = Date.now();
    const remainingMs =
      this.phase === 'playing' && this.turnEndsAt ? Math.max(0, this.turnEndsAt - now) : null;

    // Kart başına öneren ajanların listesini derle
    const cardSuggestions = {};
    for (const [pid, cardIdx] of Object.entries(this.suggestions)) {
      const p = this.room.players.find((pl) => pl.id === pid);
      if (p) {
        if (!cardSuggestions[cardIdx]) cardSuggestions[cardIdx] = [];
        cardSuggestions[cardIdx].push({
          id: p.id,
          nickname: p.nickname,
          avatar: p.avatar,
          frameColor: p.frameColor,
        });
      }
    }

    return {
      gameId: 'codenames',
      matchCount: this.matchCount,
      phase: this.phase,
      startingTeam: this.startingTeam,
      currentTeam: this.currentTeam,
      turnPhase: this.turnPhase,
      currentClue: this.currentClue,
      guessesRemaining: this.guessesRemaining,
      clueHistory: [...this.clueHistory],
      lastEvent: this.lastEvent,
      remaining,
      turnDurationSec: this.settings.turnDurationSec,
      remainingMs,
      me: me
        ? {
            id: me.id,
            nickname: me.nickname,
            avatar: me.avatar,
            frameColor: me.frameColor,
            team: me.team,
            role: me.role,
            suggestedIndex:
              typeof this.suggestions[me.id] === 'number' ? this.suggestions[me.id] : null,
          }
        : null,
      players: this.room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        frameColor: p.frameColor,
        team: p.team,
        role: p.role,
      })),
      board: this.board.map((card) => ({
        index: card.index,
        word: card.word,
        revealed: card.revealed,
        revealedBy: card.revealedBy,
        // SADECE Spymaster (veya maç bitince) gizli renkleri görebilir!
        color: card.revealed || canSeeKey ? card.color : null,
        suggestions: cardSuggestions[card.index] || [],
      })),
      matchResult:
        this.phase === 'finished'
          ? {
              winnerTeam: this.winnerTeam,
              winReason: this.winReason,
              outcome: me && me.team === this.winnerTeam ? 'win' : 'lose',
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
    id: 'codenames',
    name: 'Codenames (Kod Adları)',
    shortDescription: 'İki takım, 25 gizli kod kelime ve 1 Suikastçı! İpuçlarını çöz, takımını zafere taşı.',
    description:
      '4–8 kişilik efsanevi takım kelime oyunu. İpucu Verici (Spymaster) gizli haritayı görür, Ajanlar tek kelimelik ipuçlarıyla kendi kartlarını bulmaya çalışır.',
    icon: '🕵️',
    coverStyle: 'codenames',
    minPlayers: 4,
    maxPlayers: 8,
    manualStart: true,
    status: 'active',
    badge: '4–8 Oyuncu • Takım',
    rules: [
      'Her takımda 1 İpucu Verici (Spymaster) ve en az 1 Ajan bulunmalıdır.',
      'Yalnızca İpucu Vericiler 5x5 tahtadaki gizli renkleri görebilir.',
      'Kendi rengini bilen devam eder; Siyah Suikastçıya basan takım oyunu anında kaybeder!',
    ],
    settingsConfig: {
      turnTimers: [
        { value: 0, label: 'Sınırsız' },
        { value: 60, label: '60 sn' },
        { value: 90, label: '90 sn' },
      ],
      defaults: DEFAULT_SETTINGS,
    },
  },
  TURKISH_WORD_POOL,
  DEFAULT_SETTINGS,
  sanitizeSettings,
  onLobbyPlayerJoin,
  handleLobbyAction,
  validateStart,
  createSession(room, emitToPlayer, options) {
    return new CodenamesSession(room, emitToPlayer, options);
  },
};
