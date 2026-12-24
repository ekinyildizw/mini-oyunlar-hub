'use strict';

const rpsGame = require('./rps');
const xoxGame = require('./xox');

/**
 * Aktif oyun modülleri.
 * Yeni bir oyun eklemek için:
 * 1. `games/<oyunAdi>.js` dosyasını oluştur (`meta` ve `createSession` export etsin).
 * 2. Aşağıdaki `ACTIVE_GAMES` haritasına ekle.
 * 3. `public/js/games/<oyunAdi>.js` istemci modülünü ekle ve `index.html` içine dahil et.
 */
const ACTIVE_GAMES = {
  [rpsGame.meta.id]: rpsGame,
  [xoxGame.meta.id]: xoxGame,
};

/**
 * Hub'da pasif ("Yakında...") olarak gösterilecek gelecek oyun kartları.
 */
const COMING_SOON_GAMES = [
  {
    id: 'more-coming-soon',
    name: 'Yeni Mini Oyunlar',
    shortDescription: 'Sayı Tahmin, Refleks Düellosu ve daha fazlası 314 Studios tarafından geliştiriliyor.',
    icon: '🎲',
    accent: 'slate',
    minPlayers: 2,
    maxPlayers: 4,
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
