import { lockPageScroll } from '../../../../shared/utils/backgroundPause';
import { icon } from '../../../../shared/utils/icons';
import { hasCustomTurnConfigured } from '../../../../shared/config/networkConfig';
import { makeCustomDropdown } from '../../../../shared/ui/customDropdown';
import { loadRoomSession, clearRoomSession } from '../session';
import { copyText } from '../../../../shared/utils/clipboard';
import { openGameChoiceModal, startPuzzleGame } from '../../gameLaunchers';
import { mountRoomDirectory, type ListedRoom } from '../../roomDirectory';
import { consumePendingRoomJoin } from '../../pendingRoomJoin';
import { createGameShellElements, renderSetupScreenHtml } from '../../gameShell';
import { closeLobbyModal, showToast, type OnlineUIState } from './common';

export function renderLobbySetupUI(onlineMgr: any, state: OnlineUIState): void {
        closeLobbyModal(state);
        if (onlineMgr.game && onlineMgr.game.card) {
            onlineMgr.game.card.style.display = 'none';
        }

        const { modal, card } = createGameShellElements('puzzle-online-modal', 'pzSetupModalTitle', 'setup');

        const hasTurnKey = hasCustomTurnConfigured();

        // Комната из прошлой сессии вкладки: после случайной перезагрузки
        // (или возврата на страницу) предлагаем вернуться одним нажатием.
        const savedSession = loadRoomSession();
        const rejoinBanner = savedSession
            ? `
            <div class="gm-rejoin">
                <div class="gm-rejoin-text">
                    <span class="gm-rejoin-icon" aria-hidden="true">${icon('refresh', { size: 18 })}</span>
                    <div>
                        <b>Есть незакрытая комната ${savedSession.roomId}</b>
                        <small>${
                            savedSession.isHost
                                ? 'Вы были организатором — комната переоткроется с тем же кодом.'
                                : 'Вы были участником — можно вернуться в лобби.'
                        }</small>
                    </div>
                </div>
                <div class="gm-rejoin-actions">
                    <button type="button" class="game-btn-primary gm-rejoin-btn" id="pzRejoinBtn">
                        ${icon('arrowRight', { size: 16 })} Продолжить
                    </button>
                    <button type="button" class="gm-rejoin-dismiss" id="pzRejoinDismiss" title="Забыть комнату" aria-label="Забыть комнату">
                        ${icon('x', { size: 16 })}
                    </button>
                </div>
            </div>
        `
            : '';

        const puzzleModeSwitchesHtml = `
            <div class="gm-switch-row" role="group" aria-label="Стиль игры">
                <button type="button" id="pzModeRaceBtn" class="gm-switch active" aria-pressed="true">
                    <span class="gm-switch-icon" aria-hidden="true">${icon('zap', { size: 16 })}</span>
                    <span class="gm-switch-text">
                        <b>Гонка</b>
                        <small>Кто соберёт первым</small>
                    </span>
                </button>
                <button type="button" id="pzModeCoopBtn" class="gm-switch" aria-pressed="false">
                    <span class="gm-switch-icon" aria-hidden="true">${icon('users', { size: 16 })}</span>
                    <span class="gm-switch-text">
                        <b>Вместе</b>
                        <small>Один пазл на всех</small>
                    </span>
                </button>
            </div>
        `;

        card.innerHTML = renderSetupScreenHtml({
            titleId: 'pzSetupModalTitle',
            subtitle: 'Создайте комнату или войдите по коду',
            closeBtnId: 'pzSetupCloseBtn',
            nickInputId: 'pzNickInput',
            playerName: onlineMgr.playerName,
            hasTurnKey,
            rejoinBannerHtml: rejoinBanner,
            joinCodeInputId: 'pzJoinCodeInput',
            joinPasswordInputId: 'pzJoinPasswordInput',
            joinBtnId: 'pzJoinRoomBtn',
            createDesc: 'Выберите стиль игры — код комнаты появится сразу.',
            createExtraHtml: puzzleModeSwitchesHtml,
            createPasswordInputId: 'pzCreatePasswordInput',
            createBtnId: 'pzCreateRoomBtn',
            backBtnId: 'pzBackMenuBtn',
            roomDirectoryId: 'pzRoomDirectory',
        });

        modal.appendChild(card);
        document.body.appendChild(modal);
        lockPageScroll();

        let selectedMode: 'race' | 'coop' = 'race';

        const nickInput = document.getElementById('pzNickInput') as HTMLInputElement;
        nickInput.oninput = () => {
            onlineMgr.setPlayerName(nickInput.value);
        };

        const rejoinBtn = document.getElementById('pzRejoinBtn');
        if (rejoinBtn) {
            rejoinBtn.onclick = () => {
                closeLobbyModal(state);
                onlineMgr.restoreSession();
            };
        }
        const rejoinDismiss = document.getElementById('pzRejoinDismiss');
        if (rejoinDismiss) {
            rejoinDismiss.onclick = () => {
                clearRoomSession();
                renderLobbySetupUI(onlineMgr, state);
            };
        }

        const modeRaceBtn = document.getElementById('pzModeRaceBtn')!;
        const modeCoopBtn = document.getElementById('pzModeCoopBtn')!;

        modeRaceBtn.onclick = () => {
            selectedMode = 'race';
            modeRaceBtn.classList.add('active');
            modeCoopBtn.classList.remove('active');
            modeRaceBtn.setAttribute('aria-pressed', 'true');
            modeCoopBtn.setAttribute('aria-pressed', 'false');
        };

        modeCoopBtn.onclick = () => {
            selectedMode = 'coop';
            modeCoopBtn.classList.add('active');
            modeRaceBtn.classList.remove('active');
            modeCoopBtn.setAttribute('aria-pressed', 'true');
            modeRaceBtn.setAttribute('aria-pressed', 'false');
        };

        const closeSetup = () => {
            closeLobbyModal(state);
            if (onlineMgr.game) {
                onlineMgr.game.destroy();
            }
        };

        state.escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeSetup();
            }
        };
        document.addEventListener('keydown', state.escHandler);

        modal.onclick = (e: MouseEvent) => {
            if (e.target === modal) closeSetup();
        };

        const goBackToMenu = () => {
            closeLobbyModal(state);
            if (onlineMgr.game) {
                onlineMgr.game.destroy();
            }
            startPuzzleGame();
        };

        (document.getElementById('pzBackMenuBtn') as HTMLButtonElement).onclick = goBackToMenu;
        (document.getElementById('pzSetupCloseBtn') as HTMLButtonElement).onclick = closeSetup;

        const turnNoticeBtn = card.querySelector<HTMLButtonElement>('[data-action="open-turn-settings"]');
        if (turnNoticeBtn) {
            turnNoticeBtn.onclick = () => {
                closeSetup();
                void openGameChoiceModal(undefined, undefined, { openTurnSettings: true });
            };
        }

        const createBtn = document.getElementById('pzCreateRoomBtn') as HTMLButtonElement;
        createBtn.onclick = () => {
            createBtn.disabled = true;
            const password = (document.getElementById('pzCreatePasswordInput') as HTMLInputElement).value;
            onlineMgr.createRoom({ mode: selectedMode, targetPieces: 36, maxPlayers: 8, password });
        };

        (document.getElementById('pzJoinRoomBtn') as HTMLButtonElement).onclick = () => {
            const code = (document.getElementById('pzJoinCodeInput') as HTMLInputElement).value.trim();
            const password = (document.getElementById('pzJoinPasswordInput') as HTMLInputElement).value;
            if (!code) {
                showToast('Введите код комнаты!', 'danger');
                return;
            }
            onlineMgr.joinRoom(code, password);
        };

        // Enter в поле кода сразу отправляет форму — так не нужно тянуться к
        // кнопке мышью.
        const joinCodeInput = document.getElementById('pzJoinCodeInput') as HTMLInputElement;
        joinCodeInput.onkeydown = (e: KeyboardEvent) => {
            if (e.key === 'Enter') (document.getElementById('pzJoinRoomBtn') as HTMLButtonElement).click();
        };

        const roomDirectory = card.querySelector<HTMLElement>('#pzRoomDirectory');
        const joinListedRoom = (id: string, hasPassword: boolean) => {
            const codeInput = card.querySelector<HTMLInputElement>('#pzJoinCodeInput');
            const passwordInput = card.querySelector<HTMLInputElement>('#pzJoinPasswordInput');
            const joinButton = card.querySelector<HTMLButtonElement>('#pzJoinRoomBtn');
            if (!codeInput || !passwordInput || !joinButton) return;
            codeInput.value = id;
            passwordInput.value = '';
            if (hasPassword) passwordInput.focus();
            else joinButton.click();
        };
        if (roomDirectory) {
            state.roomDirectoryCleanup = mountRoomDirectory(
                roomDirectory,
                'puzzle',
                (room: ListedRoom) => {
                    joinListedRoom(room.id, room.hasPassword);
                },
            );
        }
        const pendingJoin = consumePendingRoomJoin('puzzle');
        if (pendingJoin) joinListedRoom(pendingJoin.id, pendingJoin.hasPassword);
    }

