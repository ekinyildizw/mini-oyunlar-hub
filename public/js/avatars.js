(function () {
  'use strict';

  const DEFAULT_AVATARS = [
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

  const DEFAULT_FRAME_COLORS = [
    { id: '#6366f1', label: 'İndigo', hex: '#6366f1' },
    { id: '#38bdf8', label: 'Buz Mavisi', hex: '#38bdf8' },
    { id: '#34d399', label: 'Zümrüt', hex: '#34d399' },
    { id: '#f59e0b', label: 'Altın', hex: '#f59e0b' },
    { id: '#fb7185', label: 'Mercan', hex: '#fb7185' },
    { id: '#a855f7', label: 'Mor', hex: '#a855f7' },
    { id: '#f97316', label: 'Turuncu', hex: '#f97316' },
    { id: '#ec4899', label: 'Pembe', hex: '#ec4899' },
  ];

  let avatars = [...DEFAULT_AVATARS];
  let frameColors = [...DEFAULT_FRAME_COLORS];

  function setCatalog(nextAvatars, nextFrameColors) {
    if (Array.isArray(nextAvatars) && nextAvatars.length > 0) {
      avatars = nextAvatars;
    }
    if (Array.isArray(nextFrameColors) && nextFrameColors.length > 0) {
      frameColors = nextFrameColors;
    }
  }

  function getAvatars() {
    return avatars;
  }

  function getFrameColors() {
    return frameColors;
  }

  function getAvatarById(id) {
    return avatars.find((a) => a.id === id) || avatars[0];
  }

  function sanitizeHexColor(color) {
    if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim())) {
      return color.trim();
    }
    return '#6366f1';
  }

  function renderAvatarHtml(avatarId, frameColor, size = 'md') {
    const av = getAvatarById(avatarId);
    const hex = sanitizeHexColor(frameColor);
    return `
      <span
        class="avatar-badge avatar-${size}"
        style="--frame-color: ${hex}; --avatar-bg: ${av.bg};"
        title="${av.label}"
        aria-hidden="true"
      >
        <span class="avatar-inner">${av.emoji}</span>
      </span>
    `;
  }

  window.TudyAvatars = {
    setCatalog,
    getAvatars,
    getFrameColors,
    getAvatarById,
    sanitizeHexColor,
    renderAvatarHtml,
  };
})();
