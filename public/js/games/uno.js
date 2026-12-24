(function () {
  'use strict';

  const COLOR_META = {
    red: { label: 'Kırmızı', cls: 'uno-c-red' },
    blue: { label: 'Mavi', cls: 'uno-c-blue' },
    green: { label: 'Yeşil', cls: 'uno-c-green' },
    yellow: { label: 'Sarı', cls: 'uno-c-yellow' },
    wild: { label: 'Joker', cls: 'uno-c-wild' },
  };

  function cardDisplaySymbol(val) {
    if (val === 'skip') return '🚫';
    if (val === 'reverse') return '🔄';
    if (val === 'draw2') return '+2';
    if (val === 'wild') return '🌈';
    if (val === 'wild4') return '+4';
    return val;
  }

  function cardDisplayName(val) {
    if (val === 'skip') return 'Atla';
    if (val === 'reverse') return 'Yön';
    if (val === 'draw2') return '+2 Kart';
    if (val === 'wild') return 'Renk Seç';
    if (val === 'wild4') return 'Renk +4';
    return val;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function renderAvatar(player, size = 'xs') {
    if (window.TudyAvatars) {
      return window.TudyAvatars.renderAvatarHtml(
        player && player.avatar,
        player && player.frameColor,
        size
      );
    }
    return '';
  }

  function createUnoClient({ container, room, sendAction, requestRematch, returnToHub }) {
    let pendingWildCardId = null;

    function render(state) {
      const top = state.topCard || { color: 'red', value: '0' };
      const activeColorMeta = COLOR_META[state.activeColor] || COLOR_META.red;
      const activePlayer = (state.players || []).find((p) => p.id === state.currentPlayerId);
      const myHand = state.myHand || [];
      const canShoutUno =
        state.phase === 'playing' && myHand.length >= 1 && myHand.length <= 2 && !state.mySaidUno;

      const catchablePlayer = (state.players || []).find((p) => p.canBeCaught);

      // Oyuncu şeridi
      const playersHtml = (state.players || [])
        .map((p) => {
          const isMe = p.id === state.meId;
          return `
            <div class="uno-player-chip ${p.isCurrentTurn ? 'is-turn' : ''}">
              ${renderAvatar(p, 'xs')}
              <div class="uno-player-meta">
                <span class="uno-player-name">${escapeHtml(p.nickname)}${isMe ? ' (Sen)' : ''}</span>
                <span class="uno-player-cards">
                  🃏 ${p.cardCount} Kart
                  ${p.cardCount === 1 && p.saidUno ? '<strong class="uno-badge-tag">UNO!</strong>' : ''}
                </span>
              </div>
            </div>
          `;
        })
        .join('');

      let centerHtml = '';
      if (state.phase === 'finished') {
        const standings = state.standings || [];
        const winner = standings[0];
        const isWin = state.matchResult && state.matchResult.outcome === 'win';
        const rematch = state.rematch || { myRequested: false, readyCount: 0, totalPlayers: 2 };

        centerHtml = `
          <div class="match-end-panel glass-panel ${isWin ? 'is-win' : 'is-lose'}">
            <h3 class="match-end-title">
              ${isWin ? '🏆 Tebrikler, UNO Şampiyonu Oldun!' : `🏆 ${escapeHtml(winner ? winner.nickname : 'Oyuncu')} Kazandı!`}
            </h3>
            <p class="match-end-score">
              ${escapeHtml(state.lastEvent ? state.lastEvent.message : '')}
            </p>

            <div class="party-standings">
              ${standings
                .map((p, idx) => {
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  return `
                    <div class="standing-row ${p.isWinner ? 'is-winner' : ''}">
                      <span class="standing-rank">${medal}</span>
                      ${renderAvatar(p, 'xs')}
                      <span class="standing-name">${escapeHtml(p.nickname)}</span>
                      <span class="standing-stat">${p.cardCount === 0 ? 'Bitti! 🏆' : `${p.cardCount} Kart Kaldı`}</span>
                    </div>
                  `;
                })
                .join('')}
            </div>

            ${
              rematch.readyCount > 0
                ? `<div class="rematch-notice">🔥 Tekrar Oyna Hazır: ${rematch.readyCount} / ${rematch.totalPlayers}</div>`
                : ''
            }

            <div class="match-end-actions">
              <button
                type="button"
                id="uno-rematch-btn"
                class="btn btn-primary btn-block"
                ${rematch.myRequested ? 'disabled' : ''}
              >
                ${rematch.myRequested ? `Diğerleri Bekleniyor (${rematch.readyCount}/${rematch.totalPlayers})` : 'Tekrar Oyna (Rematch)'}
              </button>
              <button type="button" id="uno-hub-btn" class="btn btn-secondary btn-block">
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        `;
      } else {
        const topColorCls = (COLOR_META[top.color] || COLOR_META.wild).cls;
        const drawLabel =
          state.pendingDraw > 0 ? `+${state.pendingDraw} Çek!` : 'Kart Çek';

        centerHtml = `
          <div class="uno-table glass-panel">
            <div class="uno-table-top">
              <span class="uno-color-pill ${activeColorMeta.cls}">
                Aktif Renk: <strong>${activeColorMeta.label}</strong>
              </span>
              <span class="uno-dir-pill">
                ${state.direction === 1 ? '↻ Saat Yönü' : '↺ Ters Yön'}
              </span>
            </div>

            <div class="uno-piles-row">
              <button
                type="button"
                id="uno-draw-btn"
                class="uno-deck-pile ${state.isMyTurn ? 'is-active' : ''} ${state.pendingDraw > 0 && state.isMyTurn ? 'is-penalty' : ''}"
                ${state.isMyTurn && !state.hasDrawnThisTurn ? '' : 'disabled'}
              >
                <span class="uno-deck-logo">UNO</span>
                <span class="uno-deck-sub">${drawLabel} (${state.drawPileCount})</span>
              </button>

              <div class="uno-discard-card uno-card-face ${topColorCls}" aria-label="Son oynanan kart">
                <span class="uno-card-corner top">${cardDisplaySymbol(top.value)}</span>
                <span class="uno-card-center">${cardDisplaySymbol(top.value)}</span>
                <span class="uno-card-label">${cardDisplayName(top.value)}</span>
              </div>
            </div>

            <div class="uno-turn-banner ${state.isMyTurn ? 'is-my-turn' : ''}">
              <strong>
                ${
                  state.isMyTurn
                    ? state.pendingDraw > 0
                      ? `⚡ Sıra SENDE! +${state.pendingDraw} ceza var — kart ekle veya çek!`
                      : '🔥 Sıra SENDE! Uygun bir kart oyna veya desteden çek.'
                    : `⏳ Sıra ${escapeHtml(activePlayer ? activePlayer.nickname : 'Rakip')} oyuncusunda...`
                }
              </strong>
              ${
                state.lastEvent && state.lastEvent.message
                  ? `<span>${escapeHtml(state.lastEvent.message)}</span>`
                  : ''
              }
            </div>

            <div class="uno-quick-actions">
              ${
                state.hasDrawnThisTurn && state.isMyTurn
                  ? '<button type="button" id="uno-pass-btn" class="btn btn-secondary">Pas Geç →</button>'
                  : ''
              }
              ${
                canShoutUno
                  ? '<button type="button" id="uno-shout-btn" class="btn uno-shout-btn">🔥 UNO!</button>'
                  : ''
              }
              ${
                catchablePlayer
                  ? `<button type="button" id="uno-catch-btn" class="btn btn-danger-ghost" data-target-id="${escapeHtml(catchablePlayer.id)}">🚨 ${escapeHtml(catchablePlayer.nickname)} Yakala (+2)</button>`
                  : ''
              }
            </div>
          </div>

          <div class="uno-hand-panel glass-panel">
            <div class="uno-hand-head">
              <strong>Elin (${myHand.length} Kart)</strong>
              <span class="small-text muted-text">${state.isMyTurn ? 'Parlayan kartlar oynanabilir' : 'Sıranı bekle'}</span>
            </div>
            <div class="uno-hand-tray">
              ${myHand
                .map((card) => {
                  const cm = COLOR_META[card.color] || COLOR_META.wild;
                  const playable = Boolean(card.playable);
                  return `
                    <button
                      type="button"
                      class="uno-hand-card uno-card-face ${cm.cls} ${playable ? 'is-playable' : 'is-dimmed'}"
                      data-card-id="${escapeHtml(card.id)}"
                      data-card-color="${escapeHtml(card.color)}"
                      ${playable ? '' : 'disabled'}
                    >
                      <span class="uno-card-corner top">${cardDisplaySymbol(card.value)}</span>
                      <span class="uno-card-center">${cardDisplaySymbol(card.value)}</span>
                      <span class="uno-card-label">${cardDisplayName(card.value)}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      }

      const wildPickerModal = pendingWildCardId
        ? `
          <div id="uno-wild-overlay" class="modal-backdrop" role="dialog" aria-modal="true">
            <div class="modal-card glass-panel">
              <h3>🌈 Yeni Rengi Seç</h3>
              <p class="small-text muted-text">Joker kartınla oyunun devam edeceği rengi belirle.</p>
              <div class="uno-color-picker-grid">
                <button type="button" class="uno-pick-color uno-c-red" data-pick-color="red">Kırmızı</button>
                <button type="button" class="uno-pick-color uno-c-blue" data-pick-color="blue">Mavi</button>
                <button type="button" class="uno-pick-color uno-c-green" data-pick-color="green">Yeşil</button>
                <button type="button" class="uno-pick-color uno-c-yellow" data-pick-color="yellow">Sarı</button>
              </div>
              <button type="button" id="uno-wild-cancel" class="btn btn-ghost btn-block mt-sm">Vazgeç</button>
            </div>
          </div>
        `
        : '';

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>🃏 UNO • ${state.settings.allowStacking ? '+2/+4 Ekleme Açık' : 'Klasik Kural'}</span>
          </div>
        </div>

        <div class="uno-players-strip">${playersHtml}</div>
        ${centerHtml}
        ${wildPickerModal}
      `;

      // Kart oynama
      container.querySelectorAll('.uno-hand-card.is-playable').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cardId = btn.getAttribute('data-card-id');
          const cardColor = btn.getAttribute('data-card-color');
          if (cardColor === 'wild') {
            pendingWildCardId = cardId;
            render(state);
          } else {
            sendAction('play_card', { cardId });
          }
        });
      });

      // Joker renk seçimi
      container.querySelectorAll('[data-pick-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosenColor = btn.getAttribute('data-pick-color');
          const cardId = pendingWildCardId;
          pendingWildCardId = null;
          sendAction('play_card', { cardId, chosenColor });
        });
      });

      const cancelWild = container.querySelector('#uno-wild-cancel');
      if (cancelWild) {
        cancelWild.addEventListener('click', () => {
          pendingWildCardId = null;
          render(state);
        });
      }

      const drawBtn = container.querySelector('#uno-draw-btn');
      if (drawBtn) {
        drawBtn.addEventListener('click', () => sendAction('draw_card', {}));
      }

      const passBtn = container.querySelector('#uno-pass-btn');
      if (passBtn) {
        passBtn.addEventListener('click', () => sendAction('pass_turn', {}));
      }

      const shoutBtn = container.querySelector('#uno-shout-btn');
      if (shoutBtn) {
        shoutBtn.addEventListener('click', () => sendAction('call_uno', {}));
      }

      const catchBtn = container.querySelector('#uno-catch-btn');
      if (catchBtn) {
        catchBtn.addEventListener('click', () => {
          const targetPlayerId = catchBtn.getAttribute('data-target-id');
          sendAction('catch_uno', { targetPlayerId });
        });
      }

      const rematchBtn = container.querySelector('#uno-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => requestRematch());
      }

      const hubBtn = container.querySelector('#uno-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => returnToHub());
      }
    }

    return {
      updateState(state) {
        pendingWildCardId = null;
        render(state);
      },
      onEvent() {},
      destroy() {
        pendingWildCardId = null;
        container.innerHTML = '';
      },
    };
  }

  window.MiniGames = window.MiniGames || {};
  window.MiniGames.uno = {
    mount: createUnoClient,
  };
})();
