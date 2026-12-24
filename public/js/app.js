(function () {
  'use strict';

  const STORAGE_NICKNAME_KEY = 'tudy_gaming_hub_nickname';
  const STORAGE_TOKEN_KEY = 'tudy_gaming_hub_token';
  const STORAGE_PROFILE_KEY = 'tudy_gaming_hub_profile';

  const state = {
    games: [],
    selectedGame: null,
    currentRoom: null,
    inviteCode: null,
    activeGameClient: null,
    lastGameId: 'rps',
    authMode: 'login',
    authToken: null,
    userProfile: null,
    draftAvatar: 'ninja',
    draftFrameColor: '#6366f1',
  };

  // DOM Elemanları
  const els = {
    views: {
      hub: document.getElementById('view-hub'),
      lobby: document.getElementById('view-lobby'),
      waiting: document.getElementById('view-waiting'),
      game: document.getElementById('view-game'),
    },
    brandHomeBtn: document.getElementById('brand-home-btn'),
    connectionPill: document.getElementById('connection-pill'),
    connectionLabel: document.getElementById('connection-label'),
    headerAuthBtn: document.getElementById('header-auth-btn'),
    headerProfileBtn: document.getElementById('header-profile-btn'),
    headerProfileAvatar: document.getElementById('header-profile-avatar'),
    headerProfileName: document.getElementById('header-profile-name'),
    headerLeaveBtn: document.getElementById('header-leave-btn'),

    // Hub
    gameGrid: document.getElementById('game-grid'),
    hubQuickJoinBtn: document.getElementById('hub-quick-join-btn'),

    // Lobby
    lobbyBackBtn: document.getElementById('lobby-back-btn'),
    lobbyGameIcon: document.getElementById('lobby-game-icon'),
    lobbyBadge: document.getElementById('lobby-badge'),
    lobbyTitle: document.getElementById('lobby-title'),
    lobbyDesc: document.getElementById('lobby-desc'),
    lobbyRules: document.getElementById('lobby-rules'),
    lobbyError: document.getElementById('lobby-error'),
    lobbyAccountCard: document.getElementById('lobby-account-card'),
    lobbyAccountAvatar: document.getElementById('lobby-account-avatar'),
    lobbyAccountName: document.getElementById('lobby-account-name'),
    lobbyEditProfileBtn: document.getElementById('lobby-edit-profile-btn'),
    lobbyGuestField: document.getElementById('lobby-guest-field'),
    lobbyOpenAuthLink: document.getElementById('lobby-open-auth-link'),
    nicknameInput: document.getElementById('nickname-input'),
    roomCodeInput: document.getElementById('room-code-input'),
    createRoomBtn: document.getElementById('create-room-btn'),
    joinRoomBtn: document.getElementById('join-room-btn'),
    lobbyNormalActions: document.getElementById('lobby-normal-actions'),
    lobbyInviteActions: document.getElementById('lobby-invite-actions'),
    inviteBanner: document.getElementById('invite-banner'),
    inviteBannerAvatar: document.getElementById('invite-banner-avatar'),
    inviteBannerTitle: document.getElementById('invite-banner-title'),
    inviteBannerSubtitle: document.getElementById('invite-banner-subtitle'),
    inviteJoinBtn: document.getElementById('invite-join-btn'),
    inviteCancelBtn: document.getElementById('invite-cancel-btn'),

    // Waiting Room
    waitingGameIcon: document.getElementById('waiting-game-icon'),
    waitingGameName: document.getElementById('waiting-game-name'),
    waitingTitle: document.getElementById('waiting-title'),
    waitingSubtitle: document.getElementById('waiting-subtitle'),
    waitingRoomCode: document.getElementById('waiting-room-code'),
    waitingPlayerCount: document.getElementById('waiting-player-count'),
    waitingPlayers: document.getElementById('waiting-players'),
    waitingSettingsPanel: document.getElementById('waiting-settings-panel'),
    waitingStartWrap: document.getElementById('waiting-start-wrap'),
    waitingStartBtn: document.getElementById('waiting-start-btn'),
    waitingHostNote: document.getElementById('waiting-host-note'),
    copyInviteBtn: document.getElementById('copy-invite-btn'),
    copyCodeBtn: document.getElementById('copy-code-btn'),
    nativeShareBtn: document.getElementById('native-share-btn'),
    waitingLeaveBtn: document.getElementById('waiting-leave-btn'),

    // Game
    gameMount: document.getElementById('game-mount'),

    // Auth Modal
    authModal: document.getElementById('auth-modal'),
    authCloseBtn: document.getElementById('auth-close-btn'),
    tabLogin: document.getElementById('tab-login'),
    tabRegister: document.getElementById('tab-register'),
    authError: document.getElementById('auth-error'),
    authForm: document.getElementById('auth-form'),
    authUsername: document.getElementById('auth-username'),
    authPassword: document.getElementById('auth-password'),
    authSubmitBtn: document.getElementById('auth-submit-btn'),
    authGuestBtn: document.getElementById('auth-guest-btn'),

    // Profile Modal
    profileModal: document.getElementById('profile-modal'),
    profileCloseBtn: document.getElementById('profile-close-btn'),
    profilePreviewAvatar: document.getElementById('profile-preview-avatar'),
    profileUsername: document.getElementById('profile-username'),
    statGamesPlayed: document.getElementById('stat-games-played'),
    statWins: document.getElementById('stat-wins'),
    statWinRate: document.getElementById('stat-win-rate'),
    profileError: document.getElementById('profile-error'),
    avatarGrid: document.getElementById('avatar-grid'),
    frameColorGrid: document.getElementById('frame-color-grid'),
    profileSaveBtn: document.getElementById('profile-save-btn'),
    profileLogoutBtn: document.getElementById('profile-logout-btn'),

    // Disconnect Modal
    disconnectModal: document.getElementById('disconnect-modal'),
    disconnectTitle: document.getElementById('disconnect-title'),
    disconnectMessage: document.getElementById('disconnect-message'),
    disconnectNewRoomBtn: document.getElementById('disconnect-new-room-btn'),
    disconnectHubBtn: document.getElementById('disconnect-hub-btn'),

    // Toast
    toastContainer: document.getElementById('toast-container'),
  };

  const socket = io({
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
    toast.textContent = message;
    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 180ms ease, transform 180ms ease';
      setTimeout(() => toast.remove(), 200);
    }, 2600);
  }

  function showBoxError(el, msg) {
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function switchView(name) {
    Object.entries(els.views).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });

    const inRoom = name === 'waiting' || name === 'game';
    els.headerLeaveBtn.classList.toggle('hidden', !inRoom);
  }

  function clearUrlRoomParam() {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }

  // Oturum & Yerel Depolama
  function persistSession(token, profile) {
    state.authToken = token || null;
    state.userProfile = profile || null;
    try {
      if (token && profile) {
        localStorage.setItem(STORAGE_TOKEN_KEY, token);
        localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
      } else {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
        localStorage.removeItem(STORAGE_PROFILE_KEY);
      }
    } catch (_err) {
      // sessizce geç
    }
    syncAccountUI();
  }

  function loadStoredSession() {
    try {
      const token = localStorage.getItem(STORAGE_TOKEN_KEY);
      const rawProfile = localStorage.getItem(STORAGE_PROFILE_KEY);
      if (token && rawProfile) {
        state.authToken = token;
        state.userProfile = JSON.parse(rawProfile);
      }
      const savedNick = localStorage.getItem(STORAGE_NICKNAME_KEY);
      if (savedNick && !state.userProfile) {
        els.nicknameInput.value = savedNick;
      }
    } catch (_err) {
      // sessizce geç
    }
  }

  function saveGuestNickname(name) {
    try {
      localStorage.setItem(STORAGE_NICKNAME_KEY, name);
    } catch (_err) {
      // sessizce geç
    }
  }

  function syncAccountUI() {
    const profile = state.userProfile;

    if (profile) {
      els.headerAuthBtn.classList.add('hidden');
      els.headerProfileBtn.classList.remove('hidden');
      els.headerProfileName.textContent = profile.username;
      els.headerProfileAvatar.innerHTML = window.TudyAvatars.renderAvatarHtml(
        profile.avatar,
        profile.frame_color,
        'xs'
      );

      els.lobbyAccountCard.classList.remove('hidden');
      els.lobbyGuestField.classList.add('hidden');
      els.lobbyAccountName.textContent = profile.username;
      els.lobbyAccountAvatar.innerHTML = window.TudyAvatars.renderAvatarHtml(
        profile.avatar,
        profile.frame_color,
        'sm'
      );
      els.nicknameInput.value = profile.username;
    } else {
      els.headerAuthBtn.classList.remove('hidden');
      els.headerProfileBtn.classList.add('hidden');

      els.lobbyAccountCard.classList.add('hidden');
      els.lobbyGuestField.classList.remove('hidden');
    }

    if (profile && !els.profileModal.classList.contains('hidden')) {
      renderProfileStats(profile);
    }
  }

  async function refreshSessionFromServer() {
    if (!state.authToken) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${state.authToken}` },
      });
      if (!res.ok) {
        persistSession(null, null);
        return;
      }
      const data = await res.json();
      if (data && data.ok && data.profile) {
        persistSession(state.authToken, data.profile);
      }
    } catch (_err) {
      // önbelleği koru
    }
  }

  // Auth Modalı
  function setAuthMode(mode) {
    state.authMode = mode;
    const isLogin = mode === 'login';
    els.tabLogin.classList.toggle('active', isLogin);
    els.tabLogin.setAttribute('aria-selected', isLogin ? 'true' : 'false');
    els.tabRegister.classList.toggle('active', !isLogin);
    els.tabRegister.setAttribute('aria-selected', !isLogin ? 'true' : 'false');
    els.authSubmitBtn.textContent = isLogin ? 'Giriş Yap' : 'Hesap Oluştur';
    els.authPassword.setAttribute('autocomplete', isLogin ? 'current-password' : 'new-password');
    showBoxError(els.authError, '');
  }

  function openAuthModal(mode = 'login') {
    setAuthMode(mode);
    els.authPassword.value = '';
    els.authModal.classList.remove('hidden');
    setTimeout(() => els.authUsername.focus(), 40);
  }

  function closeAuthModal() {
    els.authModal.classList.add('hidden');
    showBoxError(els.authError, '');
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    showBoxError(els.authError, '');

    const username = els.authUsername.value.trim();
    const password = els.authPassword.value;

    if (username.length < 3) {
      showBoxError(els.authError, 'Kullanıcı adı en az 3 karakter olmalıdır.');
      return;
    }
    if (password.length < 6) {
      showBoxError(els.authError, 'Şifre en az 6 karakter olmalıdır.');
      return;
    }

    const endpoint = state.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    els.authSubmitBtn.disabled = true;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        showBoxError(els.authError, (data && data.error) || 'İşlem başarısız oldu.');
        return;
      }

      persistSession(data.token, data.profile);
      closeAuthModal();

      if (state.authMode === 'register') {
        showToast(`Hoş geldin ${data.profile.username}! Karakterini seçebilirsin.`, 'success');
        openProfileModal();
      } else {
        showToast(`Tekrar hoş geldin, ${data.profile.username}!`, 'success');
      }
    } catch (_err) {
      showBoxError(els.authError, 'Sunucuya bağlanılamadı. Lütfen tekrar dene.');
    } finally {
      els.authSubmitBtn.disabled = false;
    }
  }

  // Profilim Modalı
  function renderProfileStats(profile) {
    const games = Number(profile.games_played) || 0;
    const wins = Number(profile.wins) || 0;
    const rate = games > 0 ? Math.round((wins / games) * 100) : 0;

    els.profileUsername.textContent = profile.username;
    els.statGamesPlayed.textContent = String(games);
    els.statWins.textContent = String(wins);
    els.statWinRate.textContent = `%${rate}`;
  }

  function renderProfilePreview() {
    els.profilePreviewAvatar.innerHTML = window.TudyAvatars.renderAvatarHtml(
      state.draftAvatar,
      state.draftFrameColor,
      'lg'
    );
  }

  function renderProfilePickers() {
    const avatars = window.TudyAvatars.getAvatars();
    const colors = window.TudyAvatars.getFrameColors();

    els.avatarGrid.innerHTML = avatars
      .map((av) => {
        const selected = av.id === state.draftAvatar;
        const imgSrc = av.image || `/assets/avatars/${av.id}.webp`;
        return `
          <button
            type="button"
            class="avatar-option ${selected ? 'is-selected' : ''}"
            data-avatar-id="${escapeHtml(av.id)}"
            role="radio"
            aria-checked="${selected ? 'true' : 'false'}"
          >
            <span class="avatar-option-thumb">
              <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(av.label)}" loading="lazy" decoding="async" />
            </span>
            <span class="avatar-option-name">${escapeHtml(av.label)}</span>
          </button>
        `;
      })
      .join('');

    els.frameColorGrid.innerHTML = colors
      .map((c) => {
        const selected = c.hex.toLowerCase() === state.draftFrameColor.toLowerCase();
        return `
          <button
            type="button"
            class="color-swatch ${selected ? 'is-selected' : ''}"
            data-frame-color="${escapeHtml(c.hex)}"
            style="--swatch-color: ${escapeHtml(c.hex)};"
            title="${escapeHtml(c.label)}"
            aria-label="${escapeHtml(c.label)}"
            role="radio"
            aria-checked="${selected ? 'true' : 'false'}"
          ></button>
        `;
      })
      .join('');

    els.avatarGrid.querySelectorAll('.avatar-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draftAvatar = btn.getAttribute('data-avatar-id');
        renderProfilePreview();
        renderProfilePickers();
      });
    });

    els.frameColorGrid.querySelectorAll('.color-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draftFrameColor = btn.getAttribute('data-frame-color');
        renderProfilePreview();
        renderProfilePickers();
      });
    });
  }

  function openProfileModal() {
    if (!state.userProfile) {
      openAuthModal('login');
      return;
    }
    showBoxError(els.profileError, '');
    state.draftAvatar = state.userProfile.avatar || 'ninja';
    state.draftFrameColor = state.userProfile.frame_color || '#6366f1';

    renderProfileStats(state.userProfile);
    renderProfilePreview();
    renderProfilePickers();
    els.profileModal.classList.remove('hidden');
  }

  function closeProfileModal() {
    els.profileModal.classList.add('hidden');
    showBoxError(els.profileError, '');
  }

  async function handleProfileSave() {
    if (!state.authToken || !state.userProfile) return;
    showBoxError(els.profileError, '');
    els.profileSaveBtn.disabled = true;

    try {
      const res = await fetch('/api/profile/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.authToken}`,
        },
        body: JSON.stringify({
          avatar: state.draftAvatar,
          frame_color: state.draftFrameColor,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        showBoxError(els.profileError, (data && data.error) || 'Profil güncellenemedi.');
        return;
      }

      persistSession(state.authToken, data.profile);
      closeProfileModal();
      showToast('Karakterin ve çerçeve rengin kaydedildi!', 'success');
    } catch (_err) {
      showBoxError(els.profileError, 'Sunucu bağlantısında hata oluştu.');
    } finally {
      els.profileSaveBtn.disabled = false;
    }
  }

  function handleLogout() {
    persistSession(null, null);
    closeProfileModal();
    showToast('Hesabından çıkış yapıldı.', 'info');
  }

  // Özel Koyu Neon SVG Kapaklar (Yeni Parti Oyunları İçin)
  function renderCardCoverHtml(game) {
    if (game.thumbnail) {
      return `
        <div class="game-card-cover">
          <img
            src="${escapeHtml(game.thumbnail)}"
            alt="${escapeHtml(game.name)}"
            class="game-card-thumb"
            loading="lazy"
            decoding="async"
          />
          <span class="cover-badge badge ${game.status === 'active' ? 'badge-active' : 'badge-soon'}">
            ${escapeHtml(game.badge || (game.status === 'active' ? 'Aktif' : 'Yakında...'))}
          </span>
        </div>
      `;
    }

    if (game.coverStyle === 'word-bomb') {
      return `
        <div class="game-card-cover cover-neon-bomb">
          <svg class="neon-cover-svg" viewBox="0 0 320 190" aria-hidden="true">
            <defs>
              <radialGradient id="wbGlow" cx="50%" cy="55%" r="50%">
                <stop offset="0%" stop-color="#f97316" stop-opacity="0.34" />
                <stop offset="55%" stop-color="#a855f7" stop-opacity="0.16" />
                <stop offset="100%" stop-color="#0d121b" stop-opacity="0" />
              </radialGradient>
              <linearGradient id="wbBody" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#1e293b" />
                <stop offset="100%" stop-color="#0f172a" />
              </linearGradient>
            </defs>
            <rect width="320" height="190" fill="url(#wbGlow)" />
            <g opacity="0.9">
              <rect x="34" y="42" width="42" height="42" rx="10" fill="rgba(56,189,248,0.12)" stroke="#38bdf8" stroke-width="2" />
              <text x="55" y="70" text-anchor="middle" fill="#7dd3fc" font-size="22" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">KA</text>
              <rect x="242" y="106" width="44" height="42" rx="10" fill="rgba(168,85,247,0.14)" stroke="#c084fc" stroke-width="2" />
              <text x="264" y="134" text-anchor="middle" fill="#e9d5ff" font-size="22" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">EL</text>
              <circle cx="256" cy="52" r="4" fill="#38bdf8" />
              <circle cx="64" cy="144" r="3.5" fill="#fb7185" />
            </g>
            <path d="M174 60 C186 38, 212 34, 224 48" fill="none" stroke="#fbbf24" stroke-width="4.5" stroke-linecap="round" />
            <circle cx="225" cy="48" r="7" fill="#fef08a" />
            <circle cx="225" cy="48" r="14" fill="#f97316" opacity="0.35" />
            <rect x="148" y="55" width="24" height="14" rx="4" fill="#334155" stroke="#38bdf8" stroke-width="2" />
            <circle cx="160" cy="112" r="46" fill="url(#wbBody)" stroke="#38bdf8" stroke-width="3.5" />
            <circle cx="160" cy="112" r="54" fill="none" stroke="#a855f7" stroke-width="1.5" stroke-dasharray="8 6" opacity="0.7" />
            <path d="M136 94 C142 82, 155 78, 166 80" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="4" stroke-linecap="round" />
            <text x="160" y="121" text-anchor="middle" fill="#fb7185" font-size="22" font-weight="800" font-family="JetBrains Mono, monospace">07.0</text>
          </svg>
          <span class="cover-badge badge badge-active">${escapeHtml(game.badge || 'Aktif')}</span>
        </div>
      `;
    }

    if (game.coverStyle === 'isim-sehir') {
      return `
        <div class="game-card-cover cover-neon-sheet">
          <svg class="neon-cover-svg" viewBox="0 0 320 190" aria-hidden="true">
            <defs>
              <radialGradient id="isGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.28" />
                <stop offset="60%" stop-color="#6366f1" stop-opacity="0.16" />
                <stop offset="100%" stop-color="#0d121b" stop-opacity="0" />
              </radialGradient>
            </defs>
            <rect width="320" height="190" fill="url(#isGlow)" />
            <g transform="translate(56, 26)">
              <rect x="0" y="0" width="144" height="138" rx="16" fill="rgba(15,23,42,0.9)" stroke="#38bdf8" stroke-width="2.5" />
              <line x1="18" y1="36" x2="126" y2="36" stroke="rgba(56,189,248,0.45)" stroke-width="2" />
              <line x1="18" y1="68" x2="112" y2="68" stroke="rgba(168,85,247,0.45)" stroke-width="2" />
              <line x1="18" y1="100" x2="122" y2="100" stroke="rgba(52,211,153,0.45)" stroke-width="2" />
              <text x="18" y="28" fill="#7dd3fc" font-size="11" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">İSİM • ŞEHİR • HAYVAN</text>
              <rect x="18" y="45" width="64" height="14" rx="5" fill="rgba(56,189,248,0.22)" />
              <rect x="18" y="77" width="82" height="14" rx="5" fill="rgba(168,85,247,0.22)" />
              <rect x="18" y="109" width="54" height="14" rx="5" fill="rgba(52,211,153,0.24)" />
              <text x="122" y="57" text-anchor="end" fill="#34d399" font-size="12" font-weight="800" font-family="JetBrains Mono, monospace">+10</text>
              <text x="122" y="89" text-anchor="end" fill="#38bdf8" font-size="12" font-weight="800" font-family="JetBrains Mono, monospace">+5</text>
              <text x="122" y="121" text-anchor="end" fill="#34d399" font-size="12" font-weight="800" font-family="JetBrains Mono, monospace">+10</text>
            </g>
            <g transform="translate(192, 54)">
              <rect x="0" y="0" width="76" height="76" rx="18" fill="rgba(99,102,241,0.26)" stroke="#a855f7" stroke-width="3" />
              <text x="38" y="51" text-anchor="middle" fill="#f8fafc" font-size="40" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">Ş</text>
            </g>
          </svg>
          <span class="cover-badge badge badge-active">${escapeHtml(game.badge || 'Aktif')}</span>
        </div>
      `;
    }

    if (game.coverStyle === 'codenames') {
      return `
        <div class="game-card-cover cover-neon-codenames">
          <svg class="neon-cover-svg" viewBox="0 0 320 190" aria-hidden="true">
            <defs>
              <radialGradient id="cnGlow" cx="50%" cy="50%" r="60%">
                <stop offset="0%" stop-color="#ef4444" stop-opacity="0.22" />
                <stop offset="55%" stop-color="#3b82f6" stop-opacity="0.18" />
                <stop offset="100%" stop-color="#0d121b" stop-opacity="0" />
              </radialGradient>
            </defs>
            <rect width="320" height="190" fill="url(#cnGlow)" />
            <g transform="translate(54, 30)">
              <rect x="0" y="0" width="64" height="36" rx="8" fill="rgba(239,68,68,0.25)" stroke="#fb7185" stroke-width="2" />
              <rect x="74" y="0" width="64" height="36" rx="8" fill="rgba(59,130,246,0.25)" stroke="#38bdf8" stroke-width="2" />
              <rect x="148" y="0" width="64" height="36" rx="8" fill="rgba(148,163,184,0.12)" stroke="rgba(148,163,184,0.35)" stroke-width="1.5" />
              <rect x="0" y="46" width="64" height="36" rx="8" fill="rgba(59,130,246,0.25)" stroke="#38bdf8" stroke-width="2" />
              <rect x="74" y="46" width="64" height="36" rx="8" fill="#090d14" stroke="#f8fafc" stroke-width="2.2" />
              <rect x="148" y="46" width="64" height="36" rx="8" fill="rgba(239,68,68,0.25)" stroke="#fb7185" stroke-width="2" />
              <rect x="0" y="92" width="64" height="36" rx="8" fill="rgba(148,163,184,0.12)" stroke="rgba(148,163,184,0.35)" stroke-width="1.5" />
              <rect x="74" y="92" width="64" height="36" rx="8" fill="rgba(239,68,68,0.25)" stroke="#fb7185" stroke-width="2" />
              <rect x="148" y="92" width="64" height="36" rx="8" fill="rgba(59,130,246,0.25)" stroke="#38bdf8" stroke-width="2" />
              <text x="32" y="23" text-anchor="middle" fill="#fecdd3" font-size="11" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">DENİZ</text>
              <text x="106" y="23" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">KULE</text>
              <text x="180" y="23" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">SAAT</text>
              <text x="32" y="69" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">ROKET</text>
              <text x="106" y="70" text-anchor="middle" fill="#f8fafc" font-size="16" font-weight="800">💀</text>
              <text x="180" y="69" text-anchor="middle" fill="#fecdd3" font-size="11" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">GÖLGE</text>
              <text x="32" y="115" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">AYNA</text>
              <text x="106" y="115" text-anchor="middle" fill="#fecdd3" font-size="11" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">ŞİFRE</text>
              <text x="180" y="115" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">AJAN</text>
            </g>
          </svg>
          <span class="cover-badge badge badge-active">${escapeHtml(game.badge || 'Aktif')}</span>
        </div>
      `;
    }

    if (game.coverStyle === 'pool') {
      return `
        <div class="game-card-cover cover-neon-pool">
          <svg class="neon-cover-svg" viewBox="0 0 320 190" aria-hidden="true">
            <defs>
              <radialGradient id="poolGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stop-color="#10b981" stop-opacity="0.34" />
                <stop offset="65%" stop-color="#0f766e" stop-opacity="0.16" />
                <stop offset="100%" stop-color="#0d121b" stop-opacity="0" />
              </radialGradient>
            </defs>
            <rect width="320" height="190" fill="url(#poolGlow)" />
            <rect x="28" y="26" width="264" height="138" rx="18" fill="#093831" stroke="#38bdf8" stroke-width="2.5" />
            <circle cx="38" cy="36" r="10" fill="#060a10" />
            <circle cx="282" cy="36" r="10" fill="#060a10" />
            <circle cx="38" cy="154" r="10" fill="#060a10" />
            <circle cx="282" cy="154" r="10" fill="#060a10" />
            <line x1="62" y1="126" x2="145" y2="96" stroke="#38bdf8" stroke-width="2" stroke-dasharray="6 5" opacity="0.8" />
            <line x1="20" y1="142" x2="88" y2="117" stroke="#f59e0b" stroke-width="6" stroke-linecap="round" />
            <circle cx="104" cy="111" r="14" fill="#f8fafc" />
            <circle cx="176" cy="95" r="24" fill="#0f172a" stroke="#a855f7" stroke-width="2.5" />
            <circle cx="176" cy="95" r="11" fill="#f8fafc" />
            <text x="176" y="100" text-anchor="middle" fill="#0f172a" font-size="14" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">8</text>
            <circle cx="222" cy="76" r="13" fill="#ef4444" />
            <circle cx="224" cy="116" r="13" fill="#facc15" />
          </svg>
          <span class="cover-badge badge badge-active">${escapeHtml(game.badge || 'Aktif')}</span>
        </div>
      `;
    }

    if (game.coverStyle === 'uno') {
      return `
        <div class="game-card-cover cover-neon-uno">
          <svg class="neon-cover-svg" viewBox="0 0 320 190" aria-hidden="true">
            <defs>
              <radialGradient id="unoGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.28" />
                <stop offset="55%" stop-color="#ec4899" stop-opacity="0.16" />
                <stop offset="100%" stop-color="#0d121b" stop-opacity="0" />
              </radialGradient>
            </defs>
            <rect width="320" height="190" fill="url(#unoGlow)" />
            <g transform="translate(88, 36) rotate(-14)">
              <rect x="0" y="0" width="70" height="106" rx="12" fill="#dc2626" stroke="#fecaca" stroke-width="2.5" />
              <text x="35" y="64" text-anchor="middle" fill="#ffffff" font-size="30" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">+2</text>
            </g>
            <g transform="translate(154, 24) rotate(14)">
              <rect x="0" y="0" width="70" height="106" rx="12" fill="#2563eb" stroke="#bfdbfe" stroke-width="2.5" />
              <text x="35" y="64" text-anchor="middle" fill="#ffffff" font-size="28" font-weight="800">🔄</text>
            </g>
            <g transform="translate(122, 30)">
              <rect x="0" y="0" width="76" height="114" rx="13" fill="#0f172a" stroke="#facc15" stroke-width="3" />
              <ellipse cx="38" cy="57" rx="28" ry="40" fill="rgba(250,204,21,0.15)" stroke="#38bdf8" stroke-width="2" transform="rotate(-18 38 57)" />
              <text x="38" y="67" text-anchor="middle" fill="#fef08a" font-size="28" font-weight="800" font-family="Plus Jakarta Sans, sans-serif">+4</text>
            </g>
          </svg>
          <span class="cover-badge badge badge-active">${escapeHtml(game.badge || 'Aktif')}</span>
        </div>
      `;
    }

    return `
      <div class="game-card-top">
        <div class="game-card-icon" aria-hidden="true">${escapeHtml(game.icon || '🎮')}</div>
        <span class="badge ${game.status === 'active' ? 'badge-active' : 'badge-soon'}">
          ${escapeHtml(game.badge || (game.status === 'active' ? 'Aktif' : 'Yakında...'))}
        </span>
      </div>
    `;
  }

  // Oyun Merkezi Render
  function renderHub() {
    els.gameGrid.innerHTML = '';

    for (const game of state.games) {
      const isActive = game.status === 'active';
      const card = document.createElement('article');
      card.className = `game-card ${isActive ? 'is-active' : 'is-coming-soon'}`;

      card.innerHTML = `
        ${renderCardCoverHtml(game)}
        <div class="game-card-body">
          <h3>${escapeHtml(game.name)}</h3>
          <p>${escapeHtml(game.shortDescription || '')}</p>
          <button type="button" class="btn ${isActive ? 'btn-primary' : 'btn-ghost'} btn-block" ${isActive ? '' : 'disabled'}>
            ${isActive ? 'Oyna' : 'Yakında...'}
          </button>
        </div>
      `;

      if (isActive) {
        card.addEventListener('click', () => openLobbyForGame(game));
      }

      els.gameGrid.appendChild(card);
    }
  }

  function findGameById(gameId) {
    return (
      state.games.find((g) => g.id === gameId) ||
      state.games.find((g) => g.status === 'active') ||
      null
    );
  }

  function openLobbyForGame(game, options = {}) {
    state.selectedGame = game || findGameById('rps');
    state.lastGameId = state.selectedGame ? state.selectedGame.id : 'rps';
    state.inviteCode = options.inviteCode || null;

    showBoxError(els.lobbyError, '');
    syncAccountUI();

    if (state.selectedGame) {
      els.lobbyGameIcon.textContent = state.selectedGame.icon || '🎮';
      els.lobbyBadge.textContent = state.selectedGame.badge || 'Çevrimiçi';
      els.lobbyTitle.textContent = state.selectedGame.name;
      els.lobbyDesc.textContent =
        state.selectedGame.description || state.selectedGame.shortDescription || '';

      els.lobbyRules.innerHTML = '';
      if (Array.isArray(state.selectedGame.rules) && state.selectedGame.rules.length > 0) {
        els.lobbyRules.classList.remove('hidden');
        for (const rule of state.selectedGame.rules) {
          const li = document.createElement('li');
          li.textContent = rule;
          els.lobbyRules.appendChild(li);
        }
      } else {
        els.lobbyRules.classList.add('hidden');
      }
    }

    if (state.inviteCode) {
      els.inviteBanner.classList.remove('hidden');
      els.inviteBannerTitle.textContent = options.hostNickname
        ? `${options.hostNickname} seni ${state.inviteCode} odasına davet etti!`
        : `${state.inviteCode} odasına davet edildin!`;
      els.inviteBannerSubtitle.textContent = state.userProfile
        ? `${state.userProfile.username} hesabınla tek tıkla katılabilirsin.`
        : 'Takma adını yaz ve doğrudan odaya katıl.';
      els.inviteBannerAvatar.innerHTML = options.hostAvatar
        ? window.TudyAvatars.renderAvatarHtml(options.hostAvatar, options.hostFrameColor, 'sm')
        : '🔗';
      els.lobbyNormalActions.classList.add('hidden');
      els.lobbyInviteActions.classList.remove('hidden');
      els.roomCodeInput.value = state.inviteCode;
    } else {
      els.inviteBanner.classList.add('hidden');
      els.lobbyNormalActions.classList.remove('hidden');
      els.lobbyInviteActions.classList.add('hidden');
      if (options.focusJoin) {
        els.roomCodeInput.value = '';
      }
    }

    switchView('lobby');

    if (options.focusJoin && (state.userProfile || els.nicknameInput.value.trim().length >= 2)) {
      els.roomCodeInput.focus();
    } else if (!state.userProfile) {
      els.nicknameInput.focus();
    }
  }

  // Parti Oyunu Lobi Ayarları Paneli (Kelime Bombası & Modern İsim-Şehir)
  function sendLobbyAction(type, payload) {
    socket.emit('room:lobby_action', { type, payload }, (res) => {
      if (res && !res.ok && res.error) {
        showToast(res.error, 'error');
      }
    });
  }

  function sendSettingsPatch(patch) {
    socket.emit('room:update_settings', patch, (res) => {
      if (res && !res.ok && res.error) {
        showToast(res.error, 'error');
      }
    });
  }

  function renderWaitingSettings(room, isHost) {
    const gameMeta = findGameById(room.gameId);
    const cfg = gameMeta && gameMeta.settingsConfig;
    const panel = els.waitingSettingsPanel;

    if (!room.manualStart || !cfg) {
      panel.classList.add('hidden');
      panel.innerHTML = '';
      return;
    }

    panel.classList.remove('hidden');
    const s = room.settings || cfg.defaults || {};

    if (room.gameId === 'word-bomb') {
      const catObj = cfg.categories.find((c) => c.id === s.category) || cfg.categories[0];
      const speedObj = cfg.speeds.find((sp) => sp.id === s.speed) || cfg.speeds[1];
      const isSurvival = s.winMode !== 'score';

      if (!isHost) {
        panel.innerHTML = `
          <div class="settings-head">
            <strong>Oda Ayarları</strong>
            <span class="small-text muted-text">Kurucu belirliyor</span>
          </div>
          <div class="settings-summary-chips">
            <span class="setting-chip">Kategori: <strong>${escapeHtml(catObj.label)}</strong></span>
            <span class="setting-chip">Hız: <strong>${escapeHtml(speedObj.label)}</strong></span>
            <span class="setting-chip">Mod: <strong>${isSurvival ? `Son Kalan (${s.lives} Can)` : `Hedef ${s.targetScore} Puan`}</strong></span>
          </div>
        `;
        return;
      }

      panel.innerHTML = `
        <div class="settings-head">
          <strong>Oda Ayarları</strong>
          <span class="badge badge-active">Kurucu</span>
        </div>

        <div class="setting-group">
          <label class="setting-label" for="wb-set-category">Kategori</label>
          <select id="wb-set-category" class="text-input select-input">
            ${cfg.categories
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${c.id === s.category ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="setting-group">
          <span class="setting-label">Bomba Süresi / Hızı</span>
          <div class="pill-choice-row">
            ${cfg.speeds
              .map(
                (sp) => `
                  <button type="button" class="pill-choice-btn ${sp.id === s.speed ? 'is-selected' : ''}" data-wb-speed="${escapeHtml(sp.id)}">
                    ${escapeHtml(sp.label)}
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="setting-group">
          <span class="setting-label">Oyun Modu / Bitiş Şartı</span>
          <div class="pill-choice-row">
            <button type="button" class="pill-choice-btn ${isSurvival ? 'is-selected' : ''}" data-wb-mode="survival">
              Son Kalan Kazanır
            </button>
            <button type="button" class="pill-choice-btn ${!isSurvival ? 'is-selected' : ''}" data-wb-mode="score">
              Hedef Puan
            </button>
          </div>
        </div>

        <div class="setting-group">
          <span class="setting-label">${isSurvival ? 'Can Sayısı' : 'Hedef Puan (+10/kelime)'}</span>
          <div class="pill-choice-row">
            ${
              isSurvival
                ? cfg.livesOptions
                    .map(
                      (lv) => `
                        <button type="button" class="pill-choice-btn ${lv === s.lives ? 'is-selected' : ''}" data-wb-lives="${lv}">
                          ${lv} Can ❤️
                        </button>
                      `
                    )
                    .join('')
                : cfg.targetScoreOptions
                    .map(
                      (ts) => `
                        <button type="button" class="pill-choice-btn ${ts === s.targetScore ? 'is-selected' : ''}" data-wb-target="${ts}">
                          ${ts} Puan
                        </button>
                      `
                    )
                    .join('')
            }
          </div>
        </div>
      `;

      const catSelect = panel.querySelector('#wb-set-category');
      if (catSelect) {
        catSelect.addEventListener('change', () => {
          sendSettingsPatch({ category: catSelect.value });
        });
      }
      panel.querySelectorAll('[data-wb-speed]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ speed: btn.getAttribute('data-wb-speed') });
        });
      });
      panel.querySelectorAll('[data-wb-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ winMode: btn.getAttribute('data-wb-mode') });
        });
      });
      panel.querySelectorAll('[data-wb-lives]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ lives: Number(btn.getAttribute('data-wb-lives')) });
        });
      });
      panel.querySelectorAll('[data-wb-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ targetScore: Number(btn.getAttribute('data-wb-target')) });
        });
      });
      return;
    }

    if (room.gameId === 'isim-sehir') {
      const selectedCats = Array.isArray(s.categories) ? s.categories : cfg.defaults.categories;
      const catLabels = selectedCats.map((id) => {
        const found = cfg.categories.find((c) => c.id === id);
        return found ? found.label : id;
      });

      if (!isHost) {
        panel.innerHTML = `
          <div class="settings-head">
            <strong>Oda Ayarları</strong>
            <span class="small-text muted-text">Kurucu belirliyor</span>
          </div>
          <div class="settings-summary-chips">
            <span class="setting-chip">Kategoriler (${selectedCats.length}): <strong>${escapeHtml(catLabels.join(', '))}</strong></span>
            <span class="setting-chip">Tur Süresi: <strong>${s.roundDurationSec} sn</strong></span>
            <span class="setting-chip">Kazanma Puanı: <strong>${s.targetScore} Puan</strong></span>
          </div>
        `;
        return;
      }

      panel.innerHTML = `
        <div class="settings-head">
          <strong>Oda Ayarları</strong>
          <span class="badge badge-active">Kurucu</span>
        </div>

        <div class="setting-group">
          <span class="setting-label">Kategoriler (En az 3 seçili — şu an ${selectedCats.length})</span>
          <div class="multi-chip-grid">
            ${cfg.categories
              .map((c) => {
                const on = selectedCats.includes(c.id);
                return `
                  <button type="button" class="pill-choice-btn ${on ? 'is-selected' : ''}" data-is-cat="${escapeHtml(c.id)}">
                    ${on ? '✓ ' : ''}${escapeHtml(c.label)}
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        <div class="setting-group">
          <span class="setting-label">Tur Süresi</span>
          <div class="pill-choice-row">
            ${cfg.durations
              .map(
                (dur) => `
                  <button type="button" class="pill-choice-btn ${dur === s.roundDurationSec ? 'is-selected' : ''}" data-is-dur="${dur}">
                    ${dur} sn
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="setting-group">
          <span class="setting-label">Kazanma Puanı</span>
          <div class="pill-choice-row">
            ${cfg.targetScores
              .map(
                (ts) => `
                  <button type="button" class="pill-choice-btn ${ts === s.targetScore ? 'is-selected' : ''}" data-is-target="${ts}">
                    ${ts} Puan
                  </button>
                `
              )
              .join('')}
          </div>
        </div>
      `;

      panel.querySelectorAll('[data-is-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const catId = btn.getAttribute('data-is-cat');
          let next = [...selectedCats];
          if (next.includes(catId)) {
            if (next.length <= 3) {
              showToast('En az 3 kategori seçili olmalıdır.', 'error');
              return;
            }
            next = next.filter((id) => id !== catId);
          } else {
            next.push(catId);
          }
          sendSettingsPatch({ categories: next });
        });
      });
      panel.querySelectorAll('[data-is-dur]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ roundDurationSec: Number(btn.getAttribute('data-is-dur')) });
        });
      });
      panel.querySelectorAll('[data-is-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ targetScore: Number(btn.getAttribute('data-is-target')) });
        });
      });
      return;
    }

    if (room.gameId === 'codenames') {
      const redPlayers = room.players.filter((p) => p.team === 'red');
      const bluePlayers = room.players.filter((p) => p.team === 'blue');
      const me = room.players.find((p) => p.id === socket.id) || { team: 'red', role: 'operative' };
      const timerLabel = s.turnDurationSec === 0 ? 'Sınırsız' : `${s.turnDurationSec} sn`;

      const renderTeamColumn = (teamId, title, members) => {
        const hasSpy = members.some((p) => p.role === 'spymaster');
        const isMyTeam = me.team === teamId;
        return `
          <div class="cn-lobby-team is-${teamId}">
            <div class="cn-lobby-team-head">
              <strong>${title}</strong>
              <span class="badge badge-soon">${members.length} Oyuncu</span>
            </div>
            <div class="cn-lobby-members">
              ${
                members.length > 0
                  ? members
                      .map(
                        (p) => `
                          <div class="cn-lobby-member">
                            ${window.TudyAvatars.renderAvatarHtml(p.avatar, p.frameColor, 'xs')}
                            <span>${escapeHtml(p.nickname)}${p.id === socket.id ? ' (Sen)' : ''}</span>
                            <span class="cn-role-tag ${p.role === 'spymaster' ? 'is-spy' : ''}">
                              ${p.role === 'spymaster' ? '👁️ Spymaster' : '🕵️ Ajan'}
                            </span>
                          </div>
                        `
                      )
                      .join('')
                  : '<span class="small-text muted-text">Henüz oyuncu yok</span>'
              }
            </div>
            <div class="cn-lobby-join-btns">
              <button
                type="button"
                class="pill-choice-btn ${isMyTeam && me.role === 'spymaster' ? 'is-selected' : ''}"
                data-cn-team="${teamId}"
                data-cn-role="spymaster"
                ${hasSpy && !(isMyTeam && me.role === 'spymaster') ? 'disabled' : ''}
              >
                👁️ Spymaster Ol
              </button>
              <button
                type="button"
                class="pill-choice-btn ${isMyTeam && me.role === 'operative' ? 'is-selected' : ''}"
                data-cn-team="${teamId}"
                data-cn-role="operative"
              >
                🕵️ Ajan Ol
              </button>
            </div>
          </div>
        `;
      };

      panel.innerHTML = `
        <div class="settings-head">
          <strong>Takımlar ve Roller</strong>
          ${
            isHost
              ? '<button type="button" id="cn-randomize-btn" class="btn btn-secondary btn-sm">🎲 Rastgele Dağıt</button>'
              : `<span class="small-text muted-text">Tur Süresi: ${timerLabel}</span>`
          }
        </div>

        <div class="cn-lobby-teams-grid">
          ${renderTeamColumn('red', '🔴 Kırmızı Takım', redPlayers)}
          ${renderTeamColumn('blue', '🔵 Mavi Takım', bluePlayers)}
        </div>

        ${
          isHost
            ? `
              <div class="setting-group mt-md">
                <span class="setting-label">Tur Süresi</span>
                <div class="pill-choice-row">
                  ${cfg.turnTimers
                    .map(
                      (tm) => `
                        <button type="button" class="pill-choice-btn ${tm.value === s.turnDurationSec ? 'is-selected' : ''}" data-cn-timer="${tm.value}">
                          ${escapeHtml(tm.label)}
                        </button>
                      `
                    )
                    .join('')}
                </div>
              </div>
            `
            : ''
        }
      `;

      panel.querySelectorAll('[data-cn-team]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendLobbyAction('set_team_role', {
            team: btn.getAttribute('data-cn-team'),
            role: btn.getAttribute('data-cn-role'),
          });
        });
      });

      const randBtn = panel.querySelector('#cn-randomize-btn');
      if (randBtn) {
        randBtn.addEventListener('click', () => sendLobbyAction('randomize_teams', {}));
      }

      panel.querySelectorAll('[data-cn-timer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ turnDurationSec: Number(btn.getAttribute('data-cn-timer')) });
        });
      });
      return;
    }

    if (room.gameId === 'uno') {
      if (!isHost) {
        panel.innerHTML = `
          <div class="settings-head">
            <strong>Oda Ayarları</strong>
            <span class="small-text muted-text">Kurucu belirliyor</span>
          </div>
          <div class="settings-summary-chips">
            <span class="setting-chip">Başlangıç: <strong>${s.initialHandSize || 7} Kart</strong></span>
            <span class="setting-chip">+2 / +4 Ekleme: <strong>${s.allowStacking ? 'Açık' : 'Kapalı'}</strong></span>
          </div>
        `;
        return;
      }

      panel.innerHTML = `
        <div class="settings-head">
          <strong>Oda Ayarları</strong>
          <span class="badge badge-active">Kurucu</span>
        </div>

        <div class="setting-group">
          <span class="setting-label">Başlangıç Kart Sayısı</span>
          <div class="pill-choice-row">
            ${cfg.handSizeOptions
              .map(
                (opt) => `
                  <button type="button" class="pill-choice-btn ${opt.value === s.initialHandSize ? 'is-selected' : ''}" data-uno-hand="${opt.value}">
                    ${escapeHtml(opt.label)}
                  </button>
                `
              )
              .join('')}
          </div>
        </div>

        <div class="setting-group">
          <span class="setting-label">+2 / +4 Üst Üste Ekleme (Stacking)</span>
          <div class="pill-choice-row">
            <button type="button" class="pill-choice-btn ${s.allowStacking ? 'is-selected' : ''}" data-uno-stack="true">
              Açık (Eğlenceli)
            </button>
            <button type="button" class="pill-choice-btn ${!s.allowStacking ? 'is-selected' : ''}" data-uno-stack="false">
              Kapalı (Klasik)
            </button>
          </div>
        </div>
      `;

      panel.querySelectorAll('[data-uno-hand]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ initialHandSize: Number(btn.getAttribute('data-uno-hand')) });
        });
      });

      panel.querySelectorAll('[data-uno-stack]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sendSettingsPatch({ allowStacking: btn.getAttribute('data-uno-stack') === 'true' });
        });
      });
    }
  }

  function renderWaitingRoom(room) {
    state.currentRoom = room;
    const meInRoom = room.players.find((p) => p.id === socket.id);
    const isHost = Boolean(meInRoom && meInRoom.isHost);

    els.waitingGameIcon.textContent = room.gameIcon || '🎮';
    els.waitingGameName.textContent = room.gameName || 'Oyun';
    els.waitingRoomCode.textContent = room.code;
    els.waitingPlayerCount.textContent = `${room.players.length} / ${room.maxPlayers}`;

    if (room.manualStart) {
      els.waitingTitle.textContent =
        room.players.length < room.minPlayers
          ? 'Oyuncular Bekleniyor...'
          : 'Oyun Başlamaya Hazır!';
      els.waitingSubtitle.textContent =
        '2–8 kişi katılabilir. Kurucu ayarları seçip hazır olduğunda oyunu başlatabilir.';
    } else {
      els.waitingTitle.textContent = 'Rakip Bekleniyor...';
      els.waitingSubtitle.textContent =
        'Oda kodunu veya davet linkini arkadaşınla paylaş. Katıldığında maç otomatik başlar.';
    }

    els.nativeShareBtn.classList.toggle('hidden', typeof navigator.share !== 'function');

    // Oyuncu slotları: 2 kişilikte 2 slot; 2-8 kişilikte katılanlar + 1 boş davet slotu (dolu değilse)
    const slots = [];
    const slotCount = room.manualStart
      ? Math.min(room.maxPlayers, Math.max(room.minPlayers, room.players.length + 1))
      : room.maxPlayers;

    for (let i = 0; i < slotCount; i += 1) {
      const player = room.players[i];
      if (player) {
        const avatarHtml = window.TudyAvatars.renderAvatarHtml(
          player.avatar,
          player.frameColor,
          'xs'
        );
        slots.push(`
          <div class="player-slot is-ready">
            ${avatarHtml}
            <div class="player-slot-body">
              <div class="player-slot-name">
                ${escapeHtml(player.nickname)}${player.id === socket.id ? ' (Sen)' : ''}
                ${player.isHost ? '<span class="host-crown" title="Oda Kurucusu">👑</span>' : ''}
              </div>
              <div class="player-slot-status">${player.isHost ? 'Kurucu • Hazır ✓' : 'Hazır ✓'}</div>
            </div>
          </div>
        `);
      } else {
        slots.push(`
          <div class="player-slot">
            <div class="player-slot-placeholder" aria-hidden="true">+</div>
            <div class="player-slot-body">
              <div class="player-slot-name">Oyuncu ${i + 1}</div>
              <div class="player-slot-status">Bekleniyor...</div>
            </div>
          </div>
        `);
      }
    }

    els.waitingPlayers.innerHTML = slots.join('');

    // Ayarlar & Başlatma kontrolü
    renderWaitingSettings(room, isHost);

    if (room.manualStart) {
      els.waitingStartWrap.classList.remove('hidden');
      if (isHost) {
        els.waitingStartBtn.classList.remove('hidden');
        els.waitingHostNote.classList.add('hidden');
        const canStart = Boolean(room.canStart);
        els.waitingStartBtn.disabled = !canStart;
        els.waitingStartBtn.textContent = canStart
          ? `Oyunu Başlat (${room.players.length} Oyuncu)`
          : room.startError || `Başlamak için en az ${room.minPlayers} oyuncu gerekli`;
      } else {
        els.waitingStartBtn.classList.add('hidden');
        els.waitingHostNote.classList.remove('hidden');
      }
    } else {
      els.waitingStartWrap.classList.add('hidden');
    }

    switchView('waiting');
  }

  const loadedGameScripts = new Map();

  function loadGameClientModule(gameId) {
    if (window.MiniGames && window.MiniGames[gameId]) {
      return Promise.resolve(window.MiniGames[gameId]);
    }
    if (loadedGameScripts.has(gameId)) {
      return loadedGameScripts.get(gameId);
    }

    const safeId = String(gameId || '').replace(/[^a-z0-9-]/gi, '');
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `/js/games/${safeId}.js`;
      script.async = true;
      script.onload = () => {
        if (window.MiniGames && window.MiniGames[safeId]) {
          resolve(window.MiniGames[safeId]);
        } else {
          loadedGameScripts.delete(gameId);
          reject(new Error(`Oyun modülü kayıtlı değil: ${safeId}`));
        }
      };
      script.onerror = () => {
        loadedGameScripts.delete(gameId);
        reject(new Error(`Oyun betiği yüklenemedi: ${safeId}`));
      };
      document.body.appendChild(script);
    });

    loadedGameScripts.set(gameId, promise);
    return promise;
  }

  function unmountActiveGame() {
    if (state.activeGameClient) {
      state.activeGameClient.destroy();
      state.activeGameClient = null;
    }
    els.gameMount.innerHTML = '';
  }

  function getInviteUrl(code) {
    return `${window.location.origin}/?room=${encodeURIComponent(code)}`;
  }

  async function copyToClipboard(text, successMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      showToast(successMsg, 'success');
    } catch (_err) {
      showToast('Kopyalanamadı. Kodu elle seçebilirsin.', 'error');
    }
  }

  function leaveCurrentRoomAndGo(target = 'hub') {
    els.disconnectModal.classList.add('hidden');
    unmountActiveGame();

    if (state.currentRoom) {
      socket.emit('room:leave');
      state.currentRoom = null;
    }

    state.inviteCode = null;
    clearUrlRoomParam();

    if (target === 'lobby') {
      openLobbyForGame(findGameById(state.lastGameId));
    } else {
      switchView('hub');
    }
  }

  function buildPlayerPayload() {
    if (state.userProfile && state.authToken) {
      return {
        nickname: state.userProfile.username,
        authToken: state.authToken,
        avatar: state.userProfile.avatar,
        frameColor: state.userProfile.frame_color,
      };
    }

    const nickname = els.nicknameInput.value.replace(/\s+/g, ' ').trim();
    if (nickname.length < 2) {
      showBoxError(els.lobbyError, 'Devam etmek için en az 2 karakterlik bir takma ad gir.');
      els.nicknameInput.focus();
      return null;
    }
    saveGuestNickname(nickname);
    return {
      nickname,
      authToken: null,
      avatar: 'ninja',
      frameColor: '#6366f1',
    };
  }

  function handleCreateRoom() {
    const identity = buildPlayerPayload();
    if (!identity) return;

    const gameId = state.selectedGame ? state.selectedGame.id : 'rps';
    showBoxError(els.lobbyError, '');
    els.createRoomBtn.disabled = true;

    socket.emit('room:create', { gameId, ...identity }, (res) => {
      els.createRoomBtn.disabled = false;
      if (!res || !res.ok) {
        showBoxError(els.lobbyError, (res && res.error) || 'Oda oluşturulamadı.');
        return;
      }
      clearUrlRoomParam();
      renderWaitingRoom(res.room);
      showToast(`Oda oluşturuldu: ${res.room.code}`, 'success');
    });
  }

  function handleJoinRoom(explicitCode) {
    const identity = buildPlayerPayload();
    if (!identity) return;

    const code = (explicitCode || els.roomCodeInput.value || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();

    if (code.length < 4) {
      showBoxError(els.lobbyError, 'Lütfen 4-5 haneli geçerli bir oda kodu gir.');
      els.roomCodeInput.focus();
      return;
    }

    showBoxError(els.lobbyError, '');
    els.joinRoomBtn.disabled = true;
    els.inviteJoinBtn.disabled = true;

    socket.emit('room:join', { code, ...identity }, (res) => {
      els.joinRoomBtn.disabled = false;
      els.inviteJoinBtn.disabled = false;

      if (!res || !res.ok) {
        showBoxError(els.lobbyError, (res && res.error) || 'Odaya katılınamadı.');
        if (state.inviteCode) {
          state.inviteCode = null;
          els.inviteBanner.classList.add('hidden');
          els.lobbyNormalActions.classList.remove('hidden');
          els.lobbyInviteActions.classList.add('hidden');
          clearUrlRoomParam();
        }
        return;
      }

      state.currentRoom = res.room;
      state.lastGameId = res.room.gameId;
      clearUrlRoomParam();

      if (res.room.status === 'waiting') {
        renderWaitingRoom(res.room);
      }
    });
  }

  async function checkInviteParam() {
    const params = new URLSearchParams(window.location.search);
    const rawCode = params.get('room');
    if (!rawCode) return;

    const code = rawCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
    if (code.length < 4) {
      clearUrlRoomParam();
      return;
    }

    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`);
      const data = await res.json();

      if (!res.ok || !data.ok) {
        openLobbyForGame(findGameById('rps'));
        showBoxError(els.lobbyError, `"${code}" kodlu davet odası artık aktif değil veya kapatılmış.`);
        clearUrlRoomParam();
        return;
      }

      const roomInfo = data.room;
      const targetGame = findGameById(roomInfo.gameId);

      if (roomInfo.inProgress) {
        openLobbyForGame(targetGame);
        showBoxError(els.lobbyError, `"${code}" kodlu odadaki oyun zaten başladı.`);
        clearUrlRoomParam();
        return;
      }

      if (roomInfo.isFull) {
        openLobbyForGame(targetGame);
        showBoxError(
          els.lobbyError,
          `"${code}" kodlu oda şu anda dolu. Yeni bir oda oluşturabilirsin.`
        );
        clearUrlRoomParam();
        return;
      }

      openLobbyForGame(targetGame, {
        inviteCode: roomInfo.code,
        hostNickname: roomInfo.hostNickname,
        hostAvatar: roomInfo.hostAvatar,
        hostFrameColor: roomInfo.hostFrameColor,
      });
    } catch (_err) {
      openLobbyForGame(findGameById('rps'), { inviteCode: code });
    }
  }

  // Socket.io Olay Dinleyicileri
  socket.on('connect', () => {
    els.connectionPill.classList.remove('is-connecting', 'is-offline');
    els.connectionPill.classList.add('is-online');
    els.connectionLabel.textContent = 'Bağlı';
  });

  socket.on('disconnect', () => {
    els.connectionPill.classList.remove('is-online');
    els.connectionPill.classList.add('is-offline');
    els.connectionLabel.textContent = 'Bağlantı koptu';
  });

  socket.io.on('reconnect_attempt', () => {
    els.connectionPill.classList.remove('is-online', 'is-offline');
    els.connectionPill.classList.add('is-connecting');
    els.connectionLabel.textContent = 'Yeniden bağlanıyor...';
  });

  socket.on('room:update', (room) => {
    state.currentRoom = room;
    if (room.status === 'waiting') {
      renderWaitingRoom(room);
    }
  });

  socket.on('room:notice', (payload) => {
    if (payload && payload.message) {
      showToast(payload.message, 'info');
    }
  });

  socket.on('game:started', async ({ gameId, room, state: initialGameState }) => {
    state.currentRoom = room;
    state.lastGameId = gameId;
    els.disconnectModal.classList.add('hidden');

    unmountActiveGame();

    state.activeGameClient = null;
    state.pendingGameState = null;

    let gameRegistryEntry = null;
    try {
      gameRegistryEntry = await loadGameClientModule(gameId);
    } catch (_err) {
      showToast('Bu oyun modülü yüklenemedi.', 'error');
      leaveCurrentRoomAndGo('hub');
      return;
    }

    // Yükleme sırasında oyuncu odadan ayrıldıysa başlatma
    if (!state.currentRoom || state.currentRoom.code !== room.code) {
      return;
    }

    switchView('game');

    state.activeGameClient = gameRegistryEntry.mount({
      container: els.gameMount,
      room,
      sendAction(type, payload, onAck) {
        socket.emit('game:action', { type, payload }, (res) => {
          if (typeof onAck === 'function') {
            onAck(res);
            return;
          }
          if (res && !res.ok && res.error) {
            showToast(res.error, 'error');
          }
        });
      },
      requestRematch() {
        socket.emit('game:rematch', {}, (res) => {
          if (res && !res.ok && res.error) {
            showToast(res.error, 'error');
          }
        });
      },
      returnToHub() {
        leaveCurrentRoomAndGo('hub');
      },
    });

    state.activeGameClient.updateState(state.pendingGameState || initialGameState);
    state.pendingGameState = null;
    showToast('Oyun başladı! İyi eğlenceler!', 'success');
  });

  socket.on('game:state', (nextState) => {
    if (state.activeGameClient) {
      state.activeGameClient.updateState(nextState);
    } else if (state.currentRoom) {
      state.pendingGameState = nextState;
    }
  });

  socket.on('game:event', (event) => {
    if (state.activeGameClient && typeof state.activeGameClient.onEvent === 'function') {
      state.activeGameClient.onEvent(event);
    }
    if (event && event.type === 'rematch_started') {
      showToast('Yeni maç başladı! İyi şanslar!', 'success');
    }
  });

  socket.on('profile:stats_updated', ({ profile }) => {
    if (profile && state.userProfile && state.authToken) {
      persistSession(state.authToken, profile);
    }
  });

  socket.on('room:opponent_left', (info) => {
    unmountActiveGame();
    state.currentRoom = null;

    els.disconnectTitle.textContent =
      info && info.reason === 'disconnected'
        ? 'Oyuncu Bağlantıyı Kopardı'
        : 'Oyuncu Odadan Ayrıldı';
    els.disconnectMessage.textContent =
      (info && info.message) || 'Diğer oyuncu odadan ayrıldı.';

    els.disconnectModal.classList.remove('hidden');
  });

  // UI Olay Bağlantıları
  els.brandHomeBtn.addEventListener('click', () => leaveCurrentRoomAndGo('hub'));
  els.headerLeaveBtn.addEventListener('click', () => leaveCurrentRoomAndGo('hub'));

  els.headerAuthBtn.addEventListener('click', () => openAuthModal('login'));
  els.headerProfileBtn.addEventListener('click', () => openProfileModal());
  els.lobbyOpenAuthLink.addEventListener('click', () => openAuthModal('login'));
  els.lobbyEditProfileBtn.addEventListener('click', () => openProfileModal());

  els.authCloseBtn.addEventListener('click', closeAuthModal);
  els.authGuestBtn.addEventListener('click', closeAuthModal);
  els.tabLogin.addEventListener('click', () => setAuthMode('login'));
  els.tabRegister.addEventListener('click', () => setAuthMode('register'));
  els.authForm.addEventListener('submit', handleAuthSubmit);

  els.profileCloseBtn.addEventListener('click', closeProfileModal);
  els.profileSaveBtn.addEventListener('click', handleProfileSave);
  els.profileLogoutBtn.addEventListener('click', handleLogout);

  els.authModal.addEventListener('click', (e) => {
    if (e.target === els.authModal) closeAuthModal();
  });
  els.profileModal.addEventListener('click', (e) => {
    if (e.target === els.profileModal) closeProfileModal();
  });

  els.hubQuickJoinBtn.addEventListener('click', () => {
    openLobbyForGame(findGameById('rps'), { focusJoin: true });
  });

  els.lobbyBackBtn.addEventListener('click', () => {
    state.inviteCode = null;
    clearUrlRoomParam();
    switchView('hub');
  });

  els.createRoomBtn.addEventListener('click', handleCreateRoom);
  els.joinRoomBtn.addEventListener('click', () => handleJoinRoom());
  els.inviteJoinBtn.addEventListener('click', () => handleJoinRoom(state.inviteCode));
  els.inviteCancelBtn.addEventListener('click', () => {
    state.inviteCode = null;
    clearUrlRoomParam();
    openLobbyForGame(state.selectedGame || findGameById('rps'));
  });

  els.waitingStartBtn.addEventListener('click', () => {
    els.waitingStartBtn.disabled = true;
    socket.emit('room:start_game', {}, (res) => {
      if (!res || !res.ok) {
        els.waitingStartBtn.disabled = false;
        showToast((res && res.error) || 'Oyun başlatılamadı.', 'error');
      }
    });
  });

  els.roomCodeInput.addEventListener('input', () => {
    els.roomCodeInput.value = els.roomCodeInput.value
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();
  });

  els.roomCodeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleJoinRoom();
  });

  els.nicknameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if (state.inviteCode) {
        handleJoinRoom(state.inviteCode);
      } else if (els.roomCodeInput.value.trim().length >= 4) {
        handleJoinRoom();
      } else {
        handleCreateRoom();
      }
    }
  });

  els.copyInviteBtn.addEventListener('click', () => {
    if (!state.currentRoom) return;
    copyToClipboard(getInviteUrl(state.currentRoom.code), 'Davet linki kopyalandı!');
  });

  els.copyCodeBtn.addEventListener('click', () => {
    if (!state.currentRoom) return;
    copyToClipboard(state.currentRoom.code, `Oda kodu kopyalandı: ${state.currentRoom.code}`);
  });

  els.nativeShareBtn.addEventListener('click', async () => {
    if (!state.currentRoom || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: `Tudy Gaming Hub — ${state.currentRoom.gameName}`,
        text: `${state.currentRoom.gameName} oynayalım! Oda kodu: ${state.currentRoom.code}`,
        url: getInviteUrl(state.currentRoom.code),
      });
    } catch (_err) {
      // Kullanıcı paylaşımı iptal ettiyse yoksay
    }
  });

  els.waitingLeaveBtn.addEventListener('click', () => leaveCurrentRoomAndGo('lobby'));
  els.disconnectHubBtn.addEventListener('click', () => leaveCurrentRoomAndGo('hub'));
  els.disconnectNewRoomBtn.addEventListener('click', () => leaveCurrentRoomAndGo('lobby'));

  async function init() {
    loadStoredSession();
    syncAccountUI();

    try {
      const [gamesRes, catalogRes] = await Promise.all([
        fetch('/api/games'),
        fetch('/api/catalog'),
      ]);
      const gamesData = await gamesRes.json();
      state.games = Array.isArray(gamesData.games) ? gamesData.games : [];

      if (catalogRes.ok) {
        const catalogData = await catalogRes.json();
        window.TudyAvatars.setCatalog(catalogData.avatars, catalogData.frameColors);
        syncAccountUI();
      }
    } catch (_err) {
      state.games = [];
    }

    renderHub();
    await refreshSessionFromServer();
    await checkInviteParam();
  }

  init();
})();
