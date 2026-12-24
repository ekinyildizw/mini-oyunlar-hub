(function () {
  'use strict';

  const DEFAULT_AVATARS = [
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
    const imgSrc = av.image || `/assets/avatars/${av.id}.webp`;
    return `
      <span
        class="avatar-badge avatar-${size}"
        style="--frame-color: ${hex};"
        title="${av.label}"
        aria-hidden="true"
      >
        <span class="avatar-inner">
          <img
            src="${imgSrc}"
            alt="${av.label}"
            class="avatar-img"
            loading="lazy"
            decoding="async"
          />
        </span>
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
