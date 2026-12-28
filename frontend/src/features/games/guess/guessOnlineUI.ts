/**
 * UI для онлайн-режима "Больше / Меньше".
 */
import { showToast, type ToastType } from '../../../shared/utils/toast';
import { IS_WEB } from '../../../shared/runtime';
import {
    requestGuessClassification,
    type GuessClassificationResult,
} from './guessClassification';
import { prettifyTag } from './guessTags';
import { applyGuessTypeChip, escapeHtml, fallbackFranchise, openGuessArtViewer } from './guessViewer';
import {
    renderGuessLobbySetupUI,
    renderGuessSyncScreen,
    renderGuessWaitingPlayerList,
    renderGuessWaitingRoom,
    type GuessOnlineLobbyHost,
    type GuessOnlineManagerLike,
} from './guessOnlineLobbyUI';
import { icon } from '../../../shared/utils/icons';
import { hasCustomTurnConfigured } from '../../../shared/config/networkConfig';
import { localeTag } from '../../../shared/i18n/i18n';
import { lockPageScroll, releasePageScroll } from '../../../shared/utils/backgroundPause';
import {
    createGameShellElements,
    renderPlayersListHtml,
    renderShellHeader,
} from '../gameShell';
// GuessOnlineManager НЕ импортируется здесь намеренно — избегаем циклической зависимости.

let webClassificationNoticeShown = false;

async function classifyEntry(entry: any): Promise<GuessClassificationResult | null> {
    try {
        const outcome = await requestGuessClassification(entry.tag, entry.copyrightTags);
        if (!outcome.result) {
            if (IS_WEB && outcome.status === 503 && !webClassificationNoticeShown) {
                webClassificationNoticeShown = true;
                showToast('Определение франшизы временно недоступно в веб-версии.', 'info');
            }
            return null;
        }
        return outcome.result;
    } catch {
        return null;
    }
}

export class GuessOnlineUI {
    static showToast(msg: string, type: ToastType = 'info', iconName?: string): void {
        showToast(msg, type, iconName);
    }

    static getModal(): HTMLElement | null {
        return document.getElementById('guess-online-modal');
    }

    static _escHandler: ((e: KeyboardEvent) => void) | null = null;
    static _roomDirectoryCleanup: (() => void) | null = null;
    static _gameOverTimer: number | null = null;
    static _scrollLocked = false;

    static _clearGameOverTimer(): void {
        if (GuessOnlineUI._gameOverTimer !== null) {
            clearTimeout(GuessOnlineUI._gameOverTimer);
            GuessOnlineUI._gameOverTimer = null;
        }
    }

    static closeModal(): void {
        GuessOnlineUI._clearGameOverTimer();
        GuessOnlineUI._roomDirectoryCleanup?.();
        GuessOnlineUI._roomDirectoryCleanup = null;
        if (GuessOnlineUI._escHandler) {
            document.removeEventListener('keydown', GuessOnlineUI._escHandler);
            GuessOnlineUI._escHandler = null;
        }
        const existing = GuessOnlineUI.getModal();
        if (existing) existing.remove();
        if (GuessOnlineUI._scrollLocked) {
            GuessOnlineUI._scrollLocked = false;
            releasePageScroll();
        }
    }

    static _newShell(_onlineMgr: any, variant: 'setup' | 'sync' | 'lobby' | 'round' | 'gameover' = 'round'): { modal: HTMLDivElement; card: HTMLDivElement } {
        GuessOnlineUI.closeModal();
        let modal: HTMLDivElement;
        let card: HTMLDivElement;
        if (variant === 'round') {
            modal = document.createElement('div');
            modal.id = 'guess-online-modal';
            modal.className = 'game-overlay guess-mobile-shell open';
            card = document.createElement('div');
            card.className = 'game-card guess-shell';
        } else {
            const shellVariant = variant === 'gameover' ? 'sync' : variant;
            const created = createGameShellElements('guess-online-modal', 'gzShellTitle', shellVariant);
            modal = created.modal;
            card = created.card;
        }
        modal.appendChild(card);
        document.body.appendChild(modal);
        if (variant !== 'round') {
            lockPageScroll();
            GuessOnlineUI._scrollLocked = true;
        }

        return { modal, card };
    }

    static _leaveAndClose(onlineMgr: any): void {
        try {
            if (onlineMgr && onlineMgr.roomId) onlineMgr.leaveRoom();
        } catch {
            // ignore
        }
        setTimeout(() => GuessOnlineUI.closeModal(), 0);
    }

