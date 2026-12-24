(function () {
  'use strict';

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

  function getSymbolSvg(symbol) {
    if (symbol === 'X') {
      return `
        <svg class="xox-mark xox-mark-x" viewBox="0 0 64 64" aria-hidden="true">
          <line x1="15" y1="15" x2="49" y2="49" />
          <line x1="49" y1="15" x2="15" y2="49" />
        </svg>
      `;
    }
    if (symbol === 'O') {
      return `
        <svg class="xox-mark xox-mark-o" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="19" />
        </svg>
      `;
    }
    return '';
  }

  /**
   * 3x3 ızgara üzerinde kazanan 3'lü için SVG çizgi koordinatları (viewBox 0 0 300 300).
   */
  function getWinningLineCoords(line) {
    if (!Array.isArray(line) || line.length !== 3) return null;
    const cellCenter = (idx) => {
      const row = Math.floor(idx / 3);
      const col = idx % 3;
      return {
        x: col * 100 + 50,
        y: row * 100 + 50,
      };
    };
    const start = cellCenter(line[0]);
    const end = cellCenter(line[2]);
    return { x1: start.x, y1: start.y, x2: end.x, y2: end.y };
  }

  function createXoxClient({ container, room, sendAction, requestRematch, returnToHub }) {
    function render(state) {
      const me = state.me || { nickname: 'Sen', symbol: 'X', score: 0 };
      const opp = state.opponent || { nickname: 'Rakip', symbol: 'O', score: 0 };
      const board = Array.isArray(state.board) ? state.board : Array(9).fill(null);
      const winSet = new Set(Array.isArray(state.winningLine) ? state.winningLine : []);

      const isMyTurn = state.phase === 'playing' && state.isMyTurn;
      const isOppTurn = state.phase === 'playing' && !state.isMyTurn;

      let bannerClass = '';
      let bannerTitle = '';
      let bannerSub = '';

      if (state.phase === 'playing') {
        if (isMyTurn) {
          bannerClass = 'is-my-turn';
          bannerTitle = `Sıra Sende (${me.symbol})`;
          bannerSub = 'Hamleni yapmak için boş bir kareye dokun.';
        } else {
          bannerTitle = `Sıra ${opp.nickname} Oyuncusunda (${opp.symbol})`;
          bannerSub = 'Rakibinin hamlesi bekleniyor...';
        }
      } else if (state.phase === 'finished' && state.matchResult) {
        if (state.matchResult.outcome === 'win') {
          bannerClass = 'outcome-win';
          bannerTitle = 'Harika! Bu Maçı Kazandın! 🏆';
          bannerSub = `Üç ${me.symbol} sembolünü hizalayarak galibiyete ulaştın.`;
        } else if (state.matchResult.outcome === 'lose') {
          bannerClass = 'outcome-lose';
          bannerTitle = `${opp.nickname} Maçı Kazandı`;
          bannerSub = 'Hemen rövanş isteyip skoru eşitleyebilirsin!';
        } else {
          bannerClass = 'outcome-draw';
          bannerTitle = 'Maç Berabere Bitti! 🤝';
          bannerSub = 'İki taraf da geçit vermedi — bir el daha?';
        }
      }

      const lineCoords = getWinningLineCoords(state.winningLine);
      const lineOutcomeClass =
        state.matchResult && state.matchResult.outcome === 'win'
          ? 'line-win'
          : 'line-lose';

      const winLineOverlay = lineCoords
        ? `
          <svg class="xox-win-overlay" viewBox="0 0 300 300" aria-hidden="true">
            <line
              class="xox-win-stroke ${lineOutcomeClass}"
              x1="${lineCoords.x1}"
              y1="${lineCoords.y1}"
              x2="${lineCoords.x2}"
              y2="${lineCoords.y2}"
            />
          </svg>
        `
        : '';

      const cellsHtml = board
        .map((cell, idx) => {
          const isWinCell = winSet.has(idx);
          const isLastMove = state.lastMoveIndex === idx;
          const canPlay = isMyTurn && cell === null;
          const cellClasses = [
            'xox-cell',
            cell ? `has-${cell.toLowerCase()}` : '',
            isWinCell ? 'is-win-cell' : '',
            isLastMove ? 'is-last-move' : '',
            canPlay ? 'is-playable' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const rowNum = Math.floor(idx / 3) + 1;
          const colNum = (idx % 3) + 1;
          const ariaState = cell ? `${cell} dolu` : 'boş';

          return `
            <button
              type="button"
              class="${cellClasses}"
              data-index="${idx}"
              ${canPlay ? '' : 'disabled'}
              aria-label="${rowNum}. satır ${colNum}. sütun, ${ariaState}"
            >
              ${getSymbolSvg(cell)}
            </button>
          `;
        })
        .join('');

      let matchEndHtml = '';
      if (state.phase === 'finished' && state.matchResult) {
        const isWin = state.matchResult.outcome === 'win';
        const isDraw = state.matchResult.outcome === 'draw';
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
          <div class="match-end-panel glass-panel ${isWin ? 'is-win' : isDraw ? 'is-draw' : 'is-lose'}">
            <h3 class="match-end-title">
              ${isWin ? '🏆 Tebrikler, Kazandın!' : isDraw ? '🤝 Berabere!' : '💥 Maçı Kaybettin'}
            </h3>
            <p class="match-end-score">
              Oda Skoru: <strong>${escapeHtml(me.nickname)} ${me.score} - ${opp.score} ${escapeHtml(opp.nickname)}</strong>
              ${state.draws > 0 ? ` • ${state.draws} Berabere` : ''}
            </p>
            ${noticeHtml}
            <div class="match-end-actions">
              <button
                type="button"
                id="xox-rematch-btn"
                class="btn btn-primary btn-block"
                ${myReq ? 'disabled' : ''}
              >
                ${myReq ? 'Rakip Bekleniyor...' : 'Tekrar Oyna (Rematch)'}
              </button>
              <button type="button" id="xox-hub-btn" class="btn btn-secondary btn-block">
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        `;
      }

      container.innerHTML = `
        <div class="rps-meta-strip">
          <div class="rps-room-chip">
            <span>ODA</span>
            <code>${escapeHtml(room.code)}</code>
          </div>
          <div class="rps-room-chip">
            <span>XOX • Maç #${state.matchCount || 1}</span>
          </div>
        </div>

        <div class="xox-scoreboard glass-panel">
          <div class="xox-player-card ${isMyTurn ? 'is-active-turn' : ''}">
            ${renderAvatar(me, 'sm')}
            <div class="xox-player-info">
              <div class="score-name-row">
                <span class="score-name">${escapeHtml(me.nickname)}</span>
                <span class="you-tag">Sen</span>
              </div>
              <div class="xox-player-meta">
                <span class="symbol-pill symbol-${me.symbol.toLowerCase()}">${me.symbol}</span>
                <span class="score-status">${isMyTurn ? 'Sıra sende' : `${me.score} Galibiyet`}</span>
              </div>
            </div>
          </div>

          <div class="score-center">
            <div class="score-digits">${me.score} - ${opp.score}</div>
            <div class="score-target">${state.draws > 0 ? `${state.draws} Berabere` : '3x3 Düello'}</div>
          </div>

          <div class="xox-player-card is-right ${isOppTurn ? 'is-active-turn' : ''}">
            <div class="xox-player-info">
              <div class="score-name-row">
                <span class="score-name">${escapeHtml(opp.nickname)}</span>
              </div>
              <div class="xox-player-meta">
                <span class="symbol-pill symbol-${opp.symbol.toLowerCase()}">${opp.symbol}</span>
                <span class="score-status">${isOppTurn ? 'Sıra onda' : `${opp.score} Galibiyet`}</span>
              </div>
            </div>
            ${renderAvatar(opp, 'sm')}
          </div>
        </div>

        <div class="xox-stage glass-panel">
          <div class="stage-banner ${bannerClass}" role="status" aria-live="polite">
            <strong>${escapeHtml(bannerTitle)}</strong>
            <span>${escapeHtml(bannerSub)}</span>
          </div>

          <div class="xox-board-wrap">
            <div class="xox-board" role="grid" aria-label="XOX 3x3 Oyun Tahtası">
              ${cellsHtml}
            </div>
            ${winLineOverlay}
          </div>
        </div>

        ${matchEndHtml}
      `;

      container.querySelectorAll('.xox-cell').forEach((cellBtn) => {
        cellBtn.addEventListener('click', () => {
          const index = Number(cellBtn.getAttribute('data-index'));
          if (!Number.isInteger(index)) return;
          sendAction('move', { index });
        });
      });

      const rematchBtn = container.querySelector('#xox-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => {
          requestRematch();
        });
      }

      const hubBtn = container.querySelector('#xox-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => {
          returnToHub();
        });
      }
    }

    return {
      updateState(state) {
        render(state);
      },
      onEvent() {},
      destroy() {
        container.innerHTML = '';
      },
    };
  }

  window.MiniGames = window.MiniGames || {};
  window.MiniGames.xox = {
    mount: createXoxClient,
  };
})();
