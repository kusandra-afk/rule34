import { lockPageScroll } from '../../../../shared/utils/backgroundPause';
import { icon } from '../../../../shared/utils/icons';
import { escapeHtml } from '../../../../shared/utils/utils';
import { createGameShellElements, renderSyncScreenHtml } from '../../gameShell';
import { closeLobbyModal, createEmoteBar, type OnlineUIState } from './common';
import { renderLobbySetupUI } from './lobbySetup';

export function renderSyncScreen(onlineMgr: any, title: string, subtitle: string, state: OnlineUIState): void {
        closeLobbyModal(state);
        if (onlineMgr.game && onlineMgr.game.card) {
            onlineMgr.game.card.style.display = 'none';
        }

        const { modal, card } = createGameShellElements('puzzle-online-modal', 'pzSyncModalTitle', 'sync');

        card.innerHTML = renderSyncScreenHtml({
            titleId: 'pzSyncModalTitle',
            title,
            subtitle,
            logId: 'puzzle-sync-logs',
            cancelBtnId: 'pzCancelSyncBtn',
        });

        modal.appendChild(card);
        document.body.appendChild(modal);
        lockPageScroll();

        (document.getElementById('pzCancelSyncBtn') as HTMLButtonElement).onclick = () => {
            onlineMgr.leaveRoom({ keepGame: true });
            renderLobbySetupUI(onlineMgr, state);
        };
    }

export function renderOnlineHUD(onlineMgr: any): void {
        const hudContainer = document.getElementById('puzzle-online-hud');
        if (hudContainer) hudContainer.remove();

        const card = onlineMgr.game.card;
        if (!card) return;

        const isRace = onlineMgr.gameMode === 'race';
        const hud = document.createElement('div');
        hud.id = 'puzzle-online-hud';
        hud.className = `pz-hud ${isRace ? 'pz-hud--race' : 'pz-hud--coop'}`;
        hud.setAttribute('role', 'region');
        hud.setAttribute('aria-label', 'Информация об онлайн-игре');

        hud.innerHTML = `
            <div class="pz-hud-top">
                <div class="pz-hud-mode">
                    <span class="pz-hud-mode-icon">${isRace ? '🏁' : '🤝'}</span>
                    <span class="pz-hud-mode-title">${isRace ? 'Гонка на скорость' : 'Совместная сборка'}</span>
                </div>
                <div class="pz-hud-tags">
                    <span class="pz-hud-code" title="Код комнаты">${onlineMgr.roomId}</span>
                    <span class="pz-hud-count" id="pzHudPlayerCount"></span>
                </div>
            </div>
            ${
                isRace
                    ? ''
                    : `
            <div class="pz-hud-progress">
                <div class="pz-hud-progress-head">
                    <span class="pz-hud-progress-label" id="pzCoopStatusText">Собрано всей командой</span>
                    <span class="pz-hud-progress-count" id="pzCoopCount">0 / 0</span>
                    <span class="pz-hud-progress-pct" id="pzCoopPct">0%</span>
                </div>
                <div class="pz-hud-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" id="pzCoopBar">
                    <div class="pz-hud-bar-fill" id="pzCoopBarFill"></div>
                </div>
            </div>`
            }
            <div class="pz-hud-players" id="pzRaceLeaderboardBars"></div>
        `;
        const emoteBar = createEmoteBar(onlineMgr, 'pz-emotes--game');
        emoteBar.setAttribute('aria-label', 'Эмоции во время игры');
        hud.appendChild(emoteBar);

        const leftPanel = card.querySelector('.puzzle-left-panel');
        if (leftPanel) {
            leftPanel.insertBefore(hud, leftPanel.children[1] || null);
        }

        updateOnlineHUD(onlineMgr);
    }

