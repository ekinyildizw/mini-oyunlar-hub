'use strict';

const rpsGame = require('./rps');
const xoxGame = require('./xox');
const wordBombGame = require('./word-bomb');
const isimSehirGame = require('./isim-sehir');
const codenamesGame = require('./codenames');
const billiardsGame = require('./billiards');
const unoGame = require('./uno');

// Mevcut kapak görsellerini aktif oyun meta bilgilerine bağla
rpsGame.meta.thumbnail = '/assets/thumbnails/rps.webp';
xoxGame.meta.thumbnail = '/assets/thumbnails/xox.webp';

/**
 * Aktif oyun modülleri (7 aktif oyun).
 * Yeni bir oyun eklemek için:
 * 1. `games/<oyunAdi>.js` dosyasını oluştur (`meta` ve `createSession` export etsin).
 * 2. Aşağıdaki `ACTIVE_GAMES` haritasına ekle.
 * 3. `public/js/games/<oyunAdi>.js` istemci modülünü ekle ve `index.html` içine dahil et.
 */
const ACTIVE_GAMES = {
  [rpsGame.meta.id]: rpsGame,
  [xoxGame.meta.id]: xoxGame,
  [wordBombGame.meta.id]: wordBombGame,
  [isimSehirGame.meta.id]: isimSehirGame,
  [codenamesGame.meta.id]: codenamesGame,
  [billiardsGame.meta.id]: billiardsGame,
  [unoGame.meta.id]: unoGame,
};

/**
 * Hub'da pasif ("Yakında...") olarak gösterilecek gelecek oyun kartları.
 */
const COMING_SOON_GAMES = [
  {
    id: 'draw-coming-soon',
    name: 'Çiz & Tahmin Et',
    shortDescription: 'Hızlı çizim yeteneklerini konuştur, arkadaşların ne çizdiğini süre bitmeden tahmin etsin.',
    icon: '🎨',
    thumbnail: '/assets/thumbnails/draw.webp',
    minPlayers: 2,
    maxPlayers: 8,
    status: 'coming_soon',
    badge: 'Yakında...',
  },
  {
    id: 'air-hockey-coming-soon',
    name: 'Neon Hava Hokeyi',
    shortDescription: 'Yüksek tempolu dokunmatik neon hava hokeyi düellosu 314 Studios tarafından hazırlanıyor.',
    icon: '🏒',
    thumbnail: '/assets/thumbnails/air-hockey.webp',
    minPlayers: 2,
    maxPlayers: 2,
    status: 'coming_soon',
    badge: 'Yakında...',
  },
];

function getGameModule(gameId) {
  return ACTIVE_GAMES[gameId] || null;
}

function getPublicCatalog() {
  const active = Object.values(ACTIVE_GAMES).map((mod) => ({ ...mod.meta }));
  return [...active, ...COMING_SOON_GAMES];
}

module.exports = {
  getGameModule,
  getPublicCatalog,
};
