import { getLoadMorePostsForPuzzle } from '../../../../shared/state/puzzleState';
import {
    filterEligiblePuzzlePosts,
    getPuzzleGalleryPosts,
    pickRandomPuzzlePost,
    recordRecentPuzzleId,
} from '../puzzleGalleryPool';
import { lockPageScroll } from '../../../../shared/utils/backgroundPause';
import { icon } from '../../../../shared/utils/icons';
import { makeCustomDropdown } from '../../../../shared/ui/customDropdown';
import { fetchPostById } from '../../../../shared/services/api';
import { copyText } from '../../../../shared/utils/clipboard';
import { createGameShellElements, renderLobbyScreenHtml, renderPlayersListHtml } from '../../gameShell';
import {
    closeLobbyModal,
    createEmoteBar,
    resolveOnlinePostImageUrl,
    showToast,
    toMinimalPost,
    type OnlineUIState,
} from './common';
import { renderLobbySetupUI, updateHostPiecesDropdown } from './lobbySetup';

export function renderLobbyUI(onlineMgr: any, state: OnlineUIState): void {
        const gallery = onlineMgr.game ? onlineMgr.game.gallery : null;
        closeLobbyModal(state);
        if (onlineMgr.game && onlineMgr.game.card) {
            onlineMgr.game.card.style.display = 'none';
        }

        const { modal, card } = createGameShellElements('puzzle-online-modal', 'pzLobbyModalTitle', 'lobby');

        const previewUrl =
            onlineMgr.roomData?.postUrl ||
            resolveOnlinePostImageUrl(onlineMgr.roomData?.post) ||
            resolveOnlinePostImageUrl(onlineMgr.game?.post);

        const currentPost = onlineMgr.roomData?.post || onlineMgr.game?.post || null;
        const currentPostId = currentPost ? currentPost.id : '';

        const calcGrid = (target: number, aspect: number) => {
            if (onlineMgr.game && typeof onlineMgr.game.calculateGrid === 'function') {
                return onlineMgr.game.calculateGrid(target, aspect);
            }
            const r = Math.max(2, Math.round(Math.sqrt(target / (aspect || 1))));
            const c = Math.max(2, Math.round(r * (aspect || 1)));
            return { cols: c, rows: r };
        };

        const baseTargets = [16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 324, 400];
        const diffs: Array<{ target: number; exactPieces: number; c: number; r: number }> = [];
        const seenSizes = new Set<string>();
        baseTargets.forEach((target) => {
            const { cols: c, rows: r } = calcGrid(target, onlineMgr.game?.aspectRatio || 1.0);
            const exactPieces = c * r;
            const sizeKey = `${c}x${r}`;
            if (!seenSizes.has(sizeKey)) {
                seenSizes.add(sizeKey);
                diffs.push({ target, exactPieces, c, r });
            }
        });

        const defaultTarget = onlineMgr.roomData?.targetPieces || onlineMgr.game?.targetPieces || 36;
        const selectedDiff = diffs.find((d) => d.target === defaultTarget) || diffs.find((d) => d.target >= 36) || diffs[2];
        const optionsHtml = diffs
            .map(
                (d) =>
                    `<option value="${d.target}" ${selectedDiff && d.target === selectedDiff.target ? 'selected' : ''}>${d.exactPieces} деталей (${d.c}x${d.r})</option>`
            )
            .join('');

        const modeLabel = onlineMgr.roomData?.mode === 'coop' ? 'Совместный сбор' : 'Гонка на скорость';
        const maxPlayers = onlineMgr.roomData?.maxPlayers || 8;

        const puzzleImageSlotHtml = `
            <div class="gm-card">
                <div class="gm-card-head">
                    <span class="gm-label">${icon('image', { size: 14 })} Пазл в комнате</span>
                    <div class="gm-head-tools">
                        <button type="button" id="pzPuzzleIdPill" class="pz-id-pill${currentPostId ? '' : ' pz-id-pill--empty'}" title="Кликните, чтобы скопировать ID">ID ${currentPostId}</button>
                        ${
                            onlineMgr.isHost
                                ? `
                            <button type="button" id="pzSkipPuzzleBtn" class="pz-mini-btn">
                                ${icon('refresh', { size: 13 })} <span>Другой пазл</span>
                            </button>
                        `
                                : `
                            <span id="pzPiecesInfoText" class="gm-chip">${onlineMgr.roomData?.targetPieces || 36} деталей</span>
                        `
                        }
                    </div>
                </div>
                <div id="pzPreviewImg" class="pz-preview" style="background-image: url('${previewUrl}');"></div>
                ${
                    onlineMgr.isHost
                        ? `
                    <div class="pz-tools">
                        <div class="pz-field">
                            <label class="pz-field-label" for="pzPiecesSelect">Детали пазла</label>
                            <select id="pzPiecesSelect" class="game-input pz-select">
                                ${optionsHtml}
                            </select>
                        </div>
                        <div class="pz-field">
                            <label class="pz-field-label" for="pzHostIdInput">Заменить по ID</label>
                            <div class="pz-id-row">
                                <input type="text" id="pzHostIdInput" class="game-input" placeholder="ID поста" inputmode="numeric" />
                                <button type="button" id="pzHostIdLoadBtn" class="pz-mini-btn pz-mini-btn--solid">Найти</button>
                            </div>
                        </div>
                    </div>
                `
                        : ''
                }
            </div>
        `;

        const footerPrimaryHtml = onlineMgr.isHost
            ? `<button type="button" id="pzStartGameBtn" class="game-btn-primary game-start-btn gm-start">${icon('sparkles', { size: 16 })} Начать игру</button>`
            : `<button type="button" id="pzReadyBtn" class="game-btn-primary gm-start pz-ready-btn" aria-pressed="false">${icon('check', { size: 16 })} Я готов</button>`;

        card.innerHTML = renderLobbyScreenHtml({
            titleId: 'pzLobbyModalTitle',
            isHost: !!onlineMgr.isHost,
            subtitle: modeLabel,
            iconHtml: icon('puzzle', { size: 22 }),
            closeBtnId: 'pzOnlineCloseBtn',
            roomId: onlineMgr.roomId,
            copyCodeBtnId: 'pzCopyCodeBtn',
            mainSlotHtml: puzzleImageSlotHtml,
            playerCountId: 'pzPlayerCount',
            maxPlayers,
            playersBadgeText: modeLabel,
            playerListId: 'pzPlayerList',
            logId: 'puzzle-sync-logs',
            leaveBtnId: 'pzLeaveRoomBtn',
            footerPrimaryHtml,
        });

        modal.appendChild(card);
        document.body.appendChild(modal);
        lockPageScroll();

        const handleLeaveToSetup = () => {
            onlineMgr.leaveRoom({ keepGame: true });
            renderLobbySetupUI(onlineMgr, state);
        };

        const pzLeaveRoomBtn = document.getElementById('pzLeaveRoomBtn');
        if (pzLeaveRoomBtn) pzLeaveRoomBtn.onclick = handleLeaveToSetup;

        const closeBtn = document.getElementById('pzOnlineCloseBtn');
        if (closeBtn) closeBtn.onclick = () => onlineMgr.leaveRoom();

        const copyBtn = document.getElementById('pzCopyCodeBtn');
        let copyTimer: number | null = null;
        if (copyBtn) {
            copyBtn.onclick = () => {
                copyText(onlineMgr.roomId);
                showToast('Код комнаты скопирован!', 'success');
                if (copyTimer) clearTimeout(copyTimer);
                copyBtn.classList.add('is-copied');
                copyBtn.innerHTML = `${icon('check', { size: 15 })} <span>Скопировано!</span>`;
                copyTimer = window.setTimeout(() => {
                    if (document.body.contains(copyBtn)) {
                        copyBtn.classList.remove('is-copied');
                        copyBtn.innerHTML = `${icon('clipboard', { size: 15 })} <span>Копировать</span>`;
                    }
                }, 1600);
            };
        }

        const puzzleIdPill = document.getElementById('pzPuzzleIdPill');
        if (puzzleIdPill) {
            puzzleIdPill.onclick = () => {
                const post = onlineMgr.roomData?.post || onlineMgr.game?.post;
                if (post && post.id) {
                    copyText(post.id.toString());
                    showToast(`ID пазла ${post.id} скопирован!`, 'success');
                }
            };
        }

        if (onlineMgr.isHost) {
            const startBtn = document.getElementById('pzStartGameBtn');
            if (startBtn) startBtn.onclick = () => onlineMgr.hostStartGame();

            const piecesSelect = document.getElementById('pzPiecesSelect') as HTMLSelectElement | null;
            if (piecesSelect) {
                makeCustomDropdown(piecesSelect, { portal: true });
                piecesSelect.onchange = () => {
                    onlineMgr.roomData.targetPieces = parseInt(piecesSelect.value, 10);
                    onlineMgr.roomData.seamsSeed = Math.floor(Math.random() * 1000000000);
                    onlineMgr.broadcastRoomData();
                };
            }

            const skipBtn = document.getElementById('pzSkipPuzzleBtn');
            if (skipBtn) {
                skipBtn.onclick = async () => {
                    if (!gallery) return;
                    const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
                    let eligible = filterEligiblePuzzlePosts(getPuzzleGalleryPosts(gallery));
                    const excludePostId = onlineMgr.roomData.post ? onlineMgr.roomData.post.id : null;
                    if (excludePostId) {
                        onlineMgr.skippedPuzzleIds.add(String(excludePostId));
                    }

                    let nextPost = await pickRandomPuzzlePost({
                        gallery,
                        excludePostId,
                        extraExcludedIds: onlineMgr.skippedPuzzleIds,
                        fallbackEligible: eligible,
                    });

                    const loadMoreForPuzzle = getLoadMorePostsForPuzzle();
                    if (!nextPost && typeof loadMoreForPuzzle === 'function') {
                        showToast('Загружаем новые картинки...', 'info');
                        const loadedMore = await loadMoreForPuzzle(true);
                        if (loadedMore) {
                            eligible = filterEligiblePuzzlePosts(getPuzzleGalleryPosts(gallery));
                            nextPost = await pickRandomPuzzlePost({
                                gallery,
                                excludePostId,
                                extraExcludedIds: onlineMgr.skippedPuzzleIds,
                                fallbackEligible: eligible,
                            });
                        }
                    }

                    if (!nextPost) {
                        showToast('Нет других подходящих картинок!', 'warning');
                        return;
                    }

                    recordRecentPuzzleId(nextPost.id);
                    onlineMgr.skippedPuzzleIds.add(String(nextPost.id));
                    onlineMgr.roomData.post = toMinimalPost(nextPost);
                    let ratio = 1.0;
                    if (nextPost.width && nextPost.height && nextPost.width > 0 && nextPost.height > 0) {
                        ratio = nextPost.width / nextPost.height;
                    }
                    const newAspectRatio = allowLong ? Math.max(0.05, Math.min(20.0, ratio)) : Math.max(0.4, Math.min(1.8, ratio));
                    onlineMgr.game.aspectRatio = newAspectRatio;
                    onlineMgr.roomData.aspectRatio = newAspectRatio;
                    const newPreviewUrl = resolveOnlinePostImageUrl(nextPost);
                    onlineMgr.roomData.postUrl = newPreviewUrl;
                    onlineMgr.roomData.seamsSeed = Math.floor(Math.random() * 1000000000);

                    const previewImg = document.getElementById('pzPreviewImg');
                    if (previewImg) {
                        previewImg.style.backgroundImage = `url('${newPreviewUrl}')`;
                    }
                    updateLobbyPuzzleIdPill(onlineMgr);
                    updateHostPiecesDropdown(onlineMgr);
                    onlineMgr.broadcastRoomData();
                    showToast('Пазл изменен организатором!', 'success');
                };
            }

            const idInput = document.getElementById('pzHostIdInput') as HTMLInputElement | null;
            const idLoadBtn = document.getElementById('pzHostIdLoadBtn') as HTMLButtonElement | null;
            if (idInput && idLoadBtn) {
                idLoadBtn.onclick = async () => {
                    const rawId = idInput.value.trim();
                    if (!rawId) {
                        showToast('Введите ID поста!', 'danger');
                        return;
                    }
                    idLoadBtn.disabled = true;
                    idLoadBtn.textContent = '...';
                    try {
                        const post = await fetchPostById(rawId);
                        if (post && post.file_url) {
                            const isVideo = (p: any) => p && p.file_url && (p.file_url.endsWith('.webm') || p.file_url.endsWith('.mp4'));
                            if (isVideo(post)) {
                                showToast('Это видео (нельзя для пазла)!', 'danger');
                                return;
                            }
                            onlineMgr.roomData.post = toMinimalPost(post);
                            const newPreviewUrl = resolveOnlinePostImageUrl(post);
                            onlineMgr.roomData.postUrl = newPreviewUrl;
                            onlineMgr.roomData.seamsSeed = Math.floor(Math.random() * 1000000000);

                            let ratio = 1.0;
                            if (post.width && post.height && post.width > 0 && post.height > 0) {
                                ratio = post.width / post.height;
                            }
                            const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
                            const newAspectRatio = allowLong ? Math.max(0.05, Math.min(20.0, ratio)) : Math.max(0.35, Math.min(1.8, ratio));
                            onlineMgr.game.aspectRatio = newAspectRatio;
                            onlineMgr.roomData.aspectRatio = newAspectRatio;

                            const previewImg = document.getElementById('pzPreviewImg');
                            if (previewImg) {
                                previewImg.style.backgroundImage = `url('${newPreviewUrl}')`;
                            }
                            updateLobbyPuzzleIdPill(onlineMgr);
                            updateHostPiecesDropdown(onlineMgr);
                            onlineMgr.broadcastRoomData();
                            idInput.value = '';
                            showToast('Пазл успешно загружен по ID!', 'success');
                        } else {
                            showToast('Пост с таким ID не найден!', 'danger');
                        }
                    } catch {
                        showToast('Ошибка загрузки по ID', 'danger');
                    } finally {
                        idLoadBtn.disabled = false;
                        idLoadBtn.textContent = 'Найти';
                    }
                };
                idInput.onkeydown = (e: KeyboardEvent) => {
                    if (e.key === 'Enter') idLoadBtn.click();
                };
            }
        }

        // Готовность гостя. Флаг летит хосту, тот кладёт его в roomData и
        // рассылает обратно — поэтому после ответа сервера список сам покажет
        // актуальный статус у всех участников.
        const readyBtn = document.getElementById('pzReadyBtn');
        if (readyBtn && !onlineMgr.isHost) {
            let isReady = !!onlineMgr.roomData?.players?.[onlineMgr.playerId]?.ready;
            const paintReady = () => {
                readyBtn.classList.toggle('is-ready', isReady);
                readyBtn.setAttribute('aria-pressed', String(isReady));
                readyBtn.innerHTML = isReady
                    ? `${icon('check', { size: 16 })} Готов`
                    : `${icon('check', { size: 16 })} Я готов`;
            };
            paintReady();
            readyBtn.onclick = () => {
                isReady = !isReady;
                paintReady();
                const me = onlineMgr.roomData?.players?.[onlineMgr.playerId];
                if (me) me.ready = isReady;
                onlineMgr.broadcast({
                    type: 'PLAYER_READY',
                    playerId: onlineMgr.playerId,
                    ready: isReady,
                });
                if (typeof onlineMgr.addSyncLog === 'function') {
                    onlineMgr.addSyncLog(isReady ? 'Вы готовы' : 'Вы не готовы');
                }
                onlineMgr.updateLobbyPlayerList();
            };
        }

        updateLobbyPlayerList(onlineMgr);
    }

