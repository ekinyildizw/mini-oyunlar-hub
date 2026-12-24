'use strict';

require('dotenv').config();

const http = require('http');
const path = require('path');
const express = require('express');
const { Server } = require('socket.io');

const { getPublicCatalog } = require('./games');
const { RoomManager } = require('./rooms/roomManager');
const { AVATARS, FRAME_COLORS } = require('./services/catalog');
const { createSupabaseProfileStore } = require('./services/profileStore');
const { createAuthService } = require('./services/authService');

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  if (req.body && typeof req.body.token === 'string') {
    return req.body.token.trim();
  }
  return null;
}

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

  const profileStore =
    options.profileStore ||
    createSupabaseProfileStore({
      url: process.env.SUPABASE_URL,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    });

  const authService = createAuthService({
    profileStore,
    sessionSecret: options.sessionSecret,
  });

  const roomManager = new RoomManager(io, {
    gameOptions: options.gameOptions || {},
    authService,
  });

  app.disable('x-powered-by');
  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  // Sağlık kontrolü (Render.com health check uyumlu)
  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      brand: 'Tudy Gaming Hub by 314 Studios',
      supabaseConnected: authService.isConfigured(),
      uptime: Math.floor(process.uptime()),
      ...roomManager.getStats(),
    });
  });

  // Modüler oyun kataloğu
  app.get('/api/games', (_req, res) => {
    res.json({ games: getPublicCatalog() });
  });

  // Avatar & çerçeve rengi kataloğu
  app.get('/api/catalog', (_req, res) => {
    res.json({
      avatars: AVATARS,
      frameColors: FRAME_COLORS,
      authEnabled: authService.isConfigured(),
    });
  });

  // Hesap Oluşturma
  app.post('/api/auth/register', async (req, res) => {
    const result = await authService.register(req.body || {});
    const status = result.status || (result.ok ? 201 : 400);
    return res.status(status).json(result);
  });

  // Giriş Yapma
  app.post('/api/auth/login', async (req, res) => {
    const result = await authService.login(req.body || {});
    const status = result.status || (result.ok ? 200 : 401);
    return res.status(status).json(result);
  });

  // Aktif oturum profil bilgisi
  app.get('/api/auth/me', async (req, res) => {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Oturum bulunamadı.' });
    }
    const profile = await authService.getProfileFromToken(token);
    if (!profile) {
      return res.status(401).json({ ok: false, error: 'Oturum geçersiz veya süresi dolmuş.' });
    }
    return res.json({ ok: true, profile });
  });

  // Profil Avatar ve Çerçeve Rengi Güncelleme
  app.post('/api/profile/update', async (req, res) => {
    const token = extractBearerToken(req);
    const result = await authService.updateProfile(token, req.body || {});
    const status = result.status || (result.ok ? 200 : 400);
    return res.status(status).json(result);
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
    socket.on('room:create', async (payload, ack) => {
      try {
        const result = await roomManager.createRoom(socket, payload || {});
        if (typeof ack === 'function') ack(result);
      } catch (err) {
        console.error('[Socket] room:create error:', err);
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Oda oluşturulurken bir hata oluştu.' });
        }
      }
    });

    socket.on('room:join', async (payload, ack) => {
      try {
        const result = await roomManager.joinRoom(socket, payload || {});
        if (typeof ack === 'function') ack(result);
      } catch (err) {
        console.error('[Socket] room:join error:', err);
        if (typeof ack === 'function') {
          ack({ ok: false, error: 'Odaya katılınırken bir hata oluştu.' });
        }
      }
    });

    socket.on('room:leave', (_payload, ack) => {
      roomManager.leaveRoom(socket, 'left');
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('room:update_settings', (payload, ack) => {
      const result = roomManager.updateRoomSettings(socket, payload || {});
      if (typeof ack === 'function') ack(result);
    });

    socket.on('room:lobby_action', (payload, ack) => {
      const result = roomManager.handleLobbyAction(socket, payload || {});
      if (typeof ack === 'function') ack(result);
    });

    socket.on('room:start_game', (_payload, ack) => {
      const result = roomManager.startRoomGame(socket);
      if (typeof ack === 'function') ack(result);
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

  return { app, server, io, roomManager, authService };
}

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  const { server, authService } = createAppServer();
  server.listen(PORT, () => {
    console.log(
      `Tudy Gaming Hub (by 314 Studios) http://localhost:${PORT} adresinde çalışıyor.`
    );
    if (!authService.isConfigured()) {
      console.log(
        '[Bilgi] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY tanımlı değil — misafir modu aktif.'
      );
    }
  });
}

module.exports = { createAppServer };
