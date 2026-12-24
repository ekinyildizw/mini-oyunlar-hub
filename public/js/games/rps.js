(function () {
  'use strict';

  const CHOICES = {
    rock: { id: 'rock', label: 'Taş', emoji: '✊', key: '1' },
    paper: { id: 'paper', label: 'Kağıt', emoji: '✋', key: '2' },
    scissors: { id: 'scissors', label: 'Makas', emoji: '✌️', key: '3' },
  };

  function getMatchupReason(myChoice, oppChoice, outcome) {
    if (outcome === 'draw') {
      const label = CHOICES[myChoice] ? CHOICES[myChoice].label : '';
      return `İki taraf da ${label} seçti — puan verilmedi.`;
    }
    const winner = outcome === 'win' ? myChoice : oppChoice;
    const loser = outcome === 'win' ? oppChoice : myChoice;

    if (winner === 'rock' && loser === 'scissors') return 'Taş makası kırdı!';
    if (winner === 'paper' && loser === 'rock') return 'Kağıt taşı sardı!';
    if (winner === 'scissors' && loser === 'paper') return 'Makas kağıdı kesti!';
    return '';
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
  }

  function renderAvatar(player, size = 'sm') {
    if (window.TudyAvatars) {
      return window.TudyAvatars.renderAvatarHtml(
        player && player.avatar,
        player && player.frameColor,
        size
      );
    }
    return '';
  }

  function createRpsClient({ container, room, sendAction, requestRematch, returnToHub }) {
    let currentState = null;
    let countdownInterval = null;
    let countdownStepIndex = 0;

    function stopCountdownTicker() {
      if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
      }
    }

    function startCountdownTicker(countdownMs) {
      stopCountdownTicker();
      const words = ['Taş...', 'Kağıt...', 'Makas!'];
      countdownStepIndex = 0;

      const updateLabel = () => {
        const pill = container.querySelector('#rps-vs-pill');
        const bannerTitle = container.querySelector('#rps-banner-title');
        const word = words[Math.min(countdownStepIndex, words.length - 1)];
        if (pill) pill.textContent = word;
        if (bannerTitle) bannerTitle.textContent = word;
      };

      updateLabel();
      const stepDuration = Math.max(220, Math.floor((countdownMs || 1400) / 3));
      countdownInterval = setInterval(() => {
        countdownStepIndex += 1;
        if (countdownStepIndex < words.length) {
          updateLabel();
        } else {
          stopCountdownTicker();
        }
      }, stepDuration);
    }

    function renderPips(score, target) {
      let html = '';
      for (let i = 0; i < target; i += 1) {
        html += `<span class="score-pip ${i < score ? 'filled' : ''}" aria-hidden="true"></span>`;
      }
      return html;
    }

    function render(state) {
      currentState = state;
      if (state.phase !== 'countdown') {
        stopCountdownTicker();
      }

      const me = state.me || { nickname: 'Sen', score: 0 };
      const opp = state.opponent || { nickname: 'Rakip', score: 0, hasChosen: false };
      const target = state.targetScore || 3;

      let myOrbContent = '❓';
      let myOrbClass = '';
      let myHandLabel = 'Seçimini yap';

      let oppOrbContent = '❓';
      let oppOrbClass = '';
      let oppHandLabel = 'Düşünüyor...';

      let bannerClass = '';
      let bannerTitle = `Tur ${state.round} — Hamleni Seç!`;
      let bannerSub = 'İki oyuncu da seçimini kilitleyene kadar hamleler gizli kalır.';

      let vsClass = '';
      let vsText = 'VS';

      if (state.phase === 'choosing') {
        if (state.myChoice && CHOICES[state.myChoice]) {
          myOrbContent = CHOICES[state.myChoice].emoji;
          myOrbClass = 'is-selected';
          myHandLabel = `${CHOICES[state.myChoice].label} kilitlendi`;
          bannerTitle = 'Seçimin Kilitlendi!';
          bannerSub = opp.hasChosen
            ? 'Hamleler açılıyor...'
            : `${opp.nickname} hamlesini yapıyor...`;
        }

        if (opp.hasChosen) {
          oppOrbContent = '🔒';
          oppOrbClass = 'is-opponent-ready';
          oppHandLabel = 'Seçimini yaptı';
          if (!state.myChoice) {
            bannerTitle = `${opp.nickname} Hazır!`;
            bannerSub = 'Sıra sende — Taş, Kağıt veya Makas seç.';
          }
        }
      } else if (state.phase === 'countdown') {
        myOrbContent = '✊';
        myOrbClass = 'is-shaking';
        myHandLabel = 'Açılıyor...';

        oppOrbContent = '✊';
        oppOrbClass = 'is-shaking';
        oppHandLabel = 'Açılıyor...';

        vsClass = 'is-countdown';
        vsText = 'Taş...';
        bannerTitle = 'Taş...';
        bannerSub = 'Hamleler aynı anda açılıyor!';
      } else if (
        (state.phase === 'round_result' || state.phase === 'finished') &&
        state.lastRound
      ) {
        const myMove = CHOICES[state.lastRound.myChoice];
        const oppMove = CHOICES[state.lastRound.opponentChoice];

        myOrbContent = myMove ? myMove.emoji : '❓';
        myHandLabel = myMove ? myMove.label : '-';

        oppOrbContent = oppMove ? oppMove.emoji : '❓';
        oppHandLabel = oppMove ? oppMove.label : '-';

        if (state.lastRound.outcome === 'win') {
          myOrbClass = 'is-win';
          oppOrbClass = 'is-lose';
          bannerClass = 'outcome-win';
          bannerTitle = 'Bu Turu Kazandın! 🎉';
        } else if (state.lastRound.outcome === 'lose') {
          myOrbClass = 'is-lose';
          oppOrbClass = 'is-win';
          bannerClass = 'outcome-lose';
          bannerTitle = 'Bu Turu Kaybettin';
        } else {
          myOrbClass = 'is-draw';
          oppOrbClass = 'is-draw';
          bannerClass = 'outcome-draw';
          bannerTitle = 'Berabere!';
        }

        bannerSub = getMatchupReason(
          state.lastRound.myChoice,
          state.lastRound.opponentChoice,
          state.lastRound.outcome
        );

        if (state.phase === 'round_result') {
          bannerSub += ' Sonraki tur başlıyor...';
        }
      }

      const choicesDisabled =
        state.phase !== 'choosing' || Boolean(state.myChoice);

      const historyHtml =
        state.history && state.history.length > 0
          ? state.history
              .map((h) => {
                const m = CHOICES[h.myChoice] ? CHOICES[h.myChoice].emoji : '?';
                const o = CHOICES[h.opponentChoice] ? CHOICES[h.opponentChoice].emoji : '?';
                const symbol =
                  h.outcome === 'win' ? '✓' : h.outcome === 'lose' ? '✕' : '=';
                return `
                  <span class="history-chip outcome-${h.outcome}">
                    <span>T${h.round}</span>
                    <span>${m} - ${o}</span>
                    <span>${symbol}</span>
                  </span>
                `;
              })
              .join('')
          : '<span class="small-text muted-text">Henüz tamamlanan tur yok.</span>';

      let matchEndHtml = '';
      if (state.phase === 'finished' && state.matchResult) {
        const isWin = state.matchResult.outcome === 'win';
        const myReq = state.rematch && state.rematch.myRequested;
        const oppReq = state.rematch && state.rematch.opponentRequested;

        let noticeHtml = '';
        if (oppReq && !myReq) {
          noticeHtml = `
            <div class="rematch-notice">
              🔥 ${escapeHtml(opp.nickname)} tekrar oynamak istiyor!
            </div>
          `;
        } else if (myReq && !oppReq) {
          noticeHtml = `
            <div class="rematch-notice">
              ⏳ ${escapeHtml(opp.nickname)} onayı bekleniyor...
            </div>
          `;
        }

        matchEndHtml = `
          <div class="match-end-panel glass-panel ${isWin ? 'is-win' : 'is-lose'}">
            <h3 class="match-end-title">
              ${isWin ? '🏆 Tebrikler, Maçı Kazandın!' : '💥 Maçı Kaybettin'}
            </h3>
            <p class="match-end-score">
              Final Skoru: <strong>${escapeHtml(me.nickname)} ${me.score} - ${opp.score} ${escapeHtml(opp.nickname)}</strong>
            </p>
            ${noticeHtml}
            <div class="match-end-actions">
              <button
                type="button"
                id="rps-rematch-btn"
                class="btn btn-primary btn-block"
                ${myReq ? 'disabled' : ''}
              >
                ${myReq ? 'Rakip Bekleniyor...' : 'Tekrar Oyna (Rematch)'}
              </button>
              <button type="button" id="rps-hub-btn" class="btn btn-secondary btn-block">
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        `;
      }

      const controlsHtml =
        state.phase !== 'finished'
          ? `
            <div class="rps-choices" role="group" aria-label="Hamle Seçimi">
              ${Object.values(CHOICES)
                .map((c) => {
                  const isPicked = state.myChoice === c.id;
                  return `
                    <button
                      type="button"
                      class="choice-btn ${isPicked ? 'is-picked' : ''}"
                      data-choice="${c.id}"
                      ${choicesDisabled ? 'disabled' : ''}
                      aria-pressed="${isPicked ? 'true' : 'false'}"
                    >
                      <span class="choice-emoji" aria-hidden="true">${c.emoji}</span>
                      <span class="choice-name">${c.label}</span>
                      <span class="choice-hint">Tuş: ${c.key}</span>
                    </button>
                  `;
                })
                .join('')}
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
            <span>Maç #${state.matchCount || 1} • Tur ${state.round}</span>
          </div>
        </div>

        <div class="rps-scoreboard glass-panel">
          <div class="score-side">
            <div class="score-player-head">
              ${renderAvatar(me, 'sm')}
              <div class="score-player-text">
                <div class="score-name-row">
                  <span class="score-name">${escapeHtml(me.nickname)}</span>
                  <span class="you-tag">Sen</span>
                </div>
                <div class="score-pips">${renderPips(me.score, target)}</div>
              </div>
            </div>
            <div class="score-status ${state.myChoice ? 'is-locked' : ''}">
              ${
                state.phase === 'choosing'
                  ? state.myChoice
                    ? 'Seçim yapıldı ✓'
                    : 'Seçim bekliyor'
                  : state.phase === 'countdown'
                    ? 'Hazır ✓'
                    : `${me.score} Puan`
              }
            </div>
          </div>

          <div class="score-center">
            <div class="score-digits">${me.score} - ${opp.score}</div>
            <div class="score-target">İlk ${target} Kazanır</div>
          </div>

          <div class="score-side is-right">
            <div class="score-player-head is-right">
              <div class="score-player-text">
                <div class="score-name-row">
                  <span class="score-name">${escapeHtml(opp.nickname)}</span>
                </div>
                <div class="score-pips">${renderPips(opp.score, target)}</div>
              </div>
              ${renderAvatar(opp, 'sm')}
            </div>
            <div class="score-status ${opp.hasChosen ? 'is-locked' : ''}">
              ${
                state.phase === 'choosing'
                  ? opp.hasChosen
                    ? 'Seçim yapıldı ✓'
                    : 'Düşünüyor...'
                  : state.phase === 'countdown'
                    ? 'Hazır ✓'
                    : `${opp.score} Puan`
              }
            </div>
          </div>
        </div>

        <div class="rps-stage glass-panel">
          <div class="rps-duel-grid">
            <div class="hand-column">
              <div class="hand-orb ${myOrbClass}" aria-hidden="true">${myOrbContent}</div>
              <span class="hand-label">${escapeHtml(myHandLabel)}</span>
            </div>

            <div id="rps-vs-pill" class="vs-pill ${vsClass}">${vsText}</div>

            <div class="hand-column">
              <div class="hand-orb ${oppOrbClass}" aria-hidden="true">${oppOrbContent}</div>
              <span class="hand-label">${escapeHtml(oppHandLabel)}</span>
            </div>
          </div>

          <div class="stage-banner ${bannerClass}" role="status" aria-live="polite">
            <strong id="rps-banner-title">${escapeHtml(bannerTitle)}</strong>
            <span>${escapeHtml(bannerSub)}</span>
          </div>
        </div>

        ${matchEndHtml}
        ${controlsHtml}

        <div class="history-panel glass-panel">
          <h4 class="history-title">Tur Özeti</h4>
          <div class="history-list">${historyHtml}</div>
        </div>
      `;

      container.querySelectorAll('.choice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const choice = btn.getAttribute('data-choice');
          if (!choice || choicesDisabled) return;
          sendAction('choose', { choice });
        });
      });

      const rematchBtn = container.querySelector('#rps-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => {
          requestRematch();
        });
      }

      const hubBtn = container.querySelector('#rps-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => {
          returnToHub();
        });
      }

      if (state.phase === 'countdown') {
        startCountdownTicker(state.countdownMs);
      }
    }

    function handleKeyDown(e) {
      if (!currentState || currentState.phase !== 'choosing' || currentState.myChoice) {
        return;
      }
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === '1') sendAction('choose', { choice: 'rock' });
      if (e.key === '2') sendAction('choose', { choice: 'paper' });
      if (e.key === '3') sendAction('choose', { choice: 'scissors' });
    }

    window.addEventListener('keydown', handleKeyDown);

    return {
      updateState(state) {
        render(state);
      },
      onEvent(event) {
        if (event && event.type === 'rematch_started') {
          stopCountdownTicker();
        }
      },
      destroy() {
        stopCountdownTicker();
        window.removeEventListener('keydown', handleKeyDown);
        container.innerHTML = '';
      },
    };
  }

  window.MiniGames = window.MiniGames || {};
  window.MiniGames.rps = {
    mount: createRpsClient,
  };
})();
