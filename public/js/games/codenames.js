(function () {
  'use strict';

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

  function teamLabel(team) {
    return team === 'red' ? 'Kırmızı Takım' : 'Mavi Takım';
  }

  function createCodenamesClient({ container, room, sendAction, requestRematch, returnToHub }) {
    let currentState = null;
    let timerInterval = null;
    let deadlineLocalMs = 0;
    let draftClueWord = '';
    let draftClueCount = 2;
    let inlineError = '';

    function stopTimer() {
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
    }

    function updateTimerUI() {
      const el = container.querySelector('#cn-timer-pill');
      if (!el || !currentState || currentState.remainingMs === null) return;
      const rem = Math.max(0, Math.ceil((deadlineLocalMs - performance.now()) / 1000));
      el.textContent = `⏱ ${rem} sn`;
      el.classList.toggle('is-urgent', rem <= 12);
    }

    function startTimer(remainingMs) {
      stopTimer();
      if (remainingMs === null || remainingMs === undefined) return;
      deadlineLocalMs = performance.now() + Math.max(0, remainingMs);
      updateTimerUI();
      timerInterval = setInterval(updateTimerUI, 250);
    }

    function render(state) {
      const prevTurnKey = currentState
        ? `${currentState.matchCount}-${currentState.currentTeam}-${currentState.turnPhase}`
        : '';
      const nextTurnKey = `${state.matchCount}-${state.currentTeam}-${state.turnPhase}`;
      if (prevTurnKey !== nextTurnKey) {
        inlineError = '';
        if (state.turnPhase === 'clue') {
          draftClueWord = '';
          draftClueCount = 2;
        }
      }
      currentState = state;

      const me = state.me || { team: 'red', role: 'operative', suggestedIndex: null };
      const isMyTeamTurn = state.phase === 'playing' && me.team === state.currentTeam;
      const canGiveClue = isMyTeamTurn && me.role === 'spymaster' && state.turnPhase === 'clue';
      const canGuess = isMyTeamTurn && me.role === 'operative' && state.turnPhase === 'guess';
      const isSpy = me.role === 'spymaster';

      const selectedCard =
        canGuess && typeof me.suggestedIndex === 'number'
          ? state.board.find((c) => c.index === me.suggestedIndex && !c.revealed)
          : null;

      // Üst takım skorları
      const redPlayers = state.players.filter((p) => p.team === 'red');
      const bluePlayers = state.players.filter((p) => p.team === 'blue');

      let bannerHtml = '';
      if (state.phase === 'finished' && state.matchResult) {
        const winTeam = state.matchResult.winnerTeam;
        const isWin = state.matchResult.outcome === 'win';
        const reasonText =
          state.matchResult.winReason === 'assassin'
            ? 'Suikastçı kartı açıldı!'
            : `${teamLabel(winTeam)} tüm kod kelimelerini tamamladı!`;
        const rematch = state.rematch || { myRequested: false, readyCount: 0, totalPlayers: 4 };

        bannerHtml = `
          <div class="match-end-panel glass-panel ${isWin ? 'is-win' : 'is-lose'}">
            <h3 class="match-end-title">
              ${isWin ? '🏆 Takımın Kazandı!' : `🏆 ${teamLabel(winTeam)} Kazandı`}
            </h3>
            <p class="match-end-score">${escapeHtml(reasonText)}</p>
            ${
              rematch.readyCount > 0
                ? `<div class="rematch-notice">🔥 Tekrar Oyna Hazır: ${rematch.readyCount} / ${rematch.totalPlayers}</div>`
                : ''
            }
            <div class="match-end-actions">
              <button
                type="button"
                id="cn-rematch-btn"
                class="btn btn-primary btn-block"
                ${rematch.myRequested ? 'disabled' : ''}
              >
                ${rematch.myRequested ? `Diğerleri Bekleniyor (${rematch.readyCount}/${rematch.totalPlayers})` : 'Tekrar Oyna (Rematch)'}
              </button>
              <button type="button" id="cn-hub-btn" class="btn btn-secondary btn-block">
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        `;
      } else {
        const activeColorClass = state.currentTeam === 'red' ? 'cn-turn-red' : 'cn-turn-blue';
        let statusTitle = '';
        let statusSub = '';

        if (state.turnPhase === 'clue') {
          statusTitle = `${teamLabel(state.currentTeam)} — İpucu Bekleniyor`;
          statusSub = canGiveClue
            ? 'Tek kelimelik ipucunu ve hedef kart sayısını gir.'
            : 'İpucu Verici (Spymaster) gizli haritayı inceliyor...';
        } else {
          statusTitle = `İpucu: "${state.currentClue.word}" — ${state.currentClue.count}`;
          statusSub = canGuess
            ? `Kalan tahmin hakkı: ${state.guessesRemaining}. Bir karta dokunarak öner ve onayla!`
            : `${teamLabel(state.currentTeam)} Ajanları tahmin yapıyor (Kalan: ${state.guessesRemaining})...`;
        }

        bannerHtml = `
          <div class="cn-status-panel glass-panel ${activeColorClass}">
            <div class="cn-status-top">
              <div>
                <strong class="cn-status-title">${escapeHtml(statusTitle)}</strong>
                <p class="small-text muted-text cn-status-sub">${escapeHtml(statusSub)}</p>
              </div>
              <div class="cn-status-badges">
                <span class="badge ${me.team === 'red' ? 'badge-cn-red' : 'badge-cn-blue'}">
                  ${me.role === 'spymaster' ? '👁️ Spymaster' : '🕵️ Ajan'}
                </span>
                ${
                  state.remainingMs !== null
                    ? `<span id="cn-timer-pill" class="badge badge-soon">⏱ ${Math.ceil(state.remainingMs / 1000)} sn</span>`
                    : ''
                }
              </div>
            </div>

            ${
              canGiveClue
                ? `
                  <form id="cn-clue-form" class="cn-clue-form" autocomplete="off">
                    <input
                      type="text"
                      id="cn-clue-word"
                      class="text-input wb-word-input"
                      placeholder="Tek kelime ipucu (örn: Deniz)"
                      value="${escapeHtml(draftClueWord)}"
                      maxlength="24"
                      required
                    />
                    <select id="cn-clue-count" class="text-input select-input cn-count-select" aria-label="Kart sayısı">
                      ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
                        .map(
                          (n) =>
                            `<option value="${n}" ${n === draftClueCount ? 'selected' : ''}>${n}</option>`
                        )
                        .join('')}
                    </select>
                    <button type="submit" class="btn btn-primary">İpucu Ver</button>
                  </form>
                  <div id="cn-inline-error" class="wb-inline-error ${inlineError ? '' : 'hidden'}" role="alert">${escapeHtml(inlineError)}</div>
                `
                : ''
            }

            ${
              canGuess
                ? `
                  <div class="cn-guess-bar">
                    ${
                      selectedCard
                        ? `
                          <button type="button" id="cn-confirm-guess-btn" class="btn btn-primary" data-card-index="${selectedCard.index}">
                            "${escapeHtml(selectedCard.word)}" Kartını Aç ✓
                          </button>
                        `
                        : '<span class="small-text muted-text">Tahmin etmek için aşağıdan bir karta dokun.</span>'
                    }
                    <button type="button" id="cn-end-turn-btn" class="btn btn-secondary">
                      Turu Bitir
                    </button>
                  </div>
                `
                : ''
            }

            ${
              state.lastEvent && state.lastEvent.message
                ? `<div class="cn-last-event">${escapeHtml(state.lastEvent.message)}</div>`
                : ''
            }
          </div>
        `;
      }

      const boardHtml = state.board
        .map((card) => {
          const isRevealed = card.revealed;
          const colorCls = card.color ? `cn-color-${card.color}` : 'cn-color-hidden';
          const spyHintCls = !isRevealed && isSpy && card.color ? 'is-spy-key' : '';
          const revealedCls = isRevealed ? 'is-revealed' : '';
          const selectedCls = me.suggestedIndex === card.index && !isRevealed ? 'is-my-pick' : '';
          const interactive = canGuess && !isRevealed;

          const avatarsHtml =
            card.suggestions && card.suggestions.length > 0 && !isRevealed
              ? `
                <div class="cn-card-suggestions">
                  ${card.suggestions
                    .map(
                      (s) => `
                        <span class="cn-sugg-avatar" title="${escapeHtml(s.nickname)} öneriyor">
                          ${renderAvatar(s, 'xs')}
                        </span>
                      `
                    )
                    .join('')}
                </div>
              `
              : '';

          return `
            <button
              type="button"
              class="cn-card ${colorCls} ${spyHintCls} ${revealedCls} ${selectedCls} ${interactive ? 'is-clickable' : ''}"
              data-index="${card.index}"
              ${interactive ? '' : 'disabled'}
            >
              <span class="cn-card-word">${escapeHtml(card.word)}</span>
              ${isRevealed && card.color === 'assassin' ? '<span class="cn-assassin-skull">💀</span>' : ''}
              ${avatarsHtml}
            </button>
          `;
        })
        .join('');

      const historyHtml =
        state.clueHistory && state.clueHistory.length > 0
          ? state.clueHistory
              .map(
                (h) => `
                  <span class="history-chip ${h.team === 'red' ? 'cn-chip-red' : 'cn-chip-blue'}">
                    <span>${h.team === 'red' ? '🔴' : '🔵'}</span>
                    <strong>${escapeHtml(h.word)} - ${h.count}</strong>
                  </span>
                `
              )
              .join('')
          : '<span class="small-text muted-text">Henüz ipucu verilmedi.</span>';

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>🕵️ Codenames • Kırmızı ${state.remaining.red} | Mavi ${state.remaining.blue}</span>
          </div>
        </div>

        <div class="cn-teams-bar">
          <div class="cn-team-box is-red ${state.currentTeam === 'red' && state.phase === 'playing' ? 'is-active' : ''}">
            <div class="cn-team-top">
              <strong>Kırmızı Takım</strong>
              <span class="cn-team-rem">${state.remaining.red}</span>
            </div>
            <div class="cn-team-roster">
              ${redPlayers
                .map(
                  (p) => `
                    <span class="cn-roster-pill">
                      ${renderAvatar(p, 'xs')}
                      <span>${escapeHtml(p.nickname)}${p.role === 'spymaster' ? ' 👁️' : ''}</span>
                    </span>
                  `
                )
                .join('')}
            </div>
          </div>

          <div class="cn-team-box is-blue ${state.currentTeam === 'blue' && state.phase === 'playing' ? 'is-active' : ''}">
            <div class="cn-team-top">
              <strong>Mavi Takım</strong>
              <span class="cn-team-rem">${state.remaining.blue}</span>
            </div>
            <div class="cn-team-roster">
              ${bluePlayers
                .map(
                  (p) => `
                    <span class="cn-roster-pill">
                      ${renderAvatar(p, 'xs')}
                      <span>${escapeHtml(p.nickname)}${p.role === 'spymaster' ? ' 👁️' : ''}</span>
                    </span>
                  `
                )
                .join('')}
            </div>
          </div>
        </div>

        ${bannerHtml}

        <div class="cn-board" role="grid" aria-label="5x5 Kod Adları Tahtası">
          ${boardHtml}
        </div>

        <div class="history-panel glass-panel">
          <h4 class="history-title">İpucu Geçmişi</h4>
          <div class="history-list">${historyHtml}</div>
        </div>
      `;

      // İpucu formu olayları
      const clueForm = container.querySelector('#cn-clue-form');
      const clueInput = container.querySelector('#cn-clue-word');
      const clueCountSel = container.querySelector('#cn-clue-count');

      if (clueInput) {
        clueInput.addEventListener('input', () => {
          draftClueWord = clueInput.value;
        });
      }
      if (clueCountSel) {
        clueCountSel.addEventListener('change', () => {
          draftClueCount = Number(clueCountSel.value) || 1;
        });
      }
      if (clueForm) {
        clueForm.addEventListener('submit', (e) => {
          e.preventDefault();
          const wordVal = clueInput ? clueInput.value.trim() : '';
          const countVal = clueCountSel ? Number(clueCountSel.value) : 1;
          sendAction('give_clue', { word: wordVal, count: countVal }, (res) => {
            if (res && !res.ok && res.error) {
              inlineError = res.error;
              const errEl = container.querySelector('#cn-inline-error');
              if (errEl) {
                errEl.textContent = inlineError;
                errEl.classList.remove('hidden');
              }
            }
          });
        });
      }

      // Kart tıklama -> Öner / Seç (çift tıklamayla da doğrudan açılabilir)
      container.querySelectorAll('.cn-card.is-clickable').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-index'));
          sendAction('suggest_card', { index: idx });
        });
      });

      const confirmBtn = container.querySelector('#cn-confirm-guess-btn');
      if (confirmBtn) {
        confirmBtn.addEventListener('click', () => {
          const idx = Number(confirmBtn.getAttribute('data-card-index'));
          sendAction('guess_card', { index: idx });
        });
      }

      const endTurnBtn = container.querySelector('#cn-end-turn-btn');
      if (endTurnBtn) {
        endTurnBtn.addEventListener('click', () => sendAction('end_turn', {}));
      }

      const rematchBtn = container.querySelector('#cn-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => requestRematch());
      }

      const hubBtn = container.querySelector('#cn-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => returnToHub());
      }

      if (state.phase === 'playing' && state.remainingMs !== null) {
        startTimer(state.remainingMs);
      } else {
        stopTimer();
      }
    }

    return {
      updateState(state) {
        render(state);
      },
      onEvent() {},
      destroy() {
        stopTimer();
        container.innerHTML = '';
      },
    };
  }

  window.MiniGames = window.MiniGames || {};
  window.MiniGames.codenames = {
    mount: createCodenamesClient,
  };
})();
