import { lockPageScroll, releasePageScroll } from '../../../../shared/utils/backgroundPause';
import { icon } from '../../../../shared/utils/icons';
import { escapeHtml } from '../../../../shared/utils/utils';

export function renderLeaderboardModal(onlineMgr: any, winData: any): void {
        document.querySelectorAll('#puzzle-online-modal').forEach((el) => el.remove());

        const modal = document.createElement('div');
        modal.id = 'puzzle-online-modal';
        modal.className = 'puzzle-overlay';
        modal.style.cssText = `
            position: fixed; top:0; left:0; width:100vw; height:100dvh;
            background: rgba(8,8,16,0.95); backdrop-filter: blur(12px);
            z-index: 60000; display:flex; align-items:center; justify-content:center; padding:20px;
        `;

        const card = document.createElement('div');
        card.style.cssText = `
            background: linear-gradient(145deg, rgba(25,25,45,0.95), rgba(15,15,30,0.98));
            border: 1px solid ${onlineMgr.gameMode === 'coop' ? 'rgba(56,189,248,0.5)' : 'rgba(16,185,129,0.5)'}; border-radius: 20px;
            width: 100%; max-width: 460px; padding: 24px; color: #fff;
            box-shadow: 0 16px 40px rgba(0,0,0,0.6); display:flex; flex-direction:column; gap:16px; align-items:center; text-align:center;
        `;

        const rawTime = winData?.time !== undefined ? winData.time : 0;
        const timeStr =
            onlineMgr.game && typeof onlineMgr.game.formatTime === 'function'
                ? onlineMgr.game.formatTime(rawTime)
                : '00:00';

        if (onlineMgr.gameMode === 'coop') {
            const players: any[] = Object.values(onlineMgr.roomData?.players || {}).sort(
                (a: any, b: any) => (b.placedCount || 0) - (a.placedCount || 0)
            );
            const totalMoves = players.reduce((acc, p) => acc + (p.moves || 0), 0);

            card.innerHTML = `
                <div class="pz-over-icon">🤝</div>
                <div class="pz-over-title pz-over-title--coop">ОБЩАЯ ПОБЕДА!</div>
                <div class="pz-over-subtitle">Пазл полностью собран всей командой за <b class="pz-over-name">${timeStr}</b>!</div>
                
                <div class="pz-over-moves">Всего сделано ходов: <b>${totalMoves}</b></div>

                <div class="pz-over-contrib-title">Вклад участников:</div>
                <div class="pz-over-list pz-over-list--scroll">
                    ${players
                        .map(
                            (p) => `
                        <div class="pz-over-row">
                            <div class="pz-over-player">
                                <span>👤</span> <span>${escapeHtml(p.name)}</span>
                            </div>
                            <div class="pz-over-progress pz-over-progress--right">
                                Собрано деталей: <span class="pz-over-count">${p.placedCount || 0}</span>
                                <span class="pz-over-subcount">(${p.moves || 0} ходов)</span>
                            </div>
                        </div>
                    `
                        )
                        .join('')}
                </div>

                <div class="pz-over-actions">
                    ${
                        onlineMgr.isHost
                            ? `
                        <button id="pzRematchBtn" class="pz-over-btn pz-over-btn--amber">
                            Реванш — новый пазл
                        </button>
                        <button id="pzReturnToLobbyBtn" class="pz-over-btn pz-over-btn--sky">
                            Вернуться в лобби
                        </button>
                    `
                            : `
                        <div id="pzWaitingForLobbyMsg" class="pz-over-waiting">
                            <div class="puzzle-loader-spinner pz-over-spinner"></div>
                            Ожидание возвращения в лобби...
                        </div>
                    `
                    }
                    <button id="pzFinishOnlineBtn" class="pz-over-btn pz-over-btn--red">
                        Покинуть комнату
                    </button>
                </div>
            `;
        } else {
            const players: any[] = Object.values(onlineMgr.roomData?.players || {}).sort((a: any, b: any) => {
                if (a.surrendered && !b.surrendered) return 1;
                if (!a.surrendered && b.surrendered) return -1;
                return (b.progressPct || 0) - (a.progressPct || 0);
            });
            const winnerName = winData?.winnerName || 'Участник';
            const winnerId = winData?.winnerId || '';
            const winnerSurrendered = winData?.isSurrendered || onlineMgr.roomData?.players[winnerId]?.surrendered;
            const localProgress = onlineMgr.game ? onlineMgr.game.getConnectionProgress().pct : 100;
            const canContinue = onlineMgr.game && !onlineMgr.game.hasWon && localProgress < 100;

            const titleIcon = winnerSurrendered ? '🏳️' : '🏆';
            const titleText = winnerSurrendered ? 'ИГРА ОСТАНОВЛЕНА' : 'ИГРА ЗАВЕРШЕНА!';
            const subtitleText = winnerSurrendered
                ? `Участник <b class="pz-over-name pz-over-name--stopped">${escapeHtml(winnerName)}</b> сдался (использовал автосбор)`
                : `Победитель: <b class="pz-over-name">${escapeHtml(winnerName)}</b> (${timeStr})`;

            card.innerHTML = `
                <div class="pz-over-icon">${titleIcon}</div>
                <div class="pz-over-title ${winnerSurrendered ? 'pz-over-title--stopped' : 'pz-over-title--winner'}">${titleText}</div>
                <div class="pz-over-subtitle">${subtitleText}</div>

                <div class="pz-over-list">
                    ${players
                        .map((p, idx) => {
                            const isWinner = p.id === winnerId;
                            const rowClass =
                                isWinner && !p.surrendered
                                    ? ' pz-over-row--winner'
                                    : p.surrendered
                                    ? ' pz-over-row--surrendered'
                                    : '';
                            const progressClass = p.surrendered
                                ? 'pz-over-progress pz-over-progress--surrendered'
                                : 'pz-over-progress';
                            const progressText = p.surrendered
                                ? 'Сдался ❌'
                                : `${p.progressPct !== undefined && p.progressPct !== null ? p.progressPct : 100}% (${p.moves || 0} ходов)`;
                            return `
                            <div class="pz-over-row${rowClass}">
                                <div class="pz-over-player${p.surrendered ? ' pz-over-player--surrendered' : ''}">
                                    <span>#${idx + 1}</span> <span>${escapeHtml(p.name)} ${p.surrendered ? '🏳️' : ''}</span>
                                </div>
                                <div class="${progressClass}">
                                    ${progressText}
                                </div>
                            </div>
                        `;
                        })
                        .join('')}
                </div>

                <div class="pz-over-actions">
                    ${
                        canContinue
                            ? `
                        <button id="pzContinueAssemblingBtn" class="pz-over-btn pz-over-btn--blue">
                            Продолжить сборку
                        </button>
                    `
                            : ''
                    }
                    ${
                        onlineMgr.isHost
                            ? `
                        <button id="pzRematchBtn" class="pz-over-btn pz-over-btn--amber">
                            Реванш — новый пазл
                        </button>
                        <button id="pzReturnToLobbyBtn" class="pz-over-btn pz-over-btn--green">
                            Вернуться в лобби
                        </button>
                    `
                            : `
                        <div id="pzWaitingForLobbyMsg" class="pz-over-waiting">
                            <div class="puzzle-loader-spinner pz-over-spinner"></div>
                            Ожидание возвращения в лобби...
                        </div>
                    `
                    }
                    <button id="pzFinishOnlineBtn" class="pz-over-btn pz-over-btn--red">
                        Покинуть комнату
                    </button>
                </div>
            `;
        }

        modal.appendChild(card);
        document.body.appendChild(modal);
        lockPageScroll();

        const continueBtn = modal.querySelector('#pzContinueAssemblingBtn') as HTMLButtonElement | null;
        if (continueBtn) {
            continueBtn.onclick = () => {
                modal.remove();
                releasePageScroll();

                const existingBtn = document.getElementById('puzzle-online-show-leaderboard-btn');
                if (existingBtn) existingBtn.remove();

                const floatBtn = document.createElement('button');
                floatBtn.id = 'puzzle-online-show-leaderboard-btn';
                floatBtn.style.cssText = `
                    position: fixed; bottom: 24px; right: 24px; z-index: 50000;
                    background: linear-gradient(135deg, #3b82f6, #2563eb);
                    color: white; font-weight: bold; border: none; border-radius: 50px;
                    padding: 12px 24px; display: flex; align-items: center; gap: 8px;
                    box-shadow: 0 8px 24px rgba(37, 99, 235, 0.4); cursor: pointer;
                    font-size: 0.9rem; transition: transform 0.2s, opacity 0.2s;
                `;
                floatBtn.innerHTML = `${icon('zap', { size: 16 })} <span>Результаты гонки</span>`;
                floatBtn.onmouseover = () => {
                    floatBtn.style.transform = 'translateY(-2px)';
                };
                floatBtn.onmouseout = () => {
                    floatBtn.style.transform = 'translateY(0)';
                };
                floatBtn.onclick = () => {
                    floatBtn.remove();
                    renderLeaderboardModal(onlineMgr, winData);
                };
                document.body.appendChild(floatBtn);
            };
        }

        if (onlineMgr.isHost) {
            const returnBtn = modal.querySelector('#pzReturnToLobbyBtn') as HTMLButtonElement | null;
            if (returnBtn) {
                returnBtn.onclick = () => {
                    onlineMgr.hostReturnToLobby();
                };
            }
            const rematchBtn = modal.querySelector('#pzRematchBtn') as HTMLButtonElement | null;
            if (rematchBtn) {
                rematchBtn.onclick = () => {
                    rematchBtn.disabled = true;
                    onlineMgr.hostRematch();
                };
            }
        }

        const finishBtn = modal.querySelector('#pzFinishOnlineBtn') as HTMLButtonElement | null;
        if (finishBtn) {
            finishBtn.onclick = () => {
                onlineMgr.leaveRoom();
                modal.remove();
                releasePageScroll();
            };
        }
    }
