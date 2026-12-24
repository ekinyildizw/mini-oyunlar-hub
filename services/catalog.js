'use strict';

const AVATARS = [
  { id: 'ninja', label: 'Ninja', emoji: '🥷', bg: 'linear-gradient(135deg, #312e81, #4f46e5)' },
  { id: 'robot', label: 'Robot', emoji: '🤖', bg: 'linear-gradient(135deg, #0f766e, #06b6d4)' },
  { id: 'cat', label: 'Kedi', emoji: '🐱', bg: 'linear-gradient(135deg, #9a3412, #f59e0b)' },
  { id: 'alien', label: 'Uzaylı', emoji: '👽', bg: 'linear-gradient(135deg, #14532d, #22c55e)' },
  { id: 'knight', label: 'Şövalye', emoji: '🛡️', bg: 'linear-gradient(135deg, #1e3a8a, #3b82f6)' },
  { id: 'wizard', label: 'Büyücü', emoji: '🧙', bg: 'linear-gradient(135deg, #581c87, #a855f7)' },
  { id: 'fox', label: 'Tilki', emoji: '🦊', bg: 'linear-gradient(135deg, #9a3412, #fb923c)' },
  { id: 'astronaut', label: 'Astronot', emoji: '👨‍🚀', bg: 'linear-gradient(135deg, #1e293b, #38bdf8)' },
  { id: 'panda', label: 'Panda', emoji: '🐼', bg: 'linear-gradient(135deg, #334155, #94a3b8)' },
  { id: 'dragon', label: 'Ejderha', emoji: '🐉', bg: 'linear-gradient(135deg, #7f1d1d, #ef4444)' },
  { id: 'owl', label: 'Baykuş', emoji: '🦉', bg: 'linear-gradient(135deg, #451a03, #d97706)' },
  { id: 'octopus', label: 'Ahtapot', emoji: '🐙', bg: 'linear-gradient(135deg, #831843, #ec4899)' },
  { id: 'ghost', label: 'Hayalet', emoji: '👻', bg: 'linear-gradient(135deg, #312e81, #818cf8)' },
  { id: 'unicorn', label: 'Tekboynuz', emoji: '🦄', bg: 'linear-gradient(135deg, #701a75, #e879f9)' },
  { id: 'tiger', label: 'Kaplan', emoji: '🐯', bg: 'linear-gradient(135deg, #78350f, #fbbf24)' },
  { id: 'frog', label: 'Kurbağa', emoji: '🐸', bg: 'linear-gradient(135deg, #166534, #4ade80)' },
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

const DEFAULT_AVATAR = 'ninja';
const DEFAULT_FRAME_COLOR = '#6366f1';

function normalizeAvatar(avatar) {
  if (typeof avatar === 'string' && VALID_AVATAR_IDS.has(avatar)) {
    return avatar;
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
