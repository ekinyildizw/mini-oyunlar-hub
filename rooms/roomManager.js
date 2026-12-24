'use strict';

const { getGameModule } = require('../games');
const {
  normalizeAvatar,
  normalizeFrameColor,
} = require('../services/catalog');

// Okunması kolay büyük harf ve rakamlar (0/O, 1/I/L gibi karışan karakterler hariç)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 4;

function sanitizeNickname(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 16);
}

function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
}

class RoomManager {
  constructor(io, options = {}) {
    this.io = io;
    this.gameOptions = options.gameOptions || {};
    this.authService = options.authService || null;
    this.rooms = new Map(); // code -> room
    this.socketToRoom = new Map(); // socketId -> code
  }

  generateUniqueCode() {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i += 1) {
        const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
        code += CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    let fallback = '';
    for (let i = 0; i < CODE_LENGTH + 1; i += 1) {
      const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
      fallback += CODE_ALPHABET[idx];
    }
    return fallback;
  }

  async resolvePlayerIdentity({ nickname, authToken, avatar, frameColor }) {
    if (authToken && this.authService) {
      const profile = await this.authService.getProfileFromToken(authToken);
      if (profile) {
        return {
          ok: true,
          userId: profile.id,
          nickname: profile.username,
          avatar: normalizeAvatar(profile.avatar),
          frameColor: normalizeFrameColor(profile.frame_color),
          isAuthenticated: true,
        };
      }
    }

    const cleanName = sanitizeNickname(nickname);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Takma adın en az 2 karakter olmalı.' };
    }

