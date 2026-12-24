'use strict';

const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const { getPublicCatalog } = require('./games');
const { RoomManager } = require('./rooms/roomManager');

function createAppServer(options = {}) {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: '*',
    },
    pingInterval: 15000,
    pingTimeout: 10000,
  });

  const roomManager = new RoomManager(io, {
    gameOptions: options.gameOptions || {},
  });

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  // Sağlık kontrolü (Render.com health check uyumlu)
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      uptime: Math.floor(process.uptime()),
      ...roomManager.getStats(),
    });
  });

  // Modüler oyun kataloğu
  app.get('/api/games', (_req, res) => {
    res.json({ games: getPublicCatalog() });
  });

  // Davet linki (?room=KOD) için oda ön bilgisi
  app.get('/api/rooms/:code', (req, res) => {
    const info = roomManager.getRoomInfo(req.params.code);
    if (!info) {
      return res.status(404).json({
        ok: false,
        error: 'Oda bulunamadı veya artık aktif değil.',
      });
    }
    return res.json({ ok: true, room: info });
  });

  // Socket.io bağlantı ve oda olayları
  io.on('connection', (socket) => {
    socket.on('room:create', (payload, ack) => {
      const result = roomManager.createRoom(socket, payload || {});
      if (typeof ack === 'function') ack(result);
    });

    socket.on('room:join', (payload, ack) => {
      const result = roomManager.joinRoom(socket, payload || {});
      if (typeof ack === 'function') ack(result);
    });

    socket.on('room:leave', (_payload, ack) => {
      roomManager.leaveRoom(socket, 'left');
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('game:action', (payload, ack) => {
      const result = roomManager.handleGameAction(socket, payload || {});
      if (typeof ack === 'function') ack(result);
    });

    socket.on('game:rematch', (_payload, ack) => {
      const result = roomManager.handleRematchRequest(socket);
      if (typeof ack === 'function') ack(result);
    });

    socket.on('disconnect', () => {
      roomManager.leaveRoom(socket, 'disconnected');
    });
  });

  // Bilinmeyen GET yolları için SPA fallback
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  return { app, server, io, roomManager };
}

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  const { server } = createAppServer();
  server.listen(PORT, () => {
    console.log(`Mini Oyunlar sunucusu http://localhost:${PORT} adresinde çalışıyor.`);
  });
}

module.exports = { createAppServer };