    static _hasTurnKey(): boolean {
        return hasCustomTurnConfigured();
    }

    static _scalesIcon(size = 21): string {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>`;
    }

    static _lobbyHost(): GuessOnlineLobbyHost {
        return {
            newShell: (variant) => GuessOnlineUI._newShell(null, variant),
            getModal: () => GuessOnlineUI.getModal(),
            closeModal: () => GuessOnlineUI.closeModal(),
            leaveAndClose: (mgr) => GuessOnlineUI._leaveAndClose(mgr),
            setEscHandler: (handler) => {
                GuessOnlineUI._escHandler = handler;
            },
            setRoomDirectoryCleanup: (cleanup) => {
                GuessOnlineUI._roomDirectoryCleanup = cleanup;
            },
            showToast: (msg, type, iconName) => GuessOnlineUI.showToast(msg, type, iconName),
            hasTurnKey: () => GuessOnlineUI._hasTurnKey(),
            scalesIcon: (size) => GuessOnlineUI._scalesIcon(size),
            onRoundStart: (mgr) => GuessOnlineUI.onRoundStart(mgr),
            onRoundReveal: (mgr) => GuessOnlineUI.onRoundReveal(mgr),
        };
    }

    static renderSyncScreen(onlineMgr: GuessOnlineManagerLike, title: string, subtitle: string): void {
        renderGuessSyncScreen(GuessOnlineUI._lobbyHost(), onlineMgr, title, subtitle);
    }

    static renderLobbySetupUI(onlineMgr: GuessOnlineManagerLike): void {
        renderGuessLobbySetupUI(GuessOnlineUI._lobbyHost(), onlineMgr);
    }

    static renderWaitingRoom(onlineMgr: GuessOnlineManagerLike): void {
        renderGuessWaitingRoom(GuessOnlineUI._lobbyHost(), onlineMgr);
    }

    static _renderWaitingPlayerList(onlineMgr: GuessOnlineManagerLike): void {
        renderGuessWaitingPlayerList(GuessOnlineUI._lobbyHost(), onlineMgr);
    }

    static onRoomUpdate(onlineMgr: any): void {
        const card = GuessOnlineUI.getModal()?.querySelector('.game-card') as HTMLElement | null;
        if (!card) return;
        if (card.dataset.screen === 'waiting') {
            GuessOnlineUI._renderWaitingPlayerList(onlineMgr);
        } else if (card.dataset.screen === 'round') {
            GuessOnlineUI._renderPlayerStatusList(onlineMgr);
        }
    }

    static _renderPlayerStatusList(onlineMgr: any): void {
        const card = GuessOnlineUI.getModal()?.querySelector('.game-card');
        if (!card || !onlineMgr.roomData) return;
        const players: any[] = Object.values(onlineMgr.roomData.players || {}).sort(
            (a: any, b: any) => (b.score || 0) - (a.score || 0)
        );
        const revealed = onlineMgr.roomData.round?.hidden?.count !== undefined;

        const topStrip = card.querySelector('#gzTopPlayers');
        if (topStrip) {
            topStrip.innerHTML = players
                .map((p) => {
                    const isMe = p.id === onlineMgr.playerId;
                    let stateClass = 'is-thinking';
                    let badgeHtml = '<span class="guess-op-dot" aria-hidden="true"></span>';
                    if (revealed) {
                        if (p.lastCorrect === true) {
                            stateClass = 'is-correct';
                            badgeHtml = '<span class="guess-op-delta is-win">✓ +1</span>';
                        } else if (p.lastCorrect === false) {
                            stateClass = 'is-wrong';
                            badgeHtml = '<span class="guess-op-delta is-lose">✕</span>';
                        } else {
                            stateClass = 'is-idle';
                            badgeHtml = '';
                        }
                    } else if (p.answered) {
                        stateClass = 'is-answered';
                        badgeHtml = '<span class="guess-op-delta is-ready">✓</span>';
                    }
                    return `
                        <div class="guess-op-chip ${stateClass}${isMe ? ' is-me' : ''}" title="${escapeHtml(p.name)}">
                            <span class="guess-op-name">${p.isHost ? '👑 ' : ''}${escapeHtml(p.name)}</span>
                            <b class="guess-op-score">${p.score || 0}</b>
                            ${badgeHtml}
                        </div>
                    `;
                })
                .join('');
        }

        const list = card.querySelector('#gzRoundPlayerList');
        if (!list) return;
        list.innerHTML = players
            .map((p, idx) => {
                const isMe = p.id === onlineMgr.playerId;
                let rowState = '';
                let statusHtml: string;
                if (revealed) {
                    if (p.lastCorrect === true) {
                        rowState = ' is-correct';
                        statusHtml = '<span class="game-player-status game-status-done">✓ +1 Верно</span>';
                    } else if (p.lastCorrect === false) {
                        rowState = ' is-wrong';
                        statusHtml = '<span class="game-player-status game-status-missed">✕ Мимо</span>';
                    } else {
                        statusHtml = '';
                    }
                } else if (p.answered) {
                    rowState = ' is-answered';
                    statusHtml = '<span class="game-player-status game-status-done">✓ Ответил</span>';
                } else {
                    statusHtml = '<span class="game-player-status game-status-answering">Думает...</span>';
                }
                return `
                <div class="game-player-row guess-online-row${rowState}${isMe ? ' is-me' : ''}">
                    <div class="game-player-name">
                        <span class="guess-row-rank">${idx + 1}</span>
                        <span>${p.isHost ? '👑 ' : ''}${escapeHtml(p.name)}${isMe ? ' <small class="guess-row-me">вы</small>' : ''}</span>
                    </div>
                    <div class="game-player-score">${p.score || 0}</div>
                    ${statusHtml}
                </div>
            `;
            })
            .join('');
    }

    static onRoundStart(onlineMgr: any): void {
        const { card } = GuessOnlineUI._newShell(onlineMgr);
        card.className = 'game-card guess-shell guess-online-shell';
        card.dataset.screen = 'round';

        const round = onlineMgr.roomData.round;
        const cur = round.current;
        const hid = round.hidden;

        card.innerHTML = `
            <div class="guess-header">
                <div class="guess-stats">
                    <div class="guess-chip guess-chip-score"><span>Раунд</span><b>${round.num}</b></div>
                    <div class="guess-stats-spacer"></div>
                    <div class="guess-chip guess-chip-best"><span>Цель</span><b>${onlineMgr.roomData.targetScore}</b></div>
                </div>
                <button class="game-close-btn guess-close" id="gzRoundCloseBtn">${icon('x', { size: 18 })}</button>
            </div>
            <div class="guess-op-strip" id="gzTopPlayers" aria-label="Игроки"></div>
            <div class="guess-question" id="gzQuestion">У кого больше постов на Rule34?</div>
            <div class="guess-vs-row">
                ${GuessOnlineUI._slotHtml(cur, 'left', false)}
                <div class="guess-vs-badge"><span>VS</span></div>
                ${GuessOnlineUI._slotHtml(hid, 'right', true)}
            </div>
            <div class="guess-prompt">
                <span class="guess-prompt-subject">У <b>${escapeHtml(prettifyTag(hid.tag))}</b></span>
                <span class="guess-prompt-question">больше или меньше постов, чем</span>
                <span class="guess-prompt-answer"><span class="guess-prompt-num">${cur.count.toLocaleString(localeTag())}</span>?</span>
            </div>
            <div class="guess-actions">
                <button class="guess-btn guess-btn-more" id="gzMoreBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
                    Больше
                </button>
                <button class="guess-btn guess-btn-less" id="gzLessBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
                    Меньше
                </button>
            </div>
            <div class="guess-feedback" id="gzFeedback"></div>
            <div class="game-leaderboard guess-online-board" id="gzRoundPlayerList"></div>
        `;

        (card.querySelector('#gzRoundCloseBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);

        GuessOnlineUI._escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (document.getElementById('guess-art-viewer')) return;
                e.preventDefault();
                GuessOnlineUI._leaveAndClose(onlineMgr);
            }
        };
        document.addEventListener('keydown', GuessOnlineUI._escHandler);

        GuessOnlineUI._wireSlot(card, 'left', cur);
        GuessOnlineUI._wireSlot(card, 'right', hid);

        classifyEntry(cur).then((res) => {
            if (!onlineMgr.roomData || onlineMgr.roomData.round !== round) return;
            GuessOnlineUI._applyType(card, 'gzTypeLeft', res, cur);
        });
        classifyEntry(hid).then((res) => {
            if (!onlineMgr.roomData || onlineMgr.roomData.round !== round) return;
            GuessOnlineUI._applyType(card, 'gzTypeRight', res, hid);
        });

        const buttons = Array.from(card.querySelectorAll<HTMLButtonElement>('.guess-btn'));
        const myAnswered = !!onlineMgr.roomData.players[onlineMgr.playerId]?.answered;
        if (myAnswered) {
            buttons.forEach((b) => {
                b.disabled = true;
                b.classList.add('guess-btn-dimmed');
            });
            const feedback = card.querySelector('#gzFeedback');
            if (feedback) {
                feedback.textContent = 'Ответ отправлен, ждём остальных...';
                feedback.className = 'guess-feedback guess-feedback-wait';
            }
        }

        buttons.forEach((b) => {
            b.onclick = () => {
                buttons.forEach((x) => {
                    x.disabled = true;
                    x.classList.add('guess-btn-dimmed');
                });
                const direction: 'more' | 'less' = b.id === 'gzMoreBtn' ? 'more' : 'less';
                onlineMgr.submitAnswer(direction);
                const feedback = card.querySelector('#gzFeedback');
                if (feedback) {
                    feedback.textContent = 'Ответ отправлен, ждём остальных...';
                    feedback.className = 'guess-feedback guess-feedback-wait';
                }
            };
        });

        GuessOnlineUI._renderPlayerStatusList(onlineMgr);
    }

    static _applyType(
        card: HTMLDivElement,
        elId: string,
        res: GuessClassificationResult | null | undefined,
        entry?: { copyrightTags?: unknown }
    ): void {
        applyGuessTypeChip(card, elId, res, entry);
    }

    static _slotHtml(entry: any, side: 'left' | 'right', isRiddle: boolean): string {
        const imgs: string[] = Array.isArray(entry.imgs) && entry.imgs.length ? entry.imgs : entry.img ? [entry.img] : [];
        entry._imgs = imgs;
        entry._artIndex = 0;
        const total = imgs.length;
        const hidden = total > 1 ? '' : ' guess-art-hidden';
        const nav = `
            <button class="guess-art-nav guess-art-prev${hidden}" data-side="${side}" data-dir="-1" aria-label="Предыдущий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-art-nav guess-art-next${hidden}" data-side="${side}" data-dir="1" aria-label="Следующий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <div class="guess-art-counter${hidden}" id="gzCounter-${side}">1 / ${Math.max(total, 1)}</div>`;
        return `
            <div class="guess-slot ${isRiddle ? 'guess-slot-riddle' : 'guess-slot-known'}">
                <div class="guess-img-wrap">
                    <img src="${escapeHtml(imgs[0] || '')}" class="guess-img-bg" id="gzImgBg-${side}" aria-hidden="true" alt="">
                    <img src="${escapeHtml(imgs[0] || '')}" class="guess-img" id="gzImg-${side}" loading="lazy" alt="">
                    ${
                        isRiddle
                            ? '<div class="guess-riddle-badge">Угадай</div>'
                            : '<div class="guess-known-badge">Известно</div>'
                    }${nav}
                </div>
                <div class="guess-name">${escapeHtml(prettifyTag(entry.tag))}</div>
                <div class="guess-type" id="gzType${side === 'left' ? 'Left' : 'Right'}">${(() => {
                    const franchise = fallbackFranchise(entry);
                    return franchise
                        ? `<span class="guess-type-chip guess-type-unverified guess-type-pending" title="${escapeHtml(franchise)}"><span>${escapeHtml(franchise)}</span></span>`
                        : '<span class="guess-type-skeleton"></span>';
                })()}</div>
                ${
                    isRiddle
                        ? '<div class="guess-count guess-count-hidden" id="gzHiddenCount">? ? ?</div>'
                        : `<div class="guess-count">${Number(entry.count || 0).toLocaleString(localeTag())}</div>`
                }
                <div class="guess-count-label">постов</div>
            </div>
        `;
    }