export function updateHostPiecesDropdown(onlineMgr: any): void {
        const piecesSelect = document.getElementById('pzPiecesSelect') as HTMLSelectElement | null;
        if (!piecesSelect) return;
        const baseTargets = [16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 324, 400];
        const diffs: Array<{ target: number; exactPieces: number; c: number; r: number }> = [];
        const seenSizes = new Set<string>();
        baseTargets.forEach((target) => {
            const { cols: c, rows: r } = onlineMgr.game.calculateGrid(target, onlineMgr.game.aspectRatio || 1.0);
            const exactPieces = c * r;
            const sizeKey = `${c}x${r}`;
            if (!seenSizes.has(sizeKey)) {
                seenSizes.add(sizeKey);
                diffs.push({ target, exactPieces, c, r });
            }
        });
        const defaultTarget = onlineMgr.roomData.targetPieces || 36;
        const selectedDiff = diffs.find((d) => d.target === defaultTarget) || diffs.find((d) => d.target >= 36) || diffs[2];
        if (selectedDiff) {
            onlineMgr.roomData.targetPieces = selectedDiff.target;
        }
        piecesSelect.innerHTML = diffs
            .map(
                (d) =>
                    `<option value="${d.target}" ${d.target === selectedDiff?.target ? 'selected' : ''}>${d.exactPieces} деталей (${d.c}x${d.r})</option>`
            )
            .join('');
    }
