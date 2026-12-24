'use strict';

const crypto = require('crypto');
const {
  VALID_AVATAR_IDS,
  VALID_FRAME_COLORS,
  normalizeAvatar,
  normalizeFrameColor,
} = require('./catalog');

const USERNAME_REGEX = /^[a-zA-Z0-9_çğıöşüÇĞİÖŞÜ-]+$/;
const SCRYPT_KEYLEN = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;

  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length);
  if (keyBuf.length !== derivedBuf.length) return false;

  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function sanitizeProfile(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    avatar: normalizeAvatar(row.avatar),
    frame_color: normalizeFrameColor(row.frame_color),
    wins: Number(row.wins) || 0,
    games_played: Number(row.games_played) || 0,
  };
}

function createAuthService({ profileStore, sessionSecret }) {
  const secret =
    sessionSecret ||
    process.env.SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'tudy-gaming-hub-dev-fallback-secret';

  function signToken(profile) {
    const payload = Buffer.from(
      JSON.stringify({
        sub: profile.id,
        username: profile.username,
        iat: Date.now(),
      }),
      'utf8'
    ).toString('base64url');

    const sig = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('base64url');

    return `${payload}.${sig}`;
  }

  function verifyToken(token) {
    if (typeof token !== 'string' || !token.includes('.')) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payload, providedSig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(providedSig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }

    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!parsed || !parsed.sub) return null;
      return parsed;
    } catch (_err) {
      return null;
    }
  }

  function ensureStoreReady() {
    if (!profileStore || !profileStore.isConfigured()) {
      return {
        ok: false,
        status: 503,
        error:
          'Hesap sistemi şu anda yapılandırılmamış (SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli). Misafir olarak oynamaya devam edebilirsin.',
      };
    }
    return null;
  }

  async function register({ username, password, avatar, frame_color } = {}) {
    const notReady = ensureStoreReady();
    if (notReady) return notReady;

    const cleanUsername = typeof username === 'string' ? username.trim() : '';
    if (cleanUsername.length < 3 || cleanUsername.length > 16) {
      return {
        ok: false,
        status: 400,
        error: 'Kullanıcı adı 3 ile 16 karakter arasında olmalıdır.',
      };
    }

    if (!USERNAME_REGEX.test(cleanUsername)) {
      return {
        ok: false,
        status: 400,
        error: 'Kullanıcı adı yalnızca harf, rakam, tire (-) ve alt çizgi (_) içerebilir.',
      };
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      return {
        ok: false,
        status: 400,
        error: 'Şifre en az 6 karakter olmalıdır.',
      };
    }

    try {
      const existing = await profileStore.findByUsername(cleanUsername);
      if (existing) {
        return {
          ok: false,
          status: 409,
          error: 'Bu kullanıcı adı zaten alınmış. Başka bir kullanıcı adı dene.',
        };
      }

      const passwordHash = hashPassword(password);
      const created = await profileStore.createProfile({
        username: cleanUsername,
        password_hash: passwordHash,
        avatar: normalizeAvatar(avatar),
        frame_color: normalizeFrameColor(frame_color),
      });

      const profile = sanitizeProfile(created);
      const token = signToken(profile);
      return { ok: true, status: 201, profile, token };
    } catch (err) {
      if (err && err.code === '23505') {
        return {
          ok: false,
          status: 409,
          error: 'Bu kullanıcı adı zaten alınmış. Başka bir kullanıcı adı dene.',
        };
      }
      console.error('[AuthService] register error:', err);
      return {
        ok: false,
        status: 500,
        error: 'Kayıt sırasında bir sunucu hatası oluştu. Lütfen tekrar dene.',
      };
    }
  }

  async function login({ username, password } = {}) {
    const notReady = ensureStoreReady();
    if (notReady) return notReady;

    const cleanUsername = typeof username === 'string' ? username.trim() : '';
    if (!cleanUsername || typeof password !== 'string' || !password) {
      return {
        ok: false,
        status: 400,
        error: 'Kullanıcı adı ve şifre zorunludur.',
      };
    }

    try {
      const user = await profileStore.findByUsername(cleanUsername);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return {
          ok: false,
          status: 401,
          error: 'Kullanıcı adı veya şifre hatalı.',
        };
      }

      const profile = sanitizeProfile(user);
      const token = signToken(profile);
      return { ok: true, status: 200, profile, token };
    } catch (err) {
      console.error('[AuthService] login error:', err);
      return {
        ok: false,
        status: 500,
        error: 'Giriş sırasında bir sunucu hatası oluştu.',
      };
    }
  }

  async function getProfileFromToken(token) {
    if (!token || !profileStore || !profileStore.isConfigured()) {
      return null;
    }
    const decoded = verifyToken(token);
    if (!decoded) return null;

    try {
      const row = await profileStore.findById(decoded.sub);
      return sanitizeProfile(row);
    } catch (err) {
      console.error('[AuthService] getProfileFromToken error:', err);
      return null;
    }
  }

  async function updateProfile(token, { avatar, frame_color } = {}) {
    const notReady = ensureStoreReady();
    if (notReady) return notReady;

    const decoded = verifyToken(token);
    if (!decoded) {
      return {
        ok: false,
        status: 401,
        error: 'Oturumun geçersiz veya süresi dolmuş. Lütfen tekrar giriş yap.',
      };
    }

    if (typeof avatar !== 'string' || !VALID_AVATAR_IDS.has(avatar)) {
      return {
        ok: false,
        status: 400,
        error: 'Geçersiz karakter seçimi.',
      };
    }

    const cleanColor = typeof frame_color === 'string' ? frame_color.trim().toLowerCase() : '';
    if (!VALID_FRAME_COLORS.has(cleanColor)) {
      return {
        ok: false,
        status: 400,
        error: 'Geçersiz çerçeve rengi seçimi.',
      };
    }

    try {
      const updated = await profileStore.updateProfile(decoded.sub, {
        avatar,
        frame_color: cleanColor,
      });

      if (!updated) {
        return {
          ok: false,
          status: 404,
          error: 'Kullanıcı profili bulunamadı.',
        };
      }

      return { ok: true, status: 200, profile: sanitizeProfile(updated) };
    } catch (err) {
      console.error('[AuthService] updateProfile error:', err);
      return {
        ok: false,
        status: 500,
        error: 'Profil güncellenirken bir hata oluştu.',
      };
    }
  }

  async function recordMatchStats(playerOutcomes = []) {
    if (!profileStore || !profileStore.isConfigured()) {
      return [];
    }

    const updates = [];
    for (const entry of playerOutcomes) {
      if (!entry || !entry.userId) continue;
      try {
        const updated = await profileStore.recordMatchResult(entry.userId, {
          didWin: Boolean(entry.didWin),
        });
        if (updated) {
          updates.push({
            socketId: entry.socketId,
            profile: sanitizeProfile(updated),
          });
        }
      } catch (err) {
        console.error('[AuthService] recordMatchStats error:', err);
      }
    }
    return updates;
  }

  return {
    hashPassword,
    verifyPassword,
    signToken,
    verifyToken,
    register,
    login,
    getProfileFromToken,
    updateProfile,
    recordMatchStats,
    isConfigured: () => Boolean(profileStore && profileStore.isConfigured()),
  };
}

module.exports = {
  createAuthService,
  hashPassword,
  verifyPassword,
  sanitizeProfile,
};
