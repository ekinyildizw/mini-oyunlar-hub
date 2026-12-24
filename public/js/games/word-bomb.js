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

  function renderHearts(lives, maxLives) {
    let html = '';
    for (let i = 0; i < maxLives; i += 1) {
      html += `<span class="wb-heart ${i < lives ? 'is-full' : 'is-empty'}" aria-hidden="true">${i < lives ? '❤️' : '🖤'}</span>`;
    }
    return html;
  }

  function createWordBombClient({ container, room, sendAction, requestRematch, returnToHub }) {
    let currentState = null;
    let deadlineLocalMs = 0;
    let timerInterval = null;
    let lastTurnKey = '';
    let inlineError = '';

    function stopTimer() {
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }
    }

    function updateBombTimerUI() {
      if (!currentState || currentState.phase !== 'playing') return;

      const total = Math.max(1000, currentState.turnDurationMs || 10000);
      const remaining = Math.max(0, deadlineLocalMs - performance.now());
      const ratio = Math.max(0, Math.min(1, remaining / total));

      const secondsEl = container.querySelector('#wb-timer-text');
      const ringEl = container.querySelector('#wb-ring-progress');
      const bombWrapEl = container.querySelector('#wb-bomb-visual');

      if (secondsEl) {
        secondsEl.textContent = `${(remaining / 1000).toFixed(1)} sn`;
      }

      if (ringEl) {
        const circumference = 2 * Math.PI * 52;
        ringEl.style.strokeDasharray = `${circumference}`;
        ringEl.style.strokeDashoffset = `${circumference * (1 - ratio)}`;
      }

      if (bombWrapEl) {
        bombWrapEl.classList.remove('is-calm', 'is-warn', 'is-danger');
        if (ratio <= 0.28) {
          bombWrapEl.classList.add('is-danger');
        } else if (ratio <= 0.55) {
          bombWrapEl.classList.add('is-warn');
        } else {
          bombWrapEl.classList.add('is-calm');
        }
      }
    }

    function startTimer(remainingMs) {
      stopTimer();
      deadlineLocalMs = performance.now() + Math.max(0, remainingMs || 0);
      updateBombTimerUI();
      timerInterval = setInterval(updateBombTimerUI, 65);
    }

    function showInlineError(msg) {
      inlineError = msg || '';
      const box = container.querySelector('#wb-inline-error');
      if (box) {
        box.textContent = inlineError;
        box.classList.toggle('hidden', !inlineError);
      }
      const input = container.querySelector('#wb-word-input');
      if (input && msg) {
        input.classList.remove('is-shake-error');
        void input.offsetWidth;
        input.classList.add('is-shake-error');
        input.focus();
      }
    }

    function render(state) {
      const prevTurnKey = lastTurnKey;
      const nextTurnKey = `${state.matchCount}-${state.phase}-${state.currentPlayerId}-${state.prompt ? state.prompt.value : ''}`;
      lastTurnKey = nextTurnKey;
      currentState = state;

      if (prevTurnKey !== nextTurnKey) {
        inlineError = '';
      }

      if (state.phase !== 'playing') {
        stopTimer();
      }

      const activePlayer = (state.players || []).find((p) => p.id === state.currentPlayerId);
      const isSurvival = state.settings.winMode === 'survival';

      // Prompt başlığı
      let promptEyebrow = 'HECEYİ İÇEREN KELİME';
      let promptBig = state.prompt ? state.prompt.value : '--';
      let promptHint = 'En az 3 harfli Türkçe bir kelime yaz.';

      if (state.prompt && state.prompt.mode === 'category_letter') {
        promptEyebrow = `KATEGORİ: ${state.prompt.categoryLabel.toLocaleUpperCase('tr-TR')}`;
        promptBig = `${state.prompt.value} ...`;
        promptHint = `"${state.prompt.value}" harfiyle başlayan bir ${state.prompt.categoryLabel.toLocaleLowerCase('tr-TR')} örneği yaz.`;
      }

      // Son olay bildirimi
      let eventStripHtml = '';
      if (state.lastEvent) {
        if (state.lastEvent.type === 'word_accepted') {
          eventStripHtml = `
            <div class="wb-event-pill is-good">
              ✓ <strong>${escapeHtml(state.lastEvent.nickname)}</strong>: "${escapeHtml(state.lastEvent.word)}" (+10)
            </div>
          `;
        } else if (state.lastEvent.type === 'explosion') {
          const detail = state.lastEvent.eliminated
            ? 'elendi!'
            : state.lastEvent.winMode === 'survival'
              ? '1 can kaybetti!'
              : '-10 puan kaybetti!';
          eventStripHtml = `
            <div class="wb-event-pill is-boom">
              💥 <strong>${escapeHtml(state.lastEvent.nickname)}</strong> elinde patladı — ${detail}
            </div>
          `;
        }
      }

      // Bomba alanı veya Maç Sonu Podyum
      let centerStageHtml = '';
      if (state.phase === 'finished') {
        const standings = state.standings || [];
        const winner = standings[0];
        const isWin = state.matchResult && state.matchResult.outcome === 'win';
        const rematch = state.rematch || { myRequested: false, readyCount: 0, totalPlayers: 2 };

        centerStageHtml = `
          <div class="match-end-panel glass-panel ${isWin ? 'is-win' : 'is-lose'}">
            <h3 class="match-end-title">
              ${isWin ? '🏆 Tebrikler, Bombadan Sağ Çıktın!' : `🏆 ${escapeHtml(winner ? winner.nickname : 'Oyuncu')} Kazandı!`}
            </h3>
            <p class="match-end-score">
              Toplam <strong>${state.usedWordsCount}</strong> benzersiz kelime üretildi.
            </p>

            <div class="party-standings">
              ${standings
                .map((p, idx) => {
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  const statText = isSurvival
                    ? `${p.lives} Can • ${p.wordsCount} Kelime`
                    : `${p.score} Puan • ${p.wordsCount} Kelime`;
                  return `
                    <div class="standing-row ${p.isWinner ? 'is-winner' : ''}">
                      <span class="standing-rank">${medal}</span>
                      ${renderAvatar(p, 'xs')}
                      <span class="standing-name">${escapeHtml(p.nickname)}</span>
                      <span class="standing-stat">${statText}</span>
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
                id="wb-rematch-btn"
                class="btn btn-primary btn-block"
                ${rematch.myRequested ? 'disabled' : ''}
              >
                ${rematch.myRequested ? `Diğerleri Bekleniyor (${rematch.readyCount}/${rematch.totalPlayers})` : 'Tekrar Oyna (Rematch)'}
              </button>
              <button type="button" id="wb-hub-btn" class="btn btn-secondary btn-block">
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        `;
      } else {
        const isExplosion = state.phase === 'explosion';
        centerStageHtml = `
          <div class="wb-stage glass-panel">
            <div class="wb-top-row">
              <div id="wb-bomb-visual" class="wb-bomb-visual ${isExplosion ? 'is-exploded' : 'is-calm'}">
                <svg class="wb-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
                  <circle class="wb-ring-bg" cx="60" cy="60" r="52" />
                  <circle id="wb-ring-progress" class="wb-ring-progress" cx="60" cy="60" r="52" />
                </svg>
                <div class="wb-bomb-core" aria-hidden="true">
                  ${
                    isExplosion
                      ? '<span class="wb-boom-emoji">💥</span>'
                      : `
                        <svg class="wb-bomb-svg" viewBox="0 0 64 64">
                          <path class="wb-fuse" d="M36 16 C40 8, 49 7, 53 12" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round" />
                          <circle class="wb-spark" cx="53" cy="12" r="4.5" fill="#fef08a" />
                          <rect x="27" y="14" width="10" height="7" rx="2.5" fill="#475569" />
                          <circle cx="32" cy="39" r="20" fill="#1e293b" stroke="#38bdf8" stroke-width="3" />
                          <path d="M22 31 C24 26, 29 24, 34 25" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="3" stroke-linecap="round" />
                        </svg>
                      `
                  }
                </div>
                <span id="wb-timer-text" class="wb-timer-text">${isExplosion ? 'BUM!' : `${(state.remainingMs / 1000).toFixed(1)} sn`}</span>
              </div>

              <div class="wb-prompt-col">
                <span class="wb-prompt-eyebrow">${escapeHtml(promptEyebrow)}</span>
                <div class="wb-prompt-value">${escapeHtml(promptBig)}</div>
                <p class="wb-prompt-turn">
                  ${
                    isExplosion
                      ? `💥 Bomba <strong>${escapeHtml(state.lastEvent ? state.lastEvent.nickname : '')}</strong> elinde patladı!`
                      : state.isMyTurn
                        ? '🔥 <strong>Bomba SENDE!</strong> Hemen kelimeyi yaz!'
                        : `⏳ Bomba <strong>${escapeHtml(activePlayer ? activePlayer.nickname : 'Rakip')}</strong> elinde...`
                  }
                </p>
              </div>
            </div>

            ${
              state.isMyTurn
                ? `
                  <form id="wb-word-form" class="wb-input-form" autocomplete="off">
                    <input
                      type="text"
                      id="wb-word-input"
                      class="text-input wb-word-input"
                      placeholder="${escapeHtml(promptHint)}"
                      maxlength="36"
                      autocapitalize="none"
                      autocomplete="off"
                      autocorrect="off"
                      spellcheck="false"
                      enterkeyhint="send"
                    />
                    <button type="submit" class="btn btn-primary wb-send-btn">
                      Gönder
                    </button>
                  </form>
                  <div id="wb-inline-error" class="wb-inline-error ${inlineError ? '' : 'hidden'}" role="alert">${escapeHtml(inlineError)}</div>
                `
                : `
                  <div class="wb-waiting-turn-bar">
                    ${
                      isExplosion
                        ? 'Sonraki oyuncu hazırlanıyor...'
                        : `${escapeHtml(activePlayer ? activePlayer.nickname : 'Oyuncu')} kelime yazıyor...`
                    }
                  </div>
                `
            }

            ${eventStripHtml}
          </div>
        `;
      }

      const playersHtml = (state.players || [])
        .map((p) => {
          const isMe = p.id === state.meId;
          const classes = [
            'wb-player-pill',
            p.isCurrentTurn ? 'is-holder' : '',
            p.eliminated ? 'is-eliminated' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return `
            <div class="${classes}">
              ${renderAvatar(p, 'xs')}
              <div class="wb-player-body">
                <div class="wb-player-name-row">
                  <span class="wb-player-name">${escapeHtml(p.nickname)}</span>
                  ${isMe ? '<span class="you-tag">Sen</span>' : ''}
                  ${p.isCurrentTurn ? '<span class="wb-bomb-tag">💣</span>' : ''}
                </div>
                <div class="wb-player-sub">
                  ${
                    p.eliminated
                      ? '<span class="wb-elim-text">Elendi</span>'
                      : isSurvival
                        ? renderHearts(p.lives, p.maxLives)
                        : `<span class="wb-score-chip">${p.score} / ${state.settings.targetScore} Puan</span>`
                  }
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      const recentWordsHtml =
        state.recentWords && state.recentWords.length > 0
          ? state.recentWords
              .map(
                (w) => `
                  <span class="history-chip">
                    <span>${escapeHtml(w.nickname)}:</span>
                    <strong>${escapeHtml(w.word)}</strong>
                  </span>
                `
              )
              .join('')
          : '<span class="small-text muted-text">Henüz kelime girilmedi.</span>';

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>💣 Kelime Bombası • ${isSurvival ? `Son Kalan (${state.settings.lives} Can)` : `Hedef ${state.settings.targetScore} Puan`}</span>
          </div>
        </div>

        ${centerStageHtml}

        <div class="wb-players-grid">
          ${playersHtml}
        </div>

        <div class="history-panel glass-panel">
          <h4 class="history-title">Son Kelimeler (${state.usedWordsCount})</h4>
          <div class="history-list">${recentWordsHtml}</div>
        </div>
      `;

      // Form submit & otomatik odaklanma
      const form = container.querySelector('#wb-word-form');
      const input = container.querySelector('#wb-word-input');
      if (form && input) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const val = input.value.trim();
          if (!val) {
            showInlineError('Lütfen bir kelime yaz.');
            return;
          }
          sendAction('submit_word', { word: val }, (res) => {
            if (res && !res.ok && res.error) {
              showInlineError(res.error);
            } else {
              input.value = '';
              showInlineError('');
            }
          });
        });
        // Sıra kullanıcıya yeni geçtiyse inputa odaklan
        setTimeout(() => {
          if (document.body.contains(input)) input.focus();
        }, 30);
      }

      const rematchBtn = container.querySelector('#wb-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => requestRematch());
      }

      const hubBtn = container.querySelector('#wb-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => returnToHub());
      }

      if (state.phase === 'playing') {
        startTimer(state.remainingMs);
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
  window.MiniGames['word-bomb'] = {
    mount: createWordBombClient,
  };
})();
