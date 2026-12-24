(function () {
  'use strict';

  const STORAGE_NICKNAME_KEY = 'mini_oyunlar_nickname';

  const state = {
    games: [],
    selectedGame: null,
    currentRoom: null,
    inviteCode: null,
    activeGameClient: null,
    lastGameId: 'rps',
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
    nicknameInput: document.getElementById('nickname-input'),
    roomCodeInput: document.getElementById('room-code-input'),
    createRoomBtn: document.getElementById('create-room-btn'),
    joinRoomBtn: document.getElementById('join-room-btn'),
    lobbyNormalActions: document.getElementById('lobby-normal-actions'),
    lobbyInviteActions: document.getElementById('lobby-invite-actions'),
    inviteBanner: document.getElementById('invite-banner'),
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

  // Yardımcı fonksiyonlar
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

  function showLobbyError(msg) {
    if (!msg) {
      els.lobbyError.classList.add('hidden');
      els.lobbyError.textContent = '';
      return;
    }
    els.lobbyError.textContent = msg;
    els.lobbyError.classList.remove('hidden');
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

  function loadSavedNickname() {
    try {
      const saved = localStorage.getItem(STORAGE_NICKNAME_KEY);
      if (saved) els.nicknameInput.value = saved;
    } catch (_err) {
      // localStorage erişilemezse sessizce geç
    }
  }

  function saveNickname(name) {
    try {
      localStorage.setItem(STORAGE_NICKNAME_KEY, name);
    } catch (_err) {
      // sessizce geç
    }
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

  // Oyun Merkezi (Hub) Render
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

    showLobbyError('');

    if (state.selectedGame) {
      els.lobbyGameIcon.textContent = state.selectedGame.icon || '🎮';
      els.lobbyBadge.textContent = state.selectedGame.badge || 'Çevrimiçi';
      els.lobbyTitle.textContent = state.selectedGame.name;
      els.lobbyDesc.textContent = state.selectedGame.description || state.selectedGame.shortDescription || '';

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
      els.inviteBannerSubtitle.textContent = 'Takma adını yaz ve doğrudan maça katıl.';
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

    if (options.focusJoin && els.nicknameInput.value.trim().length >= 2) {
      els.roomCodeInput.focus();
    } else {
      els.nicknameInput.focus();
    }
  }

  function renderWaitingRoom(room) {
    state.currentRoom = room;
    els.waitingGameIcon.textContent = room.gameIcon || '🎮';
    els.waitingGameName.textContent = room.gameName || 'Oyun';
    els.waitingRoomCode.textContent = room.code;

    // Web Share API desteği varsa mobil paylaş butonunu göster
    els.nativeShareBtn.classList.toggle('hidden', typeof navigator.share !== 'function');

    const slots = [];
    for (let i = 0; i < room.maxPlayers; i += 1) {
      const player = room.players[i];
      if (player) {
        slots.push(`
          <div class="player-slot is-ready">
            <div class="player-slot-name">${escapeHtml(player.nickname)} ${player.id === socket.id ? '(Sen)' : ''}</div>
            <div class="player-slot-status">Hazır ✓</div>
          </div>
        `);
      } else {
        slots.push(`
          <div class="player-slot">
            <div class="player-slot-name">Oyuncu ${i + 1}</div>
            <div class="player-slot-status">Bekleniyor...</div>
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

  function validateNickname() {
    const nickname = els.nicknameInput.value.replace(/\s+/g, ' ').trim();
    if (nickname.length < 2) {
      showLobbyError('Devam etmek için en az 2 karakterlik bir takma ad gir.');
      els.nicknameInput.focus();
      return null;
    }
    saveNickname(nickname);
    return nickname;
  }

  function handleCreateRoom() {
    const nickname = validateNickname();
    if (!nickname) return;

    const gameId = state.selectedGame ? state.selectedGame.id : 'rps';
    showLobbyError('');
    els.createRoomBtn.disabled = true;

    socket.emit('room:create', { gameId, nickname }, (res) => {
      els.createRoomBtn.disabled = false;
      if (!res || !res.ok) {
        showLobbyError((res && res.error) || 'Oda oluşturulamadı.');
        return;
      }
      clearUrlRoomParam();
      renderWaitingRoom(res.room);
      showToast(`Oda oluşturuldu: ${res.room.code}`, 'success');
    });
  }

  function handleJoinRoom(explicitCode) {
    const nickname = validateNickname();
    if (!nickname) return;

    const code = (explicitCode || els.roomCodeInput.value || '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();

    if (code.length < 4) {
      showLobbyError('Lütfen 4-5 haneli geçerli bir oda kodu gir.');
      els.roomCodeInput.focus();
      return;
    }

    showLobbyError('');
    els.joinRoomBtn.disabled = true;
    els.inviteJoinBtn.disabled = true;

    socket.emit('room:join', { code, nickname }, (res) => {
      els.joinRoomBtn.disabled = false;
      els.inviteJoinBtn.disabled = false;

      if (!res || !res.ok) {
        showLobbyError((res && res.error) || 'Odaya katılınamadı.');
        // Davet linkindeki oda artık yoksa normal lobi seçeneklerini de aç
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

  // Davet linki kontrolü (?room=KOD)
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
        showLobbyError(`"${code}" kodlu davet odası artık aktif değil veya kapatılmış.`);
        clearUrlRoomParam();
        return;
      }

      const roomInfo = data.room;
      const targetGame = findGameById(roomInfo.gameId);

      if (roomInfo.isFull) {
        openLobbyForGame(targetGame);
        showLobbyError(`"${code}" kodlu oda şu anda dolu. Yeni bir oda oluşturabilirsin.`);
        clearUrlRoomParam();
        return;
      }

      openLobbyForGame(targetGame, {
        inviteCode: roomInfo.code,
        hostNickname: roomInfo.hostNickname,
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

  socket.on('room:opponent_left', (info) => {
    unmountActiveGame();
    state.currentRoom = null;

    els.disconnectTitle.textContent =
      info && info.reason === 'disconnected' ? 'Rakip Bağlantıyı Kopardı' : 'Rakip Odadan Ayrıldı';
    els.disconnectMessage.textContent =
      (info && info.message) || 'Diğer oyuncu odadan ayrıldı.';

    els.disconnectModal.classList.remove('hidden');
  });

  // UI Olay Bağlantıları
  els.brandHomeBtn.addEventListener('click', () => {
    leaveCurrentRoomAndGo('hub');
  });

  els.headerLeaveBtn.addEventListener('click', () => {
    leaveCurrentRoomAndGo('hub');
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
    if (e.key === 'Enter') {
      handleJoinRoom();
    }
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
        title: `Mini Oyunlar — ${state.currentRoom.gameName}`,
        text: `${state.currentRoom.gameName} oynayalım! Oda kodu: ${state.currentRoom.code}`,
        url: getInviteUrl(state.currentRoom.code),
      });
    } catch (_err) {
      // Kullanıcı paylaşımı iptal ettiyse yoksay
    }
  });

  els.waitingLeaveBtn.addEventListener('click', () => {
    leaveCurrentRoomAndGo('lobby');
  });

  els.disconnectHubBtn.addEventListener('click', () => {
    leaveCurrentRoomAndGo('hub');
  });

  els.disconnectNewRoomBtn.addEventListener('click', () => {
    leaveCurrentRoomAndGo('lobby');
  });

  // Başlangıç Akışı
  async function init() {
    loadSavedNickname();

    try {
      const res = await fetch('/api/games');
      const data = await res.json();
      state.games = Array.isArray(data.games) ? data.games : [];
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
      ];
    }

    renderHub();
    await checkInviteParam();
  }

  init();
})();
