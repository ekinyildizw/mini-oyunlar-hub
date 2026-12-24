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

  function createIsimSehirClient({ container, room, sendAction, requestRematch, returnToHub }) {
    let currentState = null;
    let renderedWritingKey = '';
    let localAnswers = {};
    let draftTimer = null;
    let countdownInterval = null;
    let deadlineLocalMs = 0;

    function stopTimers() {
      if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
      }
      if (draftTimer) {
        clearTimeout(draftTimer);
        draftTimer = null;
      }
    }

    function updateWritingTimerUI() {
      if (!currentState || currentState.phase !== 'writing') return;
      const total = Math.max(1000, currentState.roundDurationMs || 60000);
      const remaining = Math.max(0, deadlineLocalMs - performance.now());
      const pct = Math.max(0, Math.min(100, (remaining / total) * 100));

      const labelEl = container.querySelector('#is-timer-label');
      const barEl = container.querySelector('#is-timer-fill');
      if (labelEl) {
        labelEl.textContent = `${Math.ceil(remaining / 1000)} sn`;
        labelEl.classList.toggle('is-urgent', remaining <= 10000);
      }
      if (barEl) {
        barEl.style.width = `${pct}%`;
        barEl.classList.toggle('is-urgent', remaining <= 10000);
      }
    }

    function startWritingTimer(remainingMs) {
      if (countdownInterval) clearInterval(countdownInterval);
      deadlineLocalMs = performance.now() + Math.max(0, remainingMs || 0);
      updateWritingTimerUI();
      countdownInterval = setInterval(updateWritingTimerUI, 150);
    }

    function scheduleDraftSync() {
      if (draftTimer) clearTimeout(draftTimer);
      draftTimer = setTimeout(() => {
        draftTimer = null;
        if (currentState && currentState.phase === 'writing' && !currentState.myFinishedWriting) {
          sendAction('update_draft', { answers: { ...localAnswers } });
        }
      }, 320);
    }

    function updateWritingStatusOnly(state) {
      const counterEl = container.querySelector('#is-finished-counter');
      if (counterEl) {
        counterEl.textContent = `${state.finishedCount} / ${state.players.length} Bitirdi`;
      }
      const stripEl = container.querySelector('#is-writing-players');
      if (stripEl) {
        stripEl.innerHTML = renderMiniPlayersStrip(state.players, state.meId, 'writing');
      }
      const finishBtn = container.querySelector('#is-finish-btn');
      if (finishBtn && state.myFinishedWriting) {
        finishBtn.disabled = true;
        finishBtn.textContent = 'Bitirdin ✓ Diğerleri Bekleniyor...';
        container.querySelectorAll('.is-cat-input').forEach((inp) => {
          inp.disabled = true;
        });
      }
    }

    function renderMiniPlayersStrip(players, meId, mode) {
      return (players || [])
        .map((p) => {
          const isMe = p.id === meId;
          const badge =
            mode === 'writing'
              ? p.finishedWriting
                ? '<span class="is-done-badge">Bitirdi ✓</span>'
                : '<span class="is-typing-badge">Yazıyor...</span>'
              : mode === 'voting'
                ? `<span class="is-round-gain">+${p.roundScore}</span>`
                : `<span class="is-score-total">${p.score} P</span>`;
          return `
            <div class="is-player-chip ${p.finishedWriting && mode === 'writing' ? 'is-done' : ''}">
              ${renderAvatar(p, 'xs')}
              <div class="is-player-chip-text">
                <strong>${escapeHtml(p.nickname)}${isMe ? ' (Sen)' : ''}</strong>
                <small>${p.score} Puan • ${badge}</small>
              </div>
            </div>
          `;
        })
        .join('');
    }

    function renderWritingView(state) {
      const writingKey = `${state.matchCount}-${state.round}-${state.letter}`;
      // Aynı turda sadece durum güncellendiyse inputların odağını bozmadan hafif güncelle
      if (renderedWritingKey === writingKey && container.querySelector('#is-writing-form')) {
        updateWritingStatusOnly(state);
        return;
      }

      renderedWritingKey = writingKey;
      localAnswers = { ...(state.myAnswers || {}) };

      const categories = (state.settings && state.settings.categoryMeta) || [];

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>📝 Tur ${state.round} • Hedef ${state.settings.targetScore} Puan</span>
          </div>
        </div>

        <div class="is-letter-header glass-panel">
          <div class="is-letter-badge" aria-label="Tur Harfi ${escapeHtml(state.letter)}">
            <span class="is-letter-caption">HARF</span>
            <strong>${escapeHtml(state.letter)}</strong>
          </div>
          <div class="is-timer-box">
            <div class="is-timer-row">
              <span id="is-finished-counter" class="small-text muted-text">${state.finishedCount} / ${state.players.length} Bitirdi</span>
              <strong id="is-timer-label" class="is-timer-label">${Math.ceil((state.remainingMs || 0) / 1000)} sn</strong>
            </div>
            <div class="is-timer-track">
              <div id="is-timer-fill" class="is-timer-fill"></div>
            </div>
            <p class="small-text muted-text is-letter-hint">
              Tüm cevaplar <strong>"${escapeHtml(state.letter)}"</strong> harfiyle başlamalıdır.
            </p>
          </div>
        </div>

        <form id="is-writing-form" class="is-writing-panel glass-panel" autocomplete="off">
          <div class="is-categories-grid">
            ${categories
              .map(
                (cat) => `
                  <label class="is-cat-field">
                    <span class="is-cat-label">${escapeHtml(cat.label)}</span>
                    <input
                      type="text"
                      class="text-input is-cat-input"
                      data-cat-id="${escapeHtml(cat.id)}"
                      value="${escapeHtml(localAnswers[cat.id] || '')}"
                      placeholder="${escapeHtml(state.letter)} ile ${escapeHtml(cat.label)}..."
                      maxlength="40"
                      autocomplete="off"
                      ${state.myFinishedWriting ? 'disabled' : ''}
                    />
                  </label>
                `
              )
              .join('')}
          </div>

          <button
            type="submit"
            id="is-finish-btn"
            class="btn btn-primary btn-block btn-lg mt-md"
            ${state.myFinishedWriting ? 'disabled' : ''}
          >
            ${state.myFinishedWriting ? 'Bitirdin ✓ Diğerleri Bekleniyor...' : 'Bitirdim ✓'}
          </button>
        </form>

        <div id="is-writing-players" class="is-players-strip">
          ${renderMiniPlayersStrip(state.players, state.meId, 'writing')}
        </div>
      `;

      const form = container.querySelector('#is-writing-form');
      const inputs = container.querySelectorAll('.is-cat-input');

      inputs.forEach((inp) => {
        inp.addEventListener('input', () => {
          const catId = inp.getAttribute('data-cat-id');
          localAnswers[catId] = inp.value;
          scheduleDraftSync();
        });
        inp.addEventListener('blur', () => {
          if (currentState && currentState.phase === 'writing' && !currentState.myFinishedWriting) {
            sendAction('update_draft', { answers: { ...localAnswers } });
          }
        });
      });

      if (form) {
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          if (draftTimer) {
            clearTimeout(draftTimer);
            draftTimer = null;
          }
          inputs.forEach((inp) => {
            localAnswers[inp.getAttribute('data-cat-id')] = inp.value;
          });
          sendAction('finish_writing', { answers: { ...localAnswers } });
        });
      }

      startWritingTimer(state.remainingMs);
    }

    function renderVotingView(state) {
      stopTimers();
      renderedWritingKey = '';

      const voting = state.voting || { categories: [], majorityThreshold: 1 };

      const categoriesHtml = voting.categories
        .map((cat) => {
          const rowsHtml = cat.entries
            .map((entry) => {
              const isMe = entry.playerId === state.meId;
              let statusLabel = '';
              let statusClass = '';

              if (entry.status === 'unique') {
                statusLabel = '+10 Benzersiz';
                statusClass = 'pts-unique';
              } else if (entry.status === 'duplicate') {
                statusLabel = '+5 Aynı';
                statusClass = 'pts-duplicate';
              } else if (entry.status === 'rejected') {
                statusLabel = '0 Geçersiz';
                statusClass = 'pts-rejected';
              } else if (entry.status === 'wrong_letter') {
                statusLabel = '0 Harf Yanlış';
                statusClass = 'pts-rejected';
              } else {
                statusLabel = '0 Boş';
                statusClass = 'pts-empty';
              }

              const objectBtnHtml = entry.canObject
                ? `
                  <button
                    type="button"
                    class="is-object-btn ${entry.iObjected ? 'is-active' : ''}"
                    data-target-id="${escapeHtml(entry.playerId)}"
                    data-cat-id="${escapeHtml(cat.categoryId)}"
                    title="Geçersiz/uydurma cevaba itiraz et"
                  >
                    ${entry.iObjected ? 'İtiraz ✓' : 'İtiraz Et'}
                    ${entry.voteCount > 0 ? `(${entry.voteCount}/${entry.majorityThreshold})` : ''}
                  </button>
                `
                : entry.voteCount > 0
                  ? `<span class="is-vote-tally">İtiraz: ${entry.voteCount}/${entry.majorityThreshold}</span>`
                  : '';

              return `
                <div class="is-vote-row ${entry.status === 'rejected' || entry.status === 'wrong_letter' ? 'is-struck' : ''}">
                  <div class="is-vote-player">
                    ${renderAvatar(entry, 'xs')}
                    <span class="is-vote-nick">${escapeHtml(entry.nickname)}${isMe ? ' (Sen)' : ''}</span>
                  </div>
                  <div class="is-vote-answer">
                    ${entry.text ? escapeHtml(entry.text) : '<span class="muted-text">— Boş —</span>'}
                  </div>
                  <div class="is-vote-actions">
                    <span class="is-pts-badge ${statusClass}">${statusLabel}</span>
                    ${objectBtnHtml}
                  </div>
                </div>
              `;
            })
            .join('');

          return `
            <div class="is-vote-category glass-panel">
              <h4 class="is-vote-cat-title">${escapeHtml(cat.label)}</h4>
              <div class="is-vote-list">${rowsHtml}</div>
            </div>
          `;
        })
        .join('');

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>📝 Tur ${state.round} Oylama • Harf: ${escapeHtml(state.letter)}</span>
          </div>
        </div>

        <div class="is-voting-banner glass-panel">
          <div>
            <h3>Oylama ve Puanlama (Harf: ${escapeHtml(state.letter)})</h3>
            <p class="small-text muted-text">
              Benzersiz <strong>+10</strong>, aynı cevap <strong>+5</strong> puan. Şüpheli cevaplara itiraz edebilirsin (çoğunluk geçersiz derse 0 puan).
            </p>
          </div>
        </div>

        <div class="is-players-strip">
          ${renderMiniPlayersStrip(state.players, state.meId, 'voting')}
        </div>

        <div class="is-voting-categories">
          ${categoriesHtml}
        </div>

        <div class="is-next-bar glass-panel">
          <button
            type="button"
            id="is-next-round-btn"
            class="btn btn-primary btn-block btn-lg"
            ${state.myReadyNextRound ? 'disabled' : ''}
          >
            ${
              state.myReadyNextRound
                ? `Diğer Oyuncular Bekleniyor (${state.readyNextCount}/${state.players.length})`
                : `Sonraki Tur (${state.readyNextCount}/${state.players.length} Hazır)`
            }
          </button>
        </div>
      `;

      container.querySelectorAll('.is-object-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const targetPlayerId = btn.getAttribute('data-target-id');
          const categoryId = btn.getAttribute('data-cat-id');
          sendAction('toggle_objection', { targetPlayerId, categoryId });
        });
      });

      const nextBtn = container.querySelector('#is-next-round-btn');
      if (nextBtn) {
        nextBtn.addEventListener('click', () => {
          sendAction('ready_next_round', {});
        });
      }
    }

    function renderFinishedView(state) {
      stopTimers();
      renderedWritingKey = '';

      const standings = state.standings || [];
      const topThree = standings.slice(0, 3);
      const isWin = state.matchResult && state.matchResult.outcome === 'win';
      const isDraw = state.matchResult && state.matchResult.outcome === 'draw';
      const rematch = state.rematch || { myRequested: false, readyCount: 0, totalPlayers: 2 };

      // Podyum sırası: 2. sol, 1. orta, 3. sağ (en az 2 oyuncu varsa)
      const podiumOrder =
        topThree.length === 3
          ? [
              { player: topThree[1], rank: 2, medal: '🥈', cls: 'podium-2' },
              { player: topThree[0], rank: 1, medal: '🥇', cls: 'podium-1' },
              { player: topThree[2], rank: 3, medal: '🥉', cls: 'podium-3' },
            ]
          : topThree.map((p, idx) => ({
              player: p,
              rank: idx + 1,
              medal: idx === 0 ? '🥇' : '🥈',
              cls: idx === 0 ? 'podium-1' : 'podium-2',
            }));

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>📝 Modern İsim-Şehir • ${state.round} Tur Tamamlandı</span>
          </div>
        </div>

        <div class="match-end-panel glass-panel ${isWin ? 'is-win' : isDraw ? 'is-draw' : 'is-lose'}">
          <h3 class="match-end-title">
            ${
              isWin
                ? '🏆 Tebrikler, Şampiyon Oldun!'
                : isDraw
                  ? '🤝 Zirvede Beraberlik!'
                  : `🏆 ${escapeHtml(standings[0] ? standings[0].nickname : 'Oyuncu')} Kazandı!`
            }
          </h3>
          <p class="match-end-score">
            Kazanma Hedefi: <strong>${state.settings.targetScore} Puan</strong>
          </p>

          <div class="podium-stage">
            ${podiumOrder
              .map(
                (slot) => `
                  <div class="podium-col ${slot.cls}">
                    <span class="podium-medal">${slot.medal}</span>
                    ${renderAvatar(slot.player, slot.rank === 1 ? 'md' : 'sm')}
                    <strong class="podium-name">${escapeHtml(slot.player.nickname)}</strong>
                    <span class="podium-pts">${slot.player.score} P</span>
                    <div class="podium-block">${slot.rank}</div>
                  </div>
                `
              )
              .join('')}
          </div>

          ${
            standings.length > 3
              ? `
                <div class="party-standings">
                  ${standings
                    .slice(3)
                    .map(
                      (p, i) => `
                        <div class="standing-row">
                          <span class="standing-rank">#${i + 4}</span>
                          ${renderAvatar(p, 'xs')}
                          <span class="standing-name">${escapeHtml(p.nickname)}</span>
                          <span class="standing-stat">${p.score} Puan</span>
                        </div>
                      `
                    )
                    .join('')}
                </div>
              `
              : ''
          }

          ${
            rematch.readyCount > 0
              ? `<div class="rematch-notice">🔥 Tekrar Oyna Hazır: ${rematch.readyCount} / ${rematch.totalPlayers}</div>`
              : ''
          }

          <div class="match-end-actions">
            <button
              type="button"
              id="is-rematch-btn"
              class="btn btn-primary btn-block"
              ${rematch.myRequested ? 'disabled' : ''}
            >
              ${rematch.myRequested ? `Diğerleri Bekleniyor (${rematch.readyCount}/${rematch.totalPlayers})` : 'Tekrar Oyna (Rematch)'}
            </button>
            <button type="button" id="is-hub-btn" class="btn btn-secondary btn-block">
              Oyun Merkezine Dön
            </button>
          </div>
        </div>
      `;

      const rematchBtn = container.querySelector('#is-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => requestRematch());
      }

      const hubBtn = container.querySelector('#is-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => returnToHub());
      }
    }

    function render(state) {
      currentState = state;
      if (state.phase === 'writing') {
        renderWritingView(state);
      } else if (state.phase === 'voting') {
        renderVotingView(state);
      } else {
        renderFinishedView(state);
      }
    }

    return {
      updateState(state) {
        render(state);
      },
      onEvent() {},
      destroy() {
        stopTimers();
        container.innerHTML = '';
      },
    };
  }

  window.MiniGames = window.MiniGames || {};
  window.MiniGames['isim-sehir'] = {
    mount: createIsimSehirClient,
  };
})();