    static _wireSlot(card: HTMLDivElement, side: 'left' | 'right', entry: any): void {
        const wrap = card.querySelectorAll('.guess-img-wrap')[side === 'left' ? 0 : 1] as
            | (HTMLElement & { _slotWired?: boolean })
            | undefined;
        if (!wrap || wrap._slotWired) return;
        wrap._slotWired = true;
        wrap.classList.add('guess-img-zoomable');

        wrap.addEventListener('click', async (e: MouseEvent) => {
            const imgs: string[] = entry._imgs || [];
            const nav = (e.target as HTMLElement | null)?.closest('.guess-art-nav') as HTMLElement | null;
            if (nav) {
                e.preventDefault();
                e.stopPropagation();
                if (imgs.length < 2) return;
                const dir = parseInt(nav.dataset.dir || '0', 10);
                entry._artIndex = (entry._artIndex + dir + imgs.length) % imgs.length;
                const img = card.querySelector(`#gzImg-${side}`);
                const bg = card.querySelector(`#gzImgBg-${side}`);
                const counter = card.querySelector(`#gzCounter-${side}`);
                if (img) img.setAttribute('src', imgs[entry._artIndex]);
                if (bg) bg.setAttribute('src', imgs[entry._artIndex]);
                if (counter) counter.textContent = `${entry._artIndex + 1} / ${imgs.length}`;
                return;
            }
            if (!imgs.length) return;
            openGuessArtViewer(imgs, entry._artIndex || 0, prettifyTag(entry.tag));
        });
    }