    return {
      ok: true,
      userId: null,
      nickname: cleanName,
      avatar: normalizeAvatar(avatar),
      frameColor: normalizeFrameColor(frameColor),
      isAuthenticated: false,
    };
  }

  getRoomInfo(code) {
    const normalized = normalizeRoomCode(code);
    const room = this.rooms.get(normalized);
    if (!room) return null;

    const gameMod = getGameModule(room.gameId);
    const host = room.players.find((p) => p.isHost) || room.players[0] || null;
    return {
      code: room.code,
      gameId: room.gameId,
      gameName: gameMod ? gameMod.meta.name : room.gameId,
      gameIcon: gameMod ? gameMod.meta.icon : '🎮',
      status: room.status,
      inProgress: room.status !== 'waiting',
      playerCount: room.players.length,
      minPlayers: room.minPlayers,
      maxPlayers: room.maxPlayers,
      isFull: room.players.length >= room.maxPlayers,
      hostNickname: host ? host.nickname : null,
      hostAvatar: host ? host.avatar : null,
      hostFrameColor: host ? host.frameColor : null,
    };
  }

  serializeRoom(room) {
    const gameMod = getGameModule(room.gameId);
    const startCheck =
      gameMod && typeof gameMod.validateStart === 'function'
        ? gameMod.validateStart(room)
        : room.players.length >= room.minPlayers
          ? { ok: true }
          : {
              ok: false,
              error: `Başlamak için en az ${room.minPlayers} oyuncu gerekiyor.`,
            };

    return {
      code: room.code,
      gameId: room.gameId,
      gameName: gameMod ? gameMod.meta.name : room.gameId,
      gameIcon: gameMod ? gameMod.meta.icon : '🎮',
      status: room.status,
      minPlayers: room.minPlayers,
      maxPlayers: room.maxPlayers,
      manualStart: Boolean(room.manualStart),
      canStart: Boolean(startCheck.ok),
      startError: startCheck.ok ? null : startCheck.error,
      settings: room.settings ? { ...room.settings } : {},
      players: room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        frameColor: p.frameColor,
        isHost: p.isHost,
        isAuthenticated: p.isAuthenticated,
        team: p.team || null,
        role: p.role || null,
      })),
    };
  }

  async createRoom(socket, { gameId, nickname, authToken, avatar, frameColor, settings } = {}) {
    const gameMod = getGameModule(gameId);
    if (!gameMod || gameMod.meta.status !== 'active') {
      return { ok: false, error: 'Seçilen oyun şu anda aktif değil.' };
    }

    const identity = await this.resolvePlayerIdentity({
      nickname,
      authToken,
      avatar,
      frameColor,
    });
    if (!identity.ok) {
      return { ok: false, error: identity.error };
    }

    this.leaveRoom(socket, 'switched');

    const initialSettings =
      typeof gameMod.sanitizeSettings === 'function'
        ? gameMod.sanitizeSettings(settings || {})
        : {};

    const code = this.generateUniqueCode();
    const firstPlayer = {
      id: socket.id,
      userId: identity.userId,
      nickname: identity.nickname,
      avatar: identity.avatar,
      frameColor: identity.frameColor,
      isAuthenticated: identity.isAuthenticated,
      isHost: true,
      team: null,
      role: null,
    };

    const room = {
      code,
      gameId: gameMod.meta.id,
      minPlayers: gameMod.meta.minPlayers,
      maxPlayers: gameMod.meta.maxPlayers,
      manualStart: Boolean(gameMod.meta.manualStart),
      settings: initialSettings,
      status: 'waiting',
      players: [firstPlayer],
      gameSession: null,
      createdAt: Date.now(),
    };

    if (typeof gameMod.onLobbyPlayerJoin === 'function') {
      gameMod.onLobbyPlayerJoin(room, firstPlayer);
    }

    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, code);
    socket.join(code);

    return { ok: true, room: this.serializeRoom(room) };
  }

  async joinRoom(socket, { code, nickname, authToken, avatar, frameColor } = {}) {
    const normalizedCode = normalizeRoomCode(code);
    if (!normalizedCode || normalizedCode.length < 4) {
      return { ok: false, error: 'Geçerli bir oda kodu gir (örn: K7M2).' };
    }

    const identity = await this.resolvePlayerIdentity({
      nickname,
      authToken,
      avatar,
      frameColor,
    });
    if (!identity.ok) {
      return { ok: false, error: identity.error };
    }

    const room = this.rooms.get(normalizedCode);
    if (!room) {
      return { ok: false, error: `"${normalizedCode}" kodlu bir oda bulunamadı.` };
    }

    if (room.players.some((p) => p.id === socket.id)) {
      return { ok: true, room: this.serializeRoom(room) };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'Bu odadaki oyun zaten başladı.' };
    }

    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: 'Bu oda şu anda dolu.' };
    }

    this.leaveRoom(socket, 'switched');

    const newPlayer = {
      id: socket.id,
      userId: identity.userId,
      nickname: identity.nickname,
      avatar: identity.avatar,
      frameColor: identity.frameColor,
      isAuthenticated: identity.isAuthenticated,
      isHost: false,
      team: null,
      role: null,
    };

    room.players.push(newPlayer);

    const gameMod = getGameModule(room.gameId);
    if (gameMod && typeof gameMod.onLobbyPlayerJoin === 'function') {
      gameMod.onLobbyPlayerJoin(room, newPlayer);
    }

    this.socketToRoom.set(socket.id, normalizedCode);
    socket.join(normalizedCode);

    const serialized = this.serializeRoom(room);
    this.io.to(normalizedCode).emit('room:update', serialized);

    // 2 kişilik klasik oyunlar otomatik başlar; parti/takım oyunlarında (manualStart) kurucu başlatır
    if (!room.manualStart && room.players.length >= room.minPlayers && !room.gameSession) {
      this.startGameForRoom(room);
    }

    return { ok: true, room: this.serializeRoom(room) };
  }

  updateRoomSettings(socket, nextSettings = {}) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) {
      return { ok: false, error: 'Aktif bir odada değilsin.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Oda bulunamadı.' };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'Oyun başladıktan sonra ayarlar değiştirilemez.' };
    }

    const player = room.players.find((p) => p.id === socket.id);
    if (!player || !player.isHost) {
      return { ok: false, error: 'Oda ayarlarını yalnızca oda kurucusu değiştirebilir.' };
    }

    const gameMod = getGameModule(room.gameId);
    if (gameMod && typeof gameMod.sanitizeSettings === 'function') {
      room.settings = gameMod.sanitizeSettings({
        ...room.settings,
        ...nextSettings,
      });
    }

    const serialized = this.serializeRoom(room);
    this.io.to(code).emit('room:update', serialized);
    return { ok: true, room: serialized };
  }

  handleLobbyAction(socket, { type, payload } = {}) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) {
      return { ok: false, error: 'Aktif bir odada değilsin.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Oda bulunamadı.' };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'Oyun başladıktan sonra lobi seçimi değiştirilemez.' };
    }

    const gameMod = getGameModule(room.gameId);
    if (!gameMod || typeof gameMod.handleLobbyAction !== 'function') {
      return { ok: false, error: 'Bu oyun lobi aksiyonlarını desteklemiyor.' };
    }

    const result = gameMod.handleLobbyAction(room, socket.id, type, payload || {});
    if (!result || !result.ok) {
      return result || { ok: false, error: 'İşlem gerçekleştirilemedi.' };
    }

    const serialized = this.serializeRoom(room);
    this.io.to(code).emit('room:update', serialized);
    return { ok: true, room: serialized };
  }

  startRoomGame(socket) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) {
      return { ok: false, error: 'Aktif bir odada değilsin.' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Oda bulunamadı.' };
    }

    if (room.status !== 'waiting') {
      return { ok: false, error: 'Oyun zaten başladı.' };
    }

    const player = room.players.find((p) => p.id === socket.id);
    if (!player || !player.isHost) {
      return { ok: false, error: 'Oyunu yalnızca oda kurucusu başlatabilir.' };
    }

    const gameMod = getGameModule(room.gameId);
    if (gameMod && typeof gameMod.validateStart === 'function') {
      const check = gameMod.validateStart(room);
      if (!check.ok) {
        return { ok: false, error: check.error };
      }
    } else if (room.players.length < room.minPlayers) {
      return {
        ok: false,
        error: `Başlamak için en az ${room.minPlayers} oyuncu gerekiyor.`,
      };
    }

    this.startGameForRoom(room);
    return { ok: true, room: this.serializeRoom(room) };
  }

  async handleMatchEnd({ winnerId, winnerIds, isDraw, players }) {
    if (!this.authService || !Array.isArray(players)) return;

    const winningSet = new Set();
    if (!isDraw) {
      if (Array.isArray(winnerIds)) {
        for (const id of winnerIds) {
          if (id) winningSet.add(id);
        }
      }
      if (winnerId) winningSet.add(winnerId);
    }

    const outcomes = players
      .filter((p) => Boolean(p.userId))
      .map((p) => ({
        socketId: p.id,
        userId: p.userId,
        didWin: winningSet.has(p.id),
      }));

    if (outcomes.length === 0) return;

    try {
      const updates = await this.authService.recordMatchStats(outcomes);
      for (const item of updates) {
        this.io.to(item.socketId).emit('profile:stats_updated', {
          profile: item.profile,
        });
      }
    } catch (err) {
      console.error('[RoomManager] handleMatchEnd stats update failed:', err);
    }
  }

  startGameForRoom(room) {
    const gameMod = getGameModule(room.gameId);
    if (!gameMod) return;

    room.status = 'playing';

    const emitToPlayer = (playerId, eventName, data) => {
      this.io.to(playerId).emit(eventName, data);
    };

    const perGameOptions = {
      ...(this.gameOptions[room.gameId] || {}),
      onMatchEnd: (matchSummary) => {
        this.handleMatchEnd(matchSummary);
      },
    };

    room.gameSession = gameMod.createSession(room, emitToPlayer, perGameOptions);

    const serialized = this.serializeRoom(room);
    for (const player of room.players) {
      this.io.to(player.id).emit('game:started', {
        gameId: room.gameId,
        room: serialized,
        state: room.gameSession.getStateForPlayer(player.id),
      });
    }
  }

  handleGameAction(socket, { type, payload } = {}) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) {
      return { ok: false, error: 'Aktif bir odada değilsin.' };
    }

    const room = this.rooms.get(code);
    if (!room || !room.gameSession) {
      return { ok: false, error: 'Oyun henüz başlamadı.' };
    }

    return room.gameSession.handleAction(socket.id, type, payload);
  }

  handleRematchRequest(socket) {
    const code = this.socketToRoom.get(socket.id);
    if (!code) {
      return { ok: false, error: 'Aktif bir odada değilsin.' };
    }

    const room = this.rooms.get(code);
    if (!room || !room.gameSession) {
      return { ok: false, error: 'Aktif bir oyun bulunamadı.' };
    }

    return room.gameSession.requestRematch(socket.id);
  }

  leaveRoom(socket, reason = 'left') {
    const code = this.socketToRoom.get(socket.id);
    if (!code) return;

    this.socketToRoom.delete(socket.id);
    socket.leave(code);

    const room = this.rooms.get(code);
    if (!room) return;

    const leavingPlayer = room.players.find((p) => p.id === socket.id);
    room.players = room.players.filter((p) => p.id !== socket.id);

    if (room.players.length === 0) {
      if (room.gameSession) {
        room.gameSession.destroy();
        room.gameSession = null;
      }
      this.rooms.delete(code);
      return;
    }

    if (leavingPlayer && leavingPlayer.isHost && !room.players.some((p) => p.isHost)) {
      room.players[0].isHost = true;
    }

    if (room.status === 'waiting') {
      const serialized = this.serializeRoom(room);
      this.io.to(code).emit('room:update', serialized);
      if (leavingPlayer) {
        this.io.to(code).emit('room:notice', {
          message:
            reason === 'disconnected'
              ? `${leavingPlayer.nickname} bağlantıyı kopardı.`
              : `${leavingPlayer.nickname} odadan ayrıldı.`,
        });
      }
      return;
    }

    if (
      room.gameSession &&
      typeof room.gameSession.onPlayerLeave === 'function' &&
      room.players.length >= room.minPlayers
    ) {
      const keepAlive = room.gameSession.onPlayerLeave(socket.id);
      if (keepAlive !== false) {
        this.io.to(code).emit('room:update', this.serializeRoom(room));
        if (leavingPlayer) {
          this.io.to(code).emit('room:notice', {
            message:
              reason === 'disconnected'
                ? `${leavingPlayer.nickname} bağlantıyı kopardı — oyun devam ediyor.`
                : `${leavingPlayer.nickname} odadan ayrıldı — oyun devam ediyor.`,
          });
        }
        return;
      }
    }

    if (room.gameSession) {
      room.gameSession.destroy();
      room.gameSession = null;
    }

    if (leavingPlayer) {
      for (const remaining of room.players) {
        this.socketToRoom.delete(remaining.id);
        const remainingSocket = this.io.sockets.sockets.get(remaining.id);
        if (remainingSocket) {
          remainingSocket.leave(code);
        }
        this.io.to(remaining.id).emit('room:opponent_left', {
          code,
          nickname: leavingPlayer.nickname,
          reason,
          message:
            reason === 'disconnected'
              ? `${leavingPlayer.nickname} bağlantıyı kopardı.`
              : `${leavingPlayer.nickname} odadan ayrıldı.`,
        });
      }
    }

    this.rooms.delete(code);
  }

  getStats() {
    return {
      activeRooms: this.rooms.size,
      activePlayers: this.socketToRoom.size,
    };
  }
}

module.exports = {
  RoomManager,
  sanitizeNickname,
  normalizeRoomCode,
};
