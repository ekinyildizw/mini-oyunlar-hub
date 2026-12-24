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
    authMode: 'login', // 'login' | 'register'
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
    waitingRoomCode: document.getElementById('waiting-room-code'),
    waitingPlayers: document.getElementById('waiting-players'),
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

  // Socket.io bağlantısı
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

  // Oturum & Yerel Depolama Yardımcıları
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
      // localStorage kapalıysa sessizce geç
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

      // Lobi hesaba göre otomatik dolar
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

    // Profil modalı açıksa istatistikleri canlı güncelle
    if (profile && !els.profileModal.classList.contains('hidden')) {
      renderProfileStats(profile);
    }
  }

  async function refreshSessionFromServer() {
    if (!state.authToken) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: {
          Authorization: `Bearer ${state.authToken}`,
        },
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
      // ağ hatasında mevcut önbelleği koru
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
        return `
          <button
            type="button"
            class="avatar-option ${selected ? 'is-selected' : ''}"
            data-avatar-id="${escapeHtml(av.id)}"
            role="radio"
            aria-checked="${selected ? 'true' : 'false'}"
          >
            <span class="avatar-option-emoji" style="--avatar-bg: ${av.bg};" aria-hidden="true">${av.emoji}</span>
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

  // Oyun Merkezi & Oda Fonksiyonları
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

  function renderHub() {
    els.gameGrid.innerHTML = '';

    for (const game of state.games) {
      const isActive = game.status === 'active';
      const card = document.createElement('article');
      card.className = `game-card ${isActive ? 'is-active' : 'is-coming-soon'}`;

      card.innerHTML = `
        <div class="game-card-top">
          <div class="game-card-icon" aria-hidden="true">${escapeHtml(game.icon || '🎮')}</div>
          <span class="badge ${isActive ? 'badge-active' : 'badge-soon'}">${escapeHtml(game.badge || (isActive ? 'Aktif' : 'Yakında...'))}</span>
        </div>
        <h3>${escapeHtml(game.name)}</h3>
        <p>${escapeHtml(game.shortDescription || '')}</p>
        <button type="button" class="btn ${isActive ? 'btn-primary' : 'btn-ghost'} btn-block" ${isActive ? '' : 'disabled'}>
          ${isActive ? 'Oyna' : 'Yakında...'}
        </button>
      `;

      if (isActive) {
        card.addEventListener('click', () => {
          openLobbyForGame(game);
        });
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
        : 'Takma adını yaz ve doğrudan maça katıl.';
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

  function renderWaitingRoom(room) {
    state.currentRoom = room;
    els.waitingGameIcon.textContent = room.gameIcon || '🎮';
    els.waitingGameName.textContent = room.gameName || 'Oyun';
    els.waitingRoomCode.textContent = room.code;

    els.nativeShareBtn.classList.toggle('hidden', typeof navigator.share !== 'function');

    const slots = [];
    for (let i = 0; i < room.maxPlayers; i += 1) {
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
              <div class="player-slot-name">${escapeHtml(player.nickname)} ${player.id === socket.id ? '(Sen)' : ''}</div>
              <div class="player-slot-status">Hazır ✓</div>
            </div>
          </div>
        `);
      } else {
        slots.push(`
          <div class="player-slot">
            <div class="player-slot-placeholder" aria-hidden="true">?</div>
            <div class="player-slot-body">
              <div class="player-slot-name">Oyuncu ${i + 1}</div>
              <div class="player-slot-status">Bekleniyor...</div>
            </div>
          </div>
        `);
      }
    }

    els.waitingPlayers.innerHTML = slots.join('');
    switchView('waiting');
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

  socket.on('game:started', ({ gameId, room, state: initialGameState }) => {
    state.currentRoom = room;
    state.lastGameId = gameId;
    els.disconnectModal.classList.add('hidden');

    unmountActiveGame();

    const gameRegistryEntry = window.MiniGames && window.MiniGames[gameId];
    if (!gameRegistryEntry || typeof gameRegistryEntry.mount !== 'function') {
      showToast('Bu oyun modülü yüklenemedi.', 'error');
      leaveCurrentRoomAndGo('hub');
      return;
    }

    switchView('game');

    state.activeGameClient = gameRegistryEntry.mount({
      container: els.gameMount,
      room,
      sendAction(type, payload) {
        socket.emit('game:action', { type, payload }, (res) => {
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

    state.activeGameClient.updateState(initialGameState);
    showToast('Rakip katıldı, maç başladı!', 'success');
  });

  socket.on('game:state', (nextState) => {
    if (state.activeGameClient) {
      state.activeGameClient.updateState(nextState);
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
        ? 'Rakip Bağlantıyı Kopardı'
        : 'Rakip Odadan Ayrıldı';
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

  // Modal arka plana tıklayınca kapat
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

  // Başlangıç Akışı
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
      state.games = [
        {
          id: 'rps',
          name: 'Taş-Kağıt-Makas',
          shortDescription: 'Hızlı refleks ve akıl oyunu! İlk 3 puana ulaşan maçı kazanır.',
          icon: '✊',
          status: 'active',
          badge: '2 Oyuncu • İlk 3 Kazanır',
        },
        {
          id: 'xox',
          name: 'XOX (Tic-Tac-Toe)',
          shortDescription: 'Klasik 3x3 strateji düellosu! Üç sembolü hizalayan ilk oyuncu kazanır.',
          icon: '❌',
          status: 'active',
          badge: '2 Oyuncu • 3x3 Strateji',
        },
      ];
    }

    renderHub();
    await refreshSessionFromServer();
    await checkInviteParam();
  }

  init();
})();