    static onRoundReveal(onlineMgr: any): void {
        const modal = GuessOnlineUI.getModal();
        const card = modal?.querySelector('.game-card') as HTMLElement | null;
        if (!card || card.dataset.screen !== 'round') return;

        const round = onlineMgr.roomData.round;
        const myResult = onlineMgr.roomData.players[onlineMgr.playerId];
        const isCorrect = myResult?.lastCorrect === true;
        const isWrong = myResult?.lastCorrect === false;
        const hiddenCount = Number(round.hidden.count || 0);
        const curCount = Number(round.current.count || 0);

        const hiddenCountEl = card.querySelector('#gzHiddenCount');
        if (hiddenCountEl) {
            hiddenCountEl.textContent = hiddenCount.toLocaleString(localeTag());
            hiddenCountEl.classList.remove('guess-count-hidden', 'guess-count-win', 'guess-count-lose');
            if (isCorrect) hiddenCountEl.classList.add('guess-count-win');
            else if (isWrong) hiddenCountEl.classList.add('guess-count-lose');
        }

        const riddleSlot = card.querySelector('.guess-slot-riddle');
        if (riddleSlot) {
            riddleSlot.classList.remove('guess-slot-win', 'guess-slot-lose');
            if (isCorrect) riddleSlot.classList.add('guess-slot-win');
            else if (isWrong) riddleSlot.classList.add('guess-slot-lose');
            const badge = riddleSlot.querySelector('.guess-riddle-badge');
            if (badge) badge.remove();
            const wrap = riddleSlot.querySelector('.guess-img-wrap');
            if (wrap && (isCorrect || isWrong)) {
                wrap.querySelector('.guess-result-stamp')?.remove();
                const stamp = document.createElement('div');
                stamp.className = `guess-result-stamp ${isCorrect ? 'is-win' : 'is-lose'}`;
                stamp.innerHTML = isCorrect
                    ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно +1'
                    : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо';
                wrap.appendChild(stamp);
            }
        }

        card.classList.remove('guess-card-win', 'guess-card-lose');
        if (isCorrect) card.classList.add('guess-card-win');
        else if (isWrong) card.classList.add('guess-card-lose');

        const question = card.querySelector('#gzQuestion');
        if (question && (isCorrect || isWrong)) {
            const cmp = hiddenCount === curCount ? 'столько же' : hiddenCount > curCount ? 'больше' : 'меньше';
            question.classList.remove('guess-verdict-ok', 'guess-verdict-fail');
            question.classList.add(isCorrect ? 'guess-verdict-ok' : 'guess-verdict-fail');
            question.innerHTML = isCorrect
                ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно! У ${escapeHtml(prettifyTag(round.hidden.tag))} ${cmp}`
                : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо! У ${escapeHtml(prettifyTag(round.hidden.tag))} ${cmp}`;
        }

        card.querySelectorAll<HTMLButtonElement>('.guess-btn').forEach((b) => {
            b.disabled = true;
            b.classList.add('guess-btn-dimmed');
        });

        const feedback = card.querySelector('#gzFeedback');
        if (feedback && (isCorrect || isWrong)) {
            const allPlayers: any[] = Object.values(onlineMgr.roomData.players || {});
            const rightCount = allPlayers.filter((p) => p.lastCorrect === true).length;
            const totalCount = allPlayers.filter((p) => typeof p.lastCorrect === 'boolean').length;
            const summary = totalCount > 1 ? ` · Угадали ${rightCount} из ${totalCount}` : '';
            feedback.innerHTML = isCorrect
                ? `<span>✓ Верно! +1 очко${summary}</span>`
                : `<span>✕ Неверно${summary}</span>`;
            feedback.className = 'guess-feedback ' + (isCorrect ? 'guess-feedback-ok' : 'guess-feedback-fail');
        }

        GuessOnlineUI._renderPlayerStatusList(onlineMgr);

        if (onlineMgr.roomData.status === 'finished') {
            GuessOnlineUI._clearGameOverTimer();
            const finishedMatchId = onlineMgr.roomData.matchId;
            GuessOnlineUI._gameOverTimer = window.setTimeout(() => {
                GuessOnlineUI._gameOverTimer = null;
                if (onlineMgr.roomData?.status !== 'finished') return;
                if (finishedMatchId !== undefined && onlineMgr.roomData.matchId !== finishedMatchId) return;
                GuessOnlineUI.renderGameOver(onlineMgr);
            }, 1800);
        }
    }

