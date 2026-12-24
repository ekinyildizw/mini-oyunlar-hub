'use strict';

const { getGameModule } = require('../games');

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
    // Çok yüksek yoğunlukta 5 haneli koda geç
    let fallback = '';
    for (let i = 0; i < CODE_LENGTH + 1; i += 1) {
      const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
      fallback += CODE_ALPHABET[idx];
    }
    return fallback;
  }

  getRoomInfo(code) {
    const normalized = normalizeRoomCode(code);
    const room = this.rooms.get(normalized);
    if (!room) return null;

    const gameMod = getGameModule(room.gameId);
    return {
      code: room.code,
      gameId: room.gameId,
      gameName: gameMod ? gameMod.meta.name : room.gameId,
      gameIcon: gameMod ? gameMod.meta.icon : '🎮',
      status: room.status,
      playerCount: room.players.length,
      maxPlayers: room.maxPlayers,
      isFull: room.players.length >= room.maxPlayers,
      hostNickname: room.players[0] ? room.players[0].nickname : null,
    };
  }

  serializeRoom(room) {
    const gameMod = getGameModule(room.gameId);
    return {
      code: room.code,
      gameId: room.gameId,
      gameName: gameMod ? gameMod.meta.name : room.gameId,
      gameIcon: gameMod ? gameMod.meta.icon : '🎮',
      status: room.status,
      minPlayers: room.minPlayers,
      maxPlayers: room.maxPlayers,
      players: room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isHost: p.isHost,
      })),
    };
  }

  createRoom(socket, { gameId, nickname }) {
    const gameMod = getGameModule(gameId);
    if (!gameMod || gameMod.meta.status !== 'active') {
      return { ok: false, error: 'Seçilen oyun şu anda aktif değil.' };
    }

    const cleanName = sanitizeNickname(nickname);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Takma adın en az 2 karakter olmalı.' };
    }

    // Oyuncu zaten başka bir odadaysa önce oradan temiz çık
    this.leaveRoom(socket, 'switched');

    const code = this.generateUniqueCode();
    const room = {
      code,
      gameId: gameMod.meta.id,
      minPlayers: gameMod.meta.minPlayers,
      maxPlayers: gameMod.meta.maxPlayers,
      status: 'waiting', // 'waiting' | 'playing'
      players: [
        {
          id: socket.id,
          nickname: cleanName,
          isHost: true,
        },
      ],
      gameSession: null,
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketToRoom.set(socket.id, code);
    socket.join(code);

    const serialized = this.serializeRoom(room);
    return { ok: true, room: serialized };
  }

  joinRoom(socket, { code, nickname }) {
    const normalizedCode = normalizeRoomCode(code);
    if (!normalizedCode || normalizedCode.length < 4) {
      return { ok: false, error: 'Geçerli bir oda kodu gir (örn: K7M2).' };
    }

    const cleanName = sanitizeNickname(nickname);
    if (cleanName.length < 2) {
      return { ok: false, error: 'Takma adın en az 2 karakter olmalı.' };
    }

    const room = this.rooms.get(normalizedCode);
    if (!room) {
      return { ok: false, error: `"${normalizedCode}" kodlu bir oda bulunamadı.` };
    }

    if (room.players.some((p) => p.id === socket.id)) {
      return { ok: true, room: this.serializeRoom(room) };
    }

    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: 'Bu oda şu anda dolu.' };
    }

    // Başka bir odadaysa önce oradan ayrıl
    this.leaveRoom(socket, 'switched');

    room.players.push({
      id: socket.id,
      nickname: cleanName,
      isHost: false,
    });

    this.socketToRoom.set(socket.id, normalizedCode);
    socket.join(normalizedCode);

    const serialized = this.serializeRoom(room);
    this.io.to(normalizedCode).emit('room:update', serialized);

    // Gerekli oyuncu sayısına ulaşıldıysa oyunu başlat
    if (room.players.length >= room.minPlayers && !room.gameSession) {
      this.startGameForRoom(room);
    }

    return { ok: true, room: this.serializeRoom(room) };
  }

  startGameForRoom(room) {
    const gameMod = getGameModule(room.gameId);
    if (!gameMod) return;

    room.status = 'playing';

    const emitToPlayer = (playerId, eventName, data) => {
      this.io.to(playerId).emit(eventName, data);
    };

    const perGameOptions = this.gameOptions[room.gameId] || {};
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

    // Oyun oturumunu ve zamanlayıcıları temizle
    if (room.gameSession) {
      room.gameSession.destroy();
      room.gameSession = null;
    }

    // Odada kalan diğer oyunculara temiz bildirim gönder ve odayı kapat
    if (room.players.length > 0 && leavingPlayer) {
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
