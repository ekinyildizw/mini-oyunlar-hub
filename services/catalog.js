'use strict';

const AVATARS = [
  { id: 'ninja', label: 'Ninja', image: '/assets/avatars/ninja.webp' },
  { id: 'robot', label: 'Robot', image: '/assets/avatars/robot.webp' },
  { id: 'cat', label: 'Siber Kedi', image: '/assets/avatars/cat.webp' },
  { id: 'alien', label: 'Uzaylı', image: '/assets/avatars/alien.webp' },
  { id: 'knight', label: 'Şövalye', image: '/assets/avatars/knight.webp' },
  { id: 'wizard', label: 'Büyücü', image: '/assets/avatars/wizard.webp' },
  { id: 'fox', label: 'Tilki', image: '/assets/avatars/fox.webp' },
  { id: 'astronaut', label: 'Astronot', image: '/assets/avatars/astronaut.webp' },
  { id: 'panda', label: 'Panda', image: '/assets/avatars/panda.webp' },
  { id: 'ghost', label: 'Hayalet', image: '/assets/avatars/ghost.webp' },
  { id: 'pirate', label: 'Korsan', image: '/assets/avatars/pirate.webp' },
  { id: 'dragon', label: 'Ejderha', image: '/assets/avatars/dragon.webp' },
  { id: 'samurai', label: 'Samuray', image: '/assets/avatars/samurai.webp' },
  { id: 'owl', label: 'Baykuş', image: '/assets/avatars/owl.webp' },
  { id: 'skeleton', label: 'İskelet Kral', image: '/assets/avatars/skeleton.webp' },
  { id: 'viking', label: 'Viking', image: '/assets/avatars/viking.webp' },
];

const FRAME_COLORS = [
  { id: '#6366f1', label: 'İndigo', hex: '#6366f1' },
  { id: '#38bdf8', label: 'Buz Mavisi', hex: '#38bdf8' },
  { id: '#34d399', label: 'Zümrüt', hex: '#34d399' },
  { id: '#f59e0b', label: 'Altın', hex: '#f59e0b' },
  { id: '#fb7185', label: 'Mercan', hex: '#fb7185' },
  { id: '#a855f7', label: 'Mor', hex: '#a855f7' },
  { id: '#f97316', label: 'Turuncu', hex: '#f97316' },
  { id: '#ec4899', label: 'Pembe', hex: '#ec4899' },
];

const VALID_AVATAR_IDS = new Set(AVATARS.map((a) => a.id));
const VALID_FRAME_COLORS = new Set(FRAME_COLORS.map((c) => c.hex.toLowerCase()));

// Eski sürümden kalan avatar ID'leri için geriye dönük eşleme
const LEGACY_AVATAR_MAP = {
  octopus: 'pirate',
  unicorn: 'samurai',
  tiger: 'viking',
  frog: 'skeleton',
};

const DEFAULT_AVATAR = 'ninja';
const DEFAULT_FRAME_COLOR = '#6366f1';

function normalizeAvatar(avatar) {
  if (typeof avatar === 'string') {
    if (VALID_AVATAR_IDS.has(avatar)) return avatar;
    if (LEGACY_AVATAR_MAP[avatar]) return LEGACY_AVATAR_MAP[avatar];
  }
  return DEFAULT_AVATAR;
}

function normalizeFrameColor(color) {
  if (typeof color === 'string') {
    const lower = color.trim().toLowerCase();
    if (VALID_FRAME_COLORS.has(lower)) {
      return lower;
    }
  }
  return DEFAULT_FRAME_COLOR;
}

module.exports = {
  AVATARS,
  FRAME_COLORS,
  VALID_AVATAR_IDS,
  VALID_FRAME_COLORS,
  DEFAULT_AVATAR,
  DEFAULT_FRAME_COLOR,
  normalizeAvatar,
  normalizeFrameColor,
};
