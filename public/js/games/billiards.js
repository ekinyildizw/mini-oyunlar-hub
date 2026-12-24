(function () {
  'use strict';

  const BALL_COLORS = {
    0: '#f8fafc',
    1: '#facc15',
    2: '#2563eb',
    3: '#ef4444',
    4: '#9333ea',
    5: '#f97316',
    6: '#16a34a',
    7: '#991b1b',
    8: '#0f172a',
    9: '#facc15',
    10: '#2563eb',
    11: '#ef4444',
    12: '#9333ea',
    13: '#f97316',
    14: '#16a34a',
    15: '#991b1b',
  };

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

  function groupLabel(group) {
    if (group === 'solids') return 'Düz (1–7)';
    if (group === 'stripes') return 'Çizgili (9–15)';
    return 'Açık Masa';
  }

  function renderRemainingBallsMini(player) {
    if (!player || !player.group) return '';
    const ids = Array.isArray(player.remainingIds) ? player.remainingIds : [];
    if (ids.length === 0) {
      return '<span class="pool-mini-ball is-eight" title="Hedef: 8 Numara">8</span>';
    }
    return ids
      .map((id) => {
        const isStripe = id >= 9;
        const c = BALL_COLORS[id] || '#fff';
        return `<span class="pool-mini-ball ${isStripe ? 'is-stripe' : ''}" style="--ball-c:${c};">${id}</span>`;
      })
      .join('');
  }

  function createBilliardsClient({ container, room, sendAction, requestRematch, returnToHub }) {
    let currentState = null;
    let aimAngle = 0;
    let aimPower = 0.68;
    let oppAim = { angle: 0, power: 0.6 };
    let isAimDragging = false;
    let handPos = { x: 230, y: 225 };
    let lastAimEmitMs = 0;

    let replayAnimId = null;
    let displayBalls = [];
    let isReplaying = false;

    function stopReplay() {
      if (replayAnimId) {
        cancelAnimationFrame(replayAnimId);
        replayAnimId = null;
      }
      isReplaying = false;
    }

    function getCanvasCoords(canvas, clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * 900,
        y: ((clientY - rect.top) / rect.height) * 450,
      };
    }

    function isHandSpotValid(x, y) {
      if (!currentState) return false;
      const { width, height, rail, ballR } = currentState.table;
      if (
        x < rail + ballR + 2 ||
        x > width - rail - ballR - 2 ||
        y < rail + ballR + 2 ||
        y > height - rail - ballR - 2
      ) {
        return false;
      }
      for (const b of currentState.balls) {
        if (b.potted || b.id === 0) continue;
        if (Math.hypot(b.x - x, b.y - y) < ballR * 2 + 2) return false;
      }
      return true;
    }

    function drawBall(ctx, id, x, y, r) {
      const isStripe = id >= 9 && id <= 15;
      const color = BALL_COLORS[id] || '#ffffff';

      ctx.save();
      ctx.beginPath();
      ctx.arc(x + 2, y + 3, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = isStripe ? '#f8fafc' : color;
      ctx.fill();

      if (isStripe) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = color;
        ctx.fillRect(x - r, y - r * 0.52, r * 2, r * 1.04);
        ctx.restore();
      }

      if (id !== 0) {
        ctx.beginPath();
        ctx.arc(x, y, r * 0.48, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.font = `800 ${Math.round(r * 0.72)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(id), x, y + 0.5);
      }

      const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 1, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.45)');
      grad.addColorStop(0.55, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    function drawTable() {
      const canvas = container.querySelector('#pool-canvas');
      if (!canvas || !currentState) return;
      const ctx = canvas.getContext('2d');
      const { width, height, rail, ballR, pockets } = currentState.table;

      ctx.clearRect(0, 0, width, height);

      // Dış çerçeve
      ctx.fillStyle = '#1b2434';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, width - 4, height - 4);

      // Çuha
      const feltGrad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        40,
        width / 2,
        height / 2,
        width * 0.62
      );
      feltGrad.addColorStop(0, '#0f5146');
      feltGrad.addColorStop(1, '#08322c');
      ctx.fillStyle = feltGrad;
      ctx.fillRect(rail, rail, width - rail * 2, height - rail * 2);

      // Açılış çizgisi ve orta nokta
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(230, rail);
      ctx.lineTo(230, height - rail);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(640, height / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 5;
      ctx.strokeRect(rail, rail, width - rail * 2, height - rail * 2);

      // 6 Cep
      for (const p of pockets) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
        ctx.fillStyle = '#060a10';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.stroke();
      }

      const ballsToRender = isReplaying ? displayBalls : currentState.balls;
      for (const b of ballsToRender) {
        if (b.potted) continue;
        if (currentState.phase === 'ball_in_hand' && currentState.isMyTurn && b.id === 0) {
          continue;
        }
        drawBall(ctx, b.id, b.x, b.y, ballR);
      }

      // El topu (ball-in-hand) sürükle-bırak önizlemesi
      if (currentState.phase === 'ball_in_hand' && currentState.isMyTurn) {
        const valid = isHandSpotValid(handPos.x, handPos.y);
        drawBall(ctx, 0, handPos.x, handPos.y, ballR);
        ctx.beginPath();
        ctx.arc(handPos.x, handPos.y, ballR + 7, 0, Math.PI * 2);
        ctx.strokeStyle = valid ? '#34d399' : '#fb7185';
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Nişan çizgisi + hedef top yön oku + istaka
      if (currentState.phase === 'aiming' && !isReplaying) {
        const cue = ballsToRender.find((b) => b.id === 0 && !b.potted);
        if (cue) {
          const activeAngle = currentState.isMyTurn ? aimAngle : oppAim.angle;
          const activePower = currentState.isMyTurn ? aimPower : oppAim.power;

          const dx = Math.cos(activeAngle);
          const dy = Math.sin(activeAngle);
          let maxLen = 580;
          let hitTargetBall = null;

          if (dx > 0.0001) maxLen = Math.min(maxLen, (width - rail - ballR - cue.x) / dx);
          if (dx < -0.0001) maxLen = Math.min(maxLen, (rail + ballR - cue.x) / dx);
          if (dy > 0.0001) maxLen = Math.min(maxLen, (height - rail - ballR - cue.y) / dy);
          if (dy < -0.0001) maxLen = Math.min(maxLen, (rail + ballR - cue.y) / dy);

          for (const b of ballsToRender) {
            if (b.potted || b.id === 0) continue;
            const ocx = b.x - cue.x;
            const ocy = b.y - cue.y;
            const proj = ocx * dx + ocy * dy;
            if (proj <= 0) continue;
            const perpSq = ocx * ocx + ocy * ocy - proj * proj;
            const radSum = ballR * 2;
            if (perpSq < radSum * radSum) {
              const hitDist = proj - Math.sqrt(radSum * radSum - perpSq);
              if (hitDist > 0 && hitDist < maxLen) {
                maxLen = hitDist;
                hitTargetBall = b;
              }
            }
          }

          const endX = cue.x + dx * maxLen;
          const endY = cue.y + dy * maxLen;

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cue.x, cue.y);
          ctx.lineTo(endX, endY);
          ctx.strokeStyle = currentState.isMyTurn
            ? 'rgba(56, 189, 248, 0.78)'
            : 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 6]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Hayalet top
          ctx.beginPath();
          ctx.arc(endX, endY, ballR, 0, Math.PI * 2);
          ctx.strokeStyle = currentState.isMyTurn
            ? 'rgba(56, 189, 248, 0.6)'
            : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Hedef topun gideceği kısa yön çizgisi
          if (hitTargetBall && currentState.isMyTurn) {
            const tx = hitTargetBall.x - endX;
            const ty = hitTargetBall.y - endY;
            const tLen = Math.hypot(tx, ty) || 1;
            ctx.beginPath();
            ctx.moveTo(hitTargetBall.x, hitTargetBall.y);
            ctx.lineTo(
              hitTargetBall.x + (tx / tLen) * 74,
              hitTargetBall.y + (ty / tLen) * 74
            );
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }

          // İstaka çizimi
          const pullback = 16 + activePower * 46;
          const cueLen = 210;
          const tipX = cue.x - dx * pullback;
          const tipY = cue.y - dy * pullback;
          const buttX = cue.x - dx * (pullback + cueLen);
          const buttY = cue.y - dy * (pullback + cueLen);

          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(buttX, buttY);
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#d97706';
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(cue.x - dx * (pullback + 12), cue.y - dy * (pullback + 12));
          ctx.lineWidth = 7;
          ctx.strokeStyle = '#38bdf8';
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    function playReplay(frames, durationMs) {
      stopReplay();
      if (!Array.isArray(frames) || frames.length === 0) return;

      isReplaying = true;
      const startTime = performance.now();
      const totalDuration = Math.max(250, durationMs || 1200);

      const stepFrame = (now) => {
        const progress = Math.min(1, (now - startTime) / totalDuration);
        const exactIdx = progress * (frames.length - 1);
        const idxA = Math.floor(exactIdx);
        const idxB = Math.min(frames.length - 1, idxA + 1);
        const t = exactIdx - idxA;

        const mapA = new Map(frames[idxA].map(([id, x, y]) => [id, { x, y }]));
        const mapB = new Map(frames[idxB].map(([id, x, y]) => [id, { x, y }]));

        const nextBalls = [];
        for (const [id, posA] of mapA.entries()) {
          const posB = mapB.get(id);
          if (posB) {
            nextBalls.push({
              id,
              x: posA.x + (posB.x - posA.x) * t,
              y: posA.y + (posB.y - posA.y) * t,
              potted: false,
            });
          } else {
            nextBalls.push({ id, x: posA.x, y: posA.y, potted: false });
          }
        }

        displayBalls = nextBalls;
        drawTable();

        if (progress < 1 && isReplaying) {
          replayAnimId = requestAnimationFrame(stepFrame);
        } else {
          isReplaying = false;
          replayAnimId = null;
          drawTable();
        }
      };

      replayAnimId = requestAnimationFrame(stepFrame);
    }

    function emitAimThrottled() {
      const now = Date.now();
      if (now - lastAimEmitMs < 65) return;
      lastAimEmitMs = now;
      sendAction('aim', { angle: aimAngle, power: aimPower });
    }

    function render(state) {
      const prevPhase = currentState ? currentState.phase : null;
      currentState = state;

      if (state.phase === 'ball_in_hand' && prevPhase !== 'ball_in_hand') {
        const cue = state.balls.find((b) => b.id === 0);
        handPos = cue ? { x: cue.x, y: cue.y } : { x: 230, y: 225 };
      }

      const me = state.me || { nickname: 'Sen', score: 0, group: null, remaining: 7, remainingIds: [] };
      const opp = state.opponent || { nickname: 'Rakip', score: 0, group: null, remaining: 7, remainingIds: [] };

      const isMyTurn = state.isMyTurn;
      const isOppTurn =
        (state.phase === 'aiming' || state.phase === 'ball_in_hand') && !isMyTurn;

      let matchEndHtml = '';
      if (state.phase === 'finished' && state.matchResult) {
        const isWin = state.matchResult.outcome === 'win';
        const myReq = state.rematch && state.rematch.myRequested;
        const oppReq = state.rematch && state.rematch.opponentRequested;

        let noticeHtml = '';
        if (oppReq && !myReq) {
          noticeHtml = `<div class="rematch-notice">🔥 ${escapeHtml(opp.nickname)} tekrar oynamak istiyor!</div>`;
        } else if (myReq && !oppReq) {
          noticeHtml = `<div class="rematch-notice">⏳ ${escapeHtml(opp.nickname)} onayı bekleniyor...</div>`;
        }

        matchEndHtml = `
          <div class="match-end-panel glass-panel ${isWin ? 'is-win' : 'is-lose'}">
            <h3 class="match-end-title">
              ${isWin ? '🏆 Tebrikler, Masayı Temizledin!' : '💥 Maçı Kaybettin'}
            </h3>
            <p class="match-end-score">
              ${escapeHtml(state.lastShotMessage)} • Oda Skoru: <strong>${me.score} - ${opp.score}</strong>
            </p>
            ${noticeHtml}
            <div class="match-end-actions">
              <button
                type="button"
                id="pool-rematch-btn"
                class="btn btn-primary btn-block"
                ${myReq ? 'disabled' : ''}
              >
                ${myReq ? 'Rakip Bekleniyor...' : 'Tekrar Oyna (Rematch)'}
              </button>
              <button type="button" id="pool-hub-btn" class="btn btn-secondary btn-block">
                Oyun Merkezine Dön
              </button>
            </div>
          </div>
        `;
      }

      let controlsHtml = '';
      if (state.phase === 'aiming' && isMyTurn) {
        const pct = Math.round(aimPower * 100);
        controlsHtml = `
          <div class="pool-controls glass-panel">
            <div class="pool-power-wrap">
              <div class="pool-power-head">
                <span class="small-text muted-text">Masada sürükleyerek nişan al • Vuruş Şiddeti</span>
                <strong id="pool-power-label">%${pct}</strong>
              </div>
              <input
                type="range"
                id="pool-power-slider"
                class="pool-power-slider"
                min="12"
                max="100"
                value="${pct}"
                aria-label="Vuruş Gücü"
              />
            </div>
            <div class="pool-action-btns">
              <button type="button" id="pool-nudge-left" class="btn btn-secondary btn-sm" title="İnce ayar sol">↺</button>
              <button type="button" id="pool-nudge-right" class="btn btn-secondary btn-sm" title="İnce ayar sağ">↻</button>
              <button type="button" id="pool-shoot-btn" class="btn btn-primary btn-lg pool-shoot-btn">
                Vur! 🎱
              </button>
            </div>
          </div>
        `;
      } else if (state.phase === 'ball_in_hand' && isMyTurn) {
        controlsHtml = `
          <div class="pool-controls glass-panel">
            <span class="small-text muted-text">
              <strong>El Topu (Ball-in-Hand)!</strong> Beyaz topu masada istediğin uygun noktaya sürükleyip bırak.
            </span>
            <button type="button" id="pool-place-btn" class="btn btn-primary btn-lg">
              Topu Koy ✓
            </button>
          </div>
        `;
      } else if (state.phase !== 'finished') {
        controlsHtml = `
          <div class="pool-controls glass-panel pool-wait-bar">
            <span class="small-text muted-text">
              ${
                state.phase === 'shooting'
                  ? '🎱 Toplar hareket ediyor...'
                  : `${escapeHtml(opp.nickname)} nişan alıyor...`
              }
            </span>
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
            <span>🎱 8-Top Bilardo • Maç #${state.matchCount || 1}</span>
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
                <span class="pool-group-pill">${groupLabel(me.group)}</span>
              </div>
              <div class="pool-mini-rack">${renderRemainingBallsMini(me)}</div>
            </div>
          </div>

          <div class="score-center">
            <div class="score-digits">${me.score} - ${opp.score}</div>
            <div class="score-target">8-Top</div>
          </div>

          <div class="xox-player-card is-right ${isOppTurn ? 'is-active-turn' : ''}">
            <div class="xox-player-info">
              <div class="score-name-row">
                <span class="score-name">${escapeHtml(opp.nickname)}</span>
              </div>
              <div class="xox-player-meta">
                <span class="pool-group-pill">${groupLabel(opp.group)}</span>
              </div>
              <div class="pool-mini-rack is-right">${renderRemainingBallsMini(opp)}</div>
            </div>
            ${renderAvatar(opp, 'sm')}
          </div>
        </div>

        <div class="pool-table-shell glass-panel">
          <div class="pool-status-line">${escapeHtml(state.lastShotMessage)}</div>
          <div class="pool-canvas-wrap">
            <canvas id="pool-canvas" width="900" height="450" aria-label="8-Top Bilardo Masası"></canvas>
          </div>
        </div>

        ${controlsHtml}
        ${matchEndHtml}
      `;

      const canvas = container.querySelector('#pool-canvas');
      if (canvas) {
        const updatePointer = (clientX, clientY) => {
          if (!currentState || !currentState.isMyTurn) return;
          const pt = getCanvasCoords(canvas, clientX, clientY);

          if (currentState.phase === 'ball_in_hand') {
            handPos = {
              x: Math.max(48, Math.min(852, pt.x)),
              y: Math.max(48, Math.min(402, pt.y)),
            };
            drawTable();
            return;
          }

          if (currentState.phase === 'aiming') {
            const cue = currentState.balls.find((b) => b.id === 0 && !b.potted);
            if (!cue) return;
            aimAngle = Math.atan2(pt.y - cue.y, pt.x - cue.x);
            drawTable();
            emitAimThrottled();
          }
        };

        canvas.addEventListener('pointerdown', (e) => {
          if (!currentState || !currentState.isMyTurn) return;
          isAimDragging = true;
          canvas.setPointerCapture(e.pointerId);
          updatePointer(e.clientX, e.clientY);
        });

        canvas.addEventListener('pointermove', (e) => {
          if (!isAimDragging) return;
          updatePointer(e.clientX, e.clientY);
        });

        canvas.addEventListener('pointerup', () => {
          isAimDragging = false;
        });

        canvas.addEventListener('pointercancel', () => {
          isAimDragging = false;
        });
      }

      const slider = container.querySelector('#pool-power-slider');
      const powerLabel = container.querySelector('#pool-power-label');
      if (slider) {
        slider.addEventListener('input', () => {
          aimPower = Number(slider.value) / 100;
          if (powerLabel) powerLabel.textContent = `%${slider.value}`;
          drawTable();
          emitAimThrottled();
        });
      }

      const nudgeLeft = container.querySelector('#pool-nudge-left');
      const nudgeRight = container.querySelector('#pool-nudge-right');
      if (nudgeLeft) {
        nudgeLeft.addEventListener('click', () => {
          aimAngle -= 0.015;
          drawTable();
          emitAimThrottled();
        });
      }
      if (nudgeRight) {
        nudgeRight.addEventListener('click', () => {
          aimAngle += 0.015;
          drawTable();
          emitAimThrottled();
        });
      }

      const shootBtn = container.querySelector('#pool-shoot-btn');
      if (shootBtn) {
        shootBtn.addEventListener('click', () => {
          shootBtn.disabled = true;
          sendAction('shoot', { angle: aimAngle, power: aimPower });
        });
      }

      const placeBtn = container.querySelector('#pool-place-btn');
      if (placeBtn) {
        placeBtn.addEventListener('click', () => {
          sendAction('place_cue', { x: handPos.x, y: handPos.y });
        });
      }

      const rematchBtn = container.querySelector('#pool-rematch-btn');
      if (rematchBtn) {
        rematchBtn.addEventListener('click', () => requestRematch());
      }

      const hubBtn = container.querySelector('#pool-hub-btn');
      if (hubBtn) {
        hubBtn.addEventListener('click', () => returnToHub());
      }

      drawTable();
    }

    return {
      updateState(state) {
        render(state);
      },
      onEvent(event) {
        if (!event) return;
        if (event.type === 'opponent_aim' && event.data) {
          oppAim = {
            angle: Number(event.data.angle) || 0,
            power: Number(event.data.power) || 0.6,
          };
          drawTable();
        } else if (event.type === 'shot_replay' && event.data) {
          playReplay(event.data.frames, event.data.durationMs);
        }
      },
      destroy() {
        stopReplay();
        container.innerHTML = '';
      },
    };
  }

  window.MiniGames = window.MiniGames || {};
  window.MiniGames.billiards = {
    mount: createBilliardsClient,
  };
})();