    static renderGameOver(onlineMgr: any): void {
        const { modal, card } = GuessOnlineUI._newShell(onlineMgr, 'gameover');
        modal.setAttribute('aria-labelledby', 'gzOverModalTitle');
        card.dataset.screen = 'gameover';

        const winnerIds: string[] = Array.isArray(onlineMgr.roomData.winnerIds) && onlineMgr.roomData.winnerIds.length
            ? onlineMgr.roomData.winnerIds
            : onlineMgr.roomData.winnerId
            ? [onlineMgr.roomData.winnerId]
            : [];
        const isTie = winnerIds.length > 1;
        const winner = onlineMgr.roomData.players[winnerIds[0] || onlineMgr.roomData.winnerId];
        const iWon = winnerIds.includes(onlineMgr.playerId);
        const players = Object.values(onlineMgr.roomData.players || {}) as Array<{
            id: string;
            name: string;
            score?: number;
        }>;
        players.sort((a, b) => (b.score || 0) - (a.score || 0));
        const titleHtml = isTie
            ? 'Ничья!'
            : iWon
            ? 'Вы победили!'
            : `Победил ${escapeHtml(winner?.name || '?')}`;

        card.innerHTML = `
            ${renderShellHeader({
                titleId: 'gzOverModalTitle',
                titleHtml,
                subtitle: 'Больше / Меньше · Итоги матча',
                iconHtml: icon(iWon || isTie ? 'trophy' : 'gamepad', { size: 22 }),
                onlineBadge: true,
                closeBtnId: 'gzOverCloseBtn',
            })}
            <div class="gm-modal-body custom-scroll">
                <div class="gm-card gm-card--players">
                    <div class="gm-card-head">
                        <span class="gm-label">Результаты</span>
                        <span class="gm-chip gm-chip--accent">До ${onlineMgr.roomData?.targetScore ?? '?'}</span>
                    </div>
                    <div class="gm-players">
                        ${renderPlayersListHtml(
                            players.map((p) => {
                                const isWinner = winnerIds.includes(p.id);
                                return {
                                    id: p.id,
                                    name: p.name,
                                    isHost: isWinner,
                                    chipText: String(p.score || 0),
                                    chipClass: isWinner ? ' gm-chip--host' : '',
                                };
                            }),
                            onlineMgr.playerId
                        )}
                    </div>
                </div>
            </div>
            <div class="gm-modal-footer gm-modal-footer--lobby">
                <button type="button" class="game-btn-primary game-start-btn gm-start" id="gzPlayAgainBtn">${icon('sparkles', { size: 16 })} Играть ещё раз</button>
                <button type="button" class="game-btn-secondary gm-leave" id="gzOverMenuBtn">${icon('arrowLeft', { size: 15 })} Выйти из комнаты</button>
            </div>
        `;

        GuessOnlineUI._escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                GuessOnlineUI._leaveAndClose(onlineMgr);
            }
        };
        document.addEventListener('keydown', GuessOnlineUI._escHandler);

        (card.querySelector('#gzOverCloseBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);
        (card.querySelector('#gzOverMenuBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);
        const againBtn = card.querySelector('#gzPlayAgainBtn') as HTMLButtonElement;
        if (onlineMgr.isHost) {
            againBtn.onclick = () => onlineMgr.hostStartGame();
        } else {
            againBtn.disabled = true;
            againBtn.textContent = 'Ждём хоста...';
        }
    }
}