export function updateLobbyPlayerList(onlineMgr: any): void {
        const playerList = document.getElementById('pzPlayerList');
        const playerCount = document.getElementById('pzPlayerCount');
        if (!playerList || !onlineMgr.roomData) return;

        const players: any[] = Object.values(onlineMgr.roomData.players || {});
        if (playerCount) playerCount.textContent = String(players.length);

        // Гость отмечается готовым сам, хост видит статус и не может начать
        // игру, пока не готовы все. Хост считается готовым всегда.
        const guests = players.filter((p) => !p.isHost);
        const readyCount = guests.filter((p) => !!p.ready).length;

        playerList.innerHTML = renderPlayersListHtml(players, onlineMgr.playerId);

        // Панель быстрых эмоций. Создаётся один раз и переиспользуется:
        // updateLobbyPlayerList вызывается на каждое обновление комнаты.
        if (!document.getElementById('pzEmoteBar') && playerList.parentNode) {
            const bar = createEmoteBar(onlineMgr);
            bar.id = 'pzEmoteBar';
            const connBadge = document.createElement('span');
            connBadge.className = 'pz-conn-badge';
            connBadge.id = 'pzConnBadge';
            bar.appendChild(connBadge);
            playerList.parentNode.insertBefore(bar, playerList.nextSibling);
        }
        const connBadge = document.getElementById('pzConnBadge');
        if (connBadge) {
            const connType = onlineMgr.connectionType;
            connBadge.textContent = connType === 'relay' ? 'Релей' : connType === 'direct' ? 'Напрямую' : '';
            connBadge.classList.toggle('is-relay', connType === 'relay');
            connBadge.title =
                connType === 'relay'
                    ? 'Соединение идёт через TURN-релей — возможна задержка'
                    : connType === 'direct'
                    ? 'Прямое P2P-соединение'
                    : 'Тип соединения определяется...';
        }

        const startBtn = document.getElementById('pzStartGameBtn') as HTMLButtonElement | null;
        if (startBtn) {
            const waiting = guests.length > 0 && readyCount < guests.length;
            startBtn.disabled = waiting;
            startBtn.classList.toggle('is-waiting', waiting);
            startBtn.innerHTML = waiting
                ? `${icon('hourglass', { size: 16 })} Ждём готовности ${readyCount}/${guests.length}`
                : `${icon('sparkles', { size: 16 })} Начать игру`;
            startBtn.title = waiting ? 'Начать игру можно, когда все участники нажмут «Я готов»' : '';
        }
    }

export function updateLobbyPuzzleIdPill(onlineMgr: any): void {
        const pill = document.getElementById('pzPuzzleIdPill');
        if (!pill) return;
        const currentPost = onlineMgr.roomData?.post || onlineMgr.game?.post || null;
        if (currentPost && currentPost.id) {
            pill.textContent = `ID ${currentPost.id}`;
            pill.style.display = 'inline-flex';
        } else {
            pill.style.display = 'none';
        }
    }