export function updateOnlineHUD(onlineMgr: any): void {
        if (!onlineMgr.inGame || !onlineMgr.roomData) return;

        const players: any[] = Object.values(onlineMgr.roomData.players || {});
        const countEl = document.getElementById('pzHudPlayerCount');
        if (countEl) countEl.textContent = `${players.length}/${onlineMgr.roomData.maxPlayers || 8}`;

        if (onlineMgr.gameMode === 'race') {
            const container = document.getElementById('pzRaceLeaderboardBars');
            if (!container) return;

            // Лидеры сверху: в гонке важен порядок, а не порядок подключения.
            const ranked = [...players].sort((a, b) => {
                if (a.surrendered !== b.surrendered) return a.surrendered ? 1 : -1;
                if (b.won !== a.won) return b.won ? 1 : -1;
                return (b.progressPct || 0) - (a.progressPct || 0);
            });

            container.innerHTML = ranked
                .map((p, i) => {
                    const isMe = p.id === onlineMgr.playerId;
                    const pct = Math.max(0, Math.min(100, p.progressPct || 0));
                    const rank = p.won ? '🏆' : p.surrendered ? '🏳️' : i + 1;
                    return `
                    <div class="pz-hud-player${isMe ? ' is-me' : ''}${i === 0 && !p.surrendered ? ' is-leader' : ''}">
                        <span class="pz-hud-rank">${rank}</span>
                        <div class="pz-hud-player-main">
                            <div class="pz-hud-player-line">
                                <span class="pz-hud-player-name">${escapeHtml(p.name)}${isMe ? ' <small class="gm-you">(Вы)</small>' : ''}</span>
                                <span class="pz-hud-player-pct">${pct}%</span>
                            </div>
                            <div class="pz-hud-bar pz-hud-bar--thin">
                                <div class="pz-hud-bar-fill" style="width:${pct}%"></div>
                            </div>
                        </div>
                    </div>
                `;
                })
                .join('');
        } else if (onlineMgr.gameMode === 'coop') {
            if (!onlineMgr.game) return;
            const progress = onlineMgr.game.getConnectionProgress();
            const pct = Math.max(0, Math.min(100, progress.pct || 0));

            const countEl2 = document.getElementById('pzCoopCount');
            if (countEl2) countEl2.textContent = `${progress.connected} / ${progress.total}`;
            const pctEl = document.getElementById('pzCoopPct');
            if (pctEl) pctEl.textContent = `${pct}%`;
            const fill = document.getElementById('pzCoopBarFill');
            if (fill) fill.style.width = `${pct}%`;
            const bar = document.getElementById('pzCoopBar');
            if (bar) bar.setAttribute('aria-valuenow', String(pct));

            const container = document.getElementById('pzRaceLeaderboardBars');
            if (!container) return;
            const totalPieces = Math.max(1, (onlineMgr.game.cols || 0) * (onlineMgr.game.rows || 0));
            const sorted = [...players].sort((a, b) => (b.placedCount || 0) - (a.placedCount || 0));
            container.innerHTML = sorted
                .map((p) => {
                    const isMe = p.id === onlineMgr.playerId;
                    const placed = Math.max(0, p.placedCount || 0);
                    const share = Math.max(0, Math.min(100, Math.round((placed / totalPieces) * 100)));
                    return `
                    <div class="pz-hud-player${isMe ? ' is-me' : ''}">
                        <span class="pz-hud-rank">${icon('puzzle', { size: 14 })}</span>
                        <div class="pz-hud-player-main">
                            <div class="pz-hud-player-line">
                                <span class="pz-hud-player-name">${escapeHtml(p.name)}${isMe ? ' <small class="gm-you">(Вы)</small>' : ''}</span>
                                <span class="pz-hud-player-pct">${placed}</span>
                            </div>
                            <div class="pz-hud-bar pz-hud-bar--thin">
                                <div class="pz-hud-bar-fill" style="width:${share}%"></div>
                            </div>
                        </div>
                    </div>
                `;
                })
                .join('');
        }
    }
