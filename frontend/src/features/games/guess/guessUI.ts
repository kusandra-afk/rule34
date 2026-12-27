/**
 * UI для игры "Больше / Меньше"
 */
import '../../../styles/features/lobby/lobby.css';
import '../../../styles/features/guess/core-layout.css';
import '../../../styles/features/guess/round-cards.css';
import '../../../styles/features/guess/art-navigation.css';
import '../../../styles/features/guess/mobile-responsive.css';
import '../../../styles/features/guess/online-play.css';
import '../../../styles/features/guess/mobile-shell.css';
import '../../../styles/features/guess/compact-viewports.css';
import '../../../styles/features/guess/room-lobby.css';
import { GuessGame, JUNK_COPYRIGHT_TAGS, prettifyTag, postImageUrl, normalizeTag, MAX_ARTS_PER_ENTRY, type GuessEntry, type GuessResult } from './guessGame';
import { icon } from '../../../shared/utils/icons';
import { hasCustomTurnConfigured } from '../../../shared/config/networkConfig';
import { localeTag } from '../../../shared/i18n/i18n';
import { lockPageScroll, releasePageScroll } from '../../../shared/utils/backgroundPause';
import { openGameChoiceModal, startPuzzleGame, startGuessGame } from '../gameLaunchers';
import {
    createGameShellElements,
    renderKeyWarningBox,
    renderModeCard,
    renderShellHeader,
} from '../gameShell';

const TYPE_META: Record<string, { label: string; icon: string }> = {
    anime: { label: 'Аниме', icon: 'tv' },
    manga: { label: 'Манга', icon: 'book' },
    game: { label: 'Игра', icon: 'pad' },
    visual_novel: { label: 'Визуальная новелла', icon: 'chat' },
    cartoon: { label: 'Мультсериал', icon: 'tv' },
    comic: { label: 'Комикс', icon: 'book' },
    franchise: { label: 'Франшиза', icon: 'pad' },
    original: { label: 'Ориджинал', icon: 'pencil' },
};

const ICONS: Record<string, string> = {
    tv: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M8 3l4 4 4-4"/>',
    book: '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M18 16H7a3 3 0 0 0-3 3"/>',
    pad: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M7 11v4M5 13h4M16 12h.01M19 15h.01"/>',
    chat: '<path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.5A8 8 0 1 1 21 12z"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
};

function typeIcon(name: string, size = 12): string {
    return `<svg class="guess-type-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.tv}</svg>`;
}

function escapeHtml(str: unknown): string {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
}

function fmt(n: unknown): string {
    return Number(n || 0).toLocaleString(localeTag());
}

const JUNK_COPYRIGHT = new Set([
    'original',
    'original character',
    'crossover',
    'real life',
    'no copyright',
    'unknown',
    'misc',
    'other',
    'character',
    'characters',
    'unknown character',
    'generic character',
    'unnamed character',
    'unidentified character',
    'character placeholder',
    'character tag',
]);

function fallbackFranchise(entry: GuessEntry): string {
    const tags = ((entry && entry.copyrightTags) || [])
        .filter((t) => typeof t === 'string' && t.trim())
        .map((t) => ({ tag: t.trim(), normalized: normalizeTag(t) }))
        .filter((item) => item.normalized && !JUNK_COPYRIGHT_TAGS.has(item.normalized));
    if (tags.length) {
        return prettifyTag(tags[0].tag);
    }
    return '';
}

let getGallery: () => any = () => null;

type GuessModalEl = HTMLDivElement & { _onEsc?: (e: KeyboardEvent) => void };

export class GuessUI {
    static open(options: { getGallery?: () => any } = {}): void {
        if (typeof options.getGallery === 'function') getGallery = options.getGallery;
        const existing = document.getElementById('guess-mode-modal');
        if (existing) existing.remove();

        const bestScore = parseInt(localStorage.getItem('r34_guess_best_score') || '0', 10) || 0;
        const hasTurnKey = hasCustomTurnConfigured();

        const { modal: rawModal, card } = createGameShellElements('guess-mode-modal', 'gzMenuModalTitle', 'menu');
        const modal = rawModal as GuessModalEl;
        const scalesIcon = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>`;
        card.innerHTML = `
            ${renderShellHeader({
                titleId: 'gzMenuModalTitle',
                titleHtml: 'Больше / Меньше <span class="gm-beta">БЕТА</span>',
                subtitle: 'Угадай, у кого постов больше',
                iconHtml: scalesIcon,
                backBtnId: 'guessModeBackBtn',
                closeBtnId: 'guessModeCloseBtn',
            })}

            <div class="gm-modal-body custom-scroll">
                <section class="gm-section">
                    <p class="gm-section-title">Выберите режим</p>
                    <div class="gm-modes">
                        ${renderModeCard({
                            id: 'guessStartSoloBtn',
                            variant: 'solo',
                            iconName: 'gamepad',
                            title: 'Одиночный режим',
                            sub: 'Без сети и таймера',
                            desc: 'Сравнивайте пары персонажей в своём темпе и бейте собственный рекорд.',
                            chipsHtml: `<span class="gm-mode-chip">Рекорд: ${bestScore}</span>`,
                            ctaLabel: 'Играть',
                        })}

                        ${renderModeCard({
                            id: 'guessStartOnlineBtn',
                            variant: 'online',
                            iconName: 'users',
                            title: 'Онлайн режим',
                            sub: 'С друзьями',
                            badge: 'Бета',
                            desc: 'Одинаковые раунды для всех участников. Выигрывает тот, кто первым наберёт счёт.',
                            chipsHtml: `<span class="gm-mode-chip">Вход по коду</span><span class="gm-mode-chip">На счёт</span>`,
                            ctaLabel: 'Создать комнату',
                        })}
                    </div>
                </section>

                <p class="gm-intro-note">Показываются два персонажа: у левого число постов видно, у правого скрыто — угадайте, больше оно или меньше.</p>

                ${hasTurnKey ? '' : renderKeyWarningBox().replace('class="gm-warning-box"', 'class="gm-warning-box is-visible"')}
            </div>
        `;

        modal.appendChild(card);
        document.body.appendChild(modal);
        lockPageScroll();

        const onEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeModal();
            }
        };
        document.addEventListener('keydown', onEsc);
        modal._onEsc = onEsc;

        const closeModal = () => {
            if (modal._onEsc) document.removeEventListener('keydown', modal._onEsc);
            modal.remove();
            releasePageScroll();
        };
        (modal.querySelector('#guessModeCloseBtn') as HTMLButtonElement).onclick = closeModal;
        (modal.querySelector('#guessModeBackBtn') as HTMLButtonElement).onclick = () => {
            closeModal();
            openGameChoiceModal(startPuzzleGame, startGuessGame);
        };
        modal.onclick = (e: MouseEvent) => {
            if (e.target === modal) closeModal();
        };

        (modal.querySelector('#guessStartSoloBtn') as HTMLElement).onclick = () => {
            closeModal();
            GuessUI.openSolo();
        };
        (modal.querySelector('#guessStartOnlineBtn') as HTMLElement).onclick = async () => {
            closeModal();
            try {
                const [{ GuessOnlineManager }, { GuessOnlineUI }] = await Promise.all([
                    import('./guessOnline'),
                    import('./guessOnlineUI'),
                ]);
                const onlineMgr = new GuessOnlineManager({ getGallery });
                GuessOnlineUI.renderLobbySetupUI(onlineMgr);
            } catch (error) {
                console.error('[Guess] Failed to load online mode:', error);
                GuessUI.open();
            }
        };
    }

    static openSolo(): void {
        const existing = document.getElementById('guess-game-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div') as GuessModalEl;
        modal.id = 'guess-game-modal';
        modal.className = 'game-overlay guess-mobile-shell guess-round-overlay open';

        const card = document.createElement('div');
        card.className = 'game-card guess-shell';

        modal.appendChild(card);
        document.body.appendChild(modal);

        const onEsc = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            if (document.getElementById('guess-art-viewer')) return;
            document.removeEventListener('keydown', onEsc);
            modal.remove();
        };
        document.addEventListener('keydown', onEsc);
        modal._onEsc = onEsc;

        const game = new GuessGame({ getGallery });
        GuessUI._renderLoading(card);

        game.startRound().then((ok) => {
            if (!modal.isConnected) return;
            if (!ok) {
                GuessUI._renderError(card, modal);
            } else {
                GuessUI._renderRound(card, modal, game);
            }
        });
    }

    static _renderLoading(card: HTMLDivElement): void {
        card.innerHTML = `
            <div class="guess-loading">
                <div class="guess-spinner"></div>
                <div>Подбираем персонажей...</div>
            </div>
        `;
    }

    static _renderError(card: HTMLDivElement, modal: GuessModalEl): void {
        card.innerHTML = `
            <div class="guess-loading">
                <svg class="guess-error-icon" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 15s1-1.5 3-1.5S15 15 15 15M9 9h.01M15 9h.01"/></svg>
                <div>Недостаточно постов с известными персонажами.<br>Попробуйте снять часть фильтров тегов и попробовать снова.</div>
                <button class="game-btn-secondary" id="guessBackBtn">Назад в меню</button>
            </div>
        `;
        (card.querySelector('#guessBackBtn') as HTMLButtonElement).onclick = () => {
            if (modal._onEsc) document.removeEventListener('keydown', modal._onEsc);
            modal.remove();
            GuessUI.open();
        };
    }

    static _statsHtml(score: number, best: number): string {
        const streak =
            score >= 3
                ? `<div class="guess-chip guess-chip-streak">
                   <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2s4 4.5 4 8a4 4 0 0 1-8 0c0-1.5.5-2.5.5-2.5S6 10 6 14a6 6 0 0 0 12 0c0-5-6-12-6-12z"/></svg>
                   <b>${score} подряд</b>
               </div>`
                : '';
        return `
            <div class="guess-stats">
                <div class="guess-chip guess-chip-score"><span>Счёт</span><b id="guessScoreVal">${score}</b></div>
                ${streak}
                <div class="guess-stats-spacer"></div>
                <div class="guess-chip guess-chip-best"><span>Рекорд</span><b>${best}</b></div>
            </div>
        `;
    }

    static _slotHtml(entry: GuessEntry, side: 'left' | 'right', hiddenCount: boolean): string {
        const total = entry.posts.length || 1;
        const img = postImageUrl(entry.posts[entry.artIndex] || entry.posts[0]);
        const franchise = fallbackFranchise(entry);
        const hidden = total > 1 ? '' : ' guess-art-hidden';
        const nav = `
            <button class="guess-art-nav guess-art-prev${hidden}" data-side="${side}" data-dir="-1" aria-label="Предыдущий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-art-nav guess-art-next${hidden}" data-side="${side}" data-dir="1" aria-label="Следующий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>`;
        const counter = `<div class="guess-art-counter${hidden}" id="guessCounter-${side}">${entry.artIndex + 1} / ${total}</div>`;
        const badge = hiddenCount
            ? '<div class="guess-riddle-badge">Угадай</div>'
            : '<div class="guess-known-badge">Известно</div>';
        const countBlock = hiddenCount
            ? `<div class="guess-count guess-count-hidden" id="guessHiddenCount">? ? ?</div>`
            : `<div class="guess-count">${fmt(entry.count)}</div>`;

        return `
            <div class="guess-slot ${hiddenCount ? 'guess-slot-riddle' : 'guess-slot-known'}">
                <div class="guess-img-wrap" id="guessImgWrap-${side}">
                    <img src="${escapeHtml(img)}" class="guess-img-bg" id="guessImgBg-${side}" aria-hidden="true" alt="">
                    <img src="${escapeHtml(img)}" class="guess-img" id="guessImg-${side}" loading="lazy" alt="">
                    ${badge}${nav}${counter}
                </div>
                <div class="guess-name">${escapeHtml(prettifyTag(entry.tag))}</div>
                <div class="guess-type" id="guessType-${side}">${
            franchise
                ? `<span class="guess-type-chip guess-type-unverified guess-type-pending" title="${escapeHtml(franchise)} (из тегов поста)"><span>${escapeHtml(franchise)}</span></span>`
                : '<span class="guess-type-skeleton"></span>'
        }</div>
                ${countBlock}
                <div class="guess-count-label">постов</div>
            </div>
        `;
    }

    static _renderRound(card: HTMLDivElement, modal: GuessModalEl, game: GuessGame): void {
        const cur = game.current!;
        const hid = game.hidden!;

        card.innerHTML = `
            <div class="guess-header">
                ${GuessUI._statsHtml(game.score, game.best)}
                <button class="game-close-btn guess-close" id="guessCloseBtn">${icon('x', { size: 18 })}</button>
            </div>
            <div class="guess-question">У кого больше постов на Rule34?</div>
            <div class="guess-vs-row">
                ${GuessUI._slotHtml(cur, 'left', false)}
                <div class="guess-vs-badge"><span>VS</span></div>
                ${GuessUI._slotHtml(hid, 'right', true)}
            </div>
            <div class="guess-prompt">
                <span class="guess-prompt-subject">У <b>${escapeHtml(prettifyTag(hid.tag))}</b></span>
                <span class="guess-prompt-question">больше или меньше постов, чем</span>
                <span class="guess-prompt-answer"><span class="guess-prompt-num">${fmt(cur.count)}</span>?</span>
            </div>
            <div class="guess-actions">
                <button class="guess-btn guess-btn-more" id="guessMoreBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
                    Больше
                </button>
                <button class="guess-btn guess-btn-less" id="guessLessBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
                    Меньше
                </button>
            </div>
        `;

        (card.querySelector('#guessCloseBtn') as HTMLButtonElement).onclick = () => {
            if (modal._onEsc) document.removeEventListener('keydown', modal._onEsc);
            modal.remove();
        };

        GuessUI._wireSlot(card, 'left', cur);
        GuessUI._wireSlot(card, 'right', hid);

        const pairs: Array<['left' | 'right', GuessEntry]> = [
            ['left', cur],
            ['right', hid],
        ];
        for (const [side, entry] of pairs) {
            if (entry.posts.length > 1) continue;
            const prevPrimary = (entry.copyrightTags && entry.copyrightTags[0]) || '';
            entry._artsLoaded = false;
            game.ensureArts(entry).then(() => {
                if (game.current !== cur || game.hidden !== hid) return;
                GuessUI._refreshCarousel(card, side, entry);
                const nextPrimary = (entry.copyrightTags && entry.copyrightTags[0]) || '';
                if (nextPrimary && nextPrimary !== prevPrimary) {
                    game.classify(entry).then((res) => {
                        if (side === 'left' && game.current !== cur) return;
                        if (side === 'right' && game.hidden !== hid) return;
                        GuessUI._applyType(card, side, res, entry);
                    });
                }
            });
        }

        game.classify(cur).then((res) => {
            if (game.current !== cur) return;
            GuessUI._applyType(card, 'left', res, cur);
        });
        game.classify(hid).then((res) => {
            if (game.hidden !== hid) return;
            GuessUI._applyType(card, 'right', res, hid);
        });

        const buttons = Array.from(card.querySelectorAll<HTMLButtonElement>('.guess-btn'));
        buttons.forEach((b) => {
            b.onclick = async () => {
                buttons.forEach((x) => (x.disabled = true));
                const direction: 'more' | 'less' = b.id === 'guessMoreBtn' ? 'more' : 'less';
                const result = await game.guess(direction);
                if (!modal.isConnected || !result) return;
                GuessUI._reveal(card, modal, game, result, cur, hid, direction);
            };
        });
    }

    static _wireSlot(card: HTMLDivElement, side: 'left' | 'right', entry: GuessEntry): void {
        const wrap = card.querySelector(`#guessImgWrap-${side}`) as (HTMLElement & { _slotWired?: boolean }) | null;
        if (!wrap || wrap._slotWired) return;
        wrap._slotWired = true;
        wrap.classList.add('guess-img-zoomable');

        wrap.addEventListener('click', (e: MouseEvent) => {
            const nav = (e.target as HTMLElement | null)?.closest('.guess-art-nav') as HTMLElement | null;
            if (nav) {
                e.preventDefault();
                e.stopPropagation();
                const total = entry.posts.length;
                if (total < 2) return;
                const dir = parseInt(nav.dataset.dir || '0', 10);
                entry.artIndex = (entry.artIndex + dir + total) % total;
                GuessUI._refreshCarousel(card, side, entry);
                return;
            }
            const urls = entry.posts.map(postImageUrl).filter(Boolean);
            GuessUI._openViewer(urls, entry.artIndex, prettifyTag(entry.tag));
        });
    }

    static _refreshCarousel(card: HTMLDivElement, side: 'left' | 'right', entry: GuessEntry): void {
        if (!card.isConnected) return;
        const img = card.querySelector(`#guessImg-${side}`);
        const wrap = card.querySelector(`#guessImgWrap-${side}`);
        if (!img || !wrap) return;

        const total = entry.posts.length;
        const url = postImageUrl(entry.posts[entry.artIndex] || entry.posts[0]);
        if (url && img.getAttribute('src') !== url) {
            img.setAttribute('src', url);
            const bg = card.querySelector(`#guessImgBg-${side}`);
            if (bg) bg.setAttribute('src', url);
        }

        const shown = total > 1;
        wrap.querySelectorAll('.guess-art-nav').forEach((b) => b.classList.toggle('guess-art-hidden', !shown));
        const counter = card.querySelector(`#guessCounter-${side}`);
        if (counter) {
            counter.classList.toggle('guess-art-hidden', !shown);
            counter.textContent = `${entry.artIndex + 1} / ${Math.min(total, MAX_ARTS_PER_ENTRY)}`;
        }
    }

    static _openViewer(urls: string[], startIndex: number, title: string): void {
        if (!urls || !urls.length) return;
        const old = document.getElementById('guess-art-viewer');
        if (old) old.remove();

        let index = Math.min(Math.max(startIndex || 0, 0), urls.length - 1);

        const viewer = document.createElement('div');
        viewer.id = 'guess-art-viewer';
        viewer.className = 'guess-viewer';
        viewer.innerHTML = `
            <div class="guess-viewer-bar">
                <span class="guess-viewer-title"></span>
                <span class="guess-viewer-count"></span>
                <button class="guess-viewer-close" aria-label="Закрыть">${icon('x', { size: 18 })}</button>
            </div>
            <img class="guess-viewer-img" alt="">
            ${
                urls.length > 1
                    ? `
            <button class="guess-viewer-nav guess-viewer-prev" data-dir="-1" aria-label="Предыдущий">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-viewer-nav guess-viewer-next" data-dir="1" aria-label="Следующий">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>`
                    : ''
            }
        `;
        document.body.appendChild(viewer);

        const imgEl = viewer.querySelector('.guess-viewer-img') as HTMLImageElement;
        const countEl = viewer.querySelector('.guess-viewer-count');
        (viewer.querySelector('.guess-viewer-title') as HTMLElement).textContent = title || '';

        const paint = () => {
            imgEl.src = urls[index];
            if (countEl) countEl.textContent = urls.length > 1 ? `${index + 1} / ${urls.length}` : '';
        };
        paint();

        const close = () => {
            document.removeEventListener('keydown', onKey);
            viewer.remove();
        };
        const step = (dir: number) => {
            index = (index + dir + urls.length) % urls.length;
            paint();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowLeft') step(-1);
            else if (e.key === 'ArrowRight') step(1);
        };

        (viewer.querySelector('.guess-viewer-close') as HTMLButtonElement).onclick = close;
        viewer.querySelectorAll<HTMLButtonElement>('.guess-viewer-nav').forEach((b) => {
            b.onclick = (e: MouseEvent) => {
                e.stopPropagation();
                step(parseInt(b.dataset.dir || '0', 10));
            };
        });
        viewer.addEventListener('click', (e: MouseEvent) => {
            if (e.target === viewer || e.target === imgEl) close();
        });
        document.addEventListener('keydown', onKey);
    }

    static _applyType(card: HTMLDivElement, side: 'left' | 'right', res: any, entry: GuessEntry): void {
        if (!card.isConnected) return;
        const el = card.querySelector(`#guessType-${side}`) as HTMLElement | null;
        if (!el) return;
        const meta = res && TYPE_META[res.type];
        if (!meta) {
            const fallback = fallbackFranchise(entry);
            if (!fallback) {
                el.innerHTML = '';
                el.classList.add('guess-type-empty');
            } else {
                const chip = el.querySelector('.guess-type-unverified');
                if (chip) chip.classList.remove('guess-type-pending');
            }
            return;
        }
        el.classList.remove('guess-type-empty');
        const title =
            typeof res.title === 'string' &&
            !JUNK_COPYRIGHT_TAGS.has(normalizeTag(res.title)) &&
            !JUNK_COPYRIGHT.has(normalizeTag(res.title))
                ? prettifyTag(res.title)
                : '';
        const label = title || fallbackFranchise(entry) || meta.label;
        const typeKey = res && TYPE_META[res.type] ? res.type : '';
        const resolvedKey = `${typeKey}:${label}`;
        if (el.dataset.resolvedKey === resolvedKey) return;
        el.dataset.resolvedKey = resolvedKey;
        el.innerHTML = `<span class="guess-type-chip guess-type-typed is-resolved" data-type="${escapeHtml(typeKey)}" title="${escapeHtml(label)}">${typeIcon(meta.icon)}<span>${escapeHtml(label)}</span></span>`;
    }

    static _reveal(
        card: HTMLDivElement,
        modal: GuessModalEl,
        game: GuessGame,
        result: GuessResult,
        cur: GuessEntry,
        hid: GuessEntry,
        direction: 'more' | 'less'
    ): void {
        const hiddenCountEl = card.querySelector('#guessHiddenCount');
        const slot = card.querySelector('.guess-slot-riddle');
        const question = card.querySelector('.guess-question');
        const prompt = card.querySelector('.guess-prompt');

        if (hiddenCountEl) {
            hiddenCountEl.textContent = fmt(result.revealed.count);
            hiddenCountEl.classList.remove('guess-count-hidden');
            hiddenCountEl.classList.add(result.correct ? 'guess-count-win' : 'guess-count-lose');
        }
        const badge = card.querySelector('.guess-riddle-badge');
        if (badge) badge.remove();
        const riddleWrap = slot ? slot.querySelector('.guess-img-wrap') : null;
        if (riddleWrap) {
            riddleWrap.querySelector('.guess-result-stamp')?.remove();
            const stamp = document.createElement('div');
            stamp.className = `guess-result-stamp ${result.correct ? 'is-win' : 'is-lose'}`;
            stamp.innerHTML = result.correct
                ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно'
                : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо';
            riddleWrap.appendChild(stamp);
        }
        if (slot) slot.classList.add(result.correct ? 'guess-slot-win' : 'guess-slot-lose');
        card.classList.add(result.correct ? 'guess-card-win' : 'guess-card-lose');

        if (question) {
            question.classList.add(result.correct ? 'guess-verdict-ok' : 'guess-verdict-fail');
            question.innerHTML = result.correct
                ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно! У ${escapeHtml(prettifyTag(hid.tag))} ${result.revealed.count >= cur.count ? 'больше' : 'меньше'}`
                : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо! У ${escapeHtml(prettifyTag(hid.tag))} ${result.revealed.count >= cur.count ? 'больше' : 'меньше'}`;
        }

        const scoreVal = card.querySelector('#guessScoreVal');
        if (scoreVal) scoreVal.textContent = String(result.score);

        card.querySelectorAll('.guess-btn').forEach((b) => b.classList.add('guess-btn-dimmed'));

        if (prompt && result.correct) {
            prompt.innerHTML = `<span class="guess-next-label">Следующий раунд…</span><span class="guess-next-bar"><i></i></span>`;
            prompt.classList.add('guess-next');
        }

        const ready = result.gameOver ? Promise.resolve() : game.prepareNext();

        setTimeout(
            () => {
                if (!modal.isConnected) return;
                if (result.gameOver) {
                    GuessUI._renderGameOver(card, modal, game, result, cur, hid, direction);
                } else {
                    ready.then(() => {
                        if (!modal.isConnected) return;
                        card.classList.remove('guess-card-win', 'guess-card-lose');
                        GuessUI._renderRound(card, modal, game);
                    });
                }
            },
            result.correct ? 1800 : 2200
        );
    }

    static _renderGameOver(
        card: HTMLDivElement,
        modal: GuessModalEl,
        game: GuessGame,
        result: GuessResult,
        cur: GuessEntry,
        hid: GuessEntry,
        direction: 'more' | 'less'
    ): void {
        const isNewBest = game.best === result.score && result.score > 0;
        const prevBest = parseInt(localStorage.getItem('r34_guess_best_score') || '0', 10) || 0;

        card.classList.remove('guess-card-win', 'guess-card-lose');
        card.innerHTML = `
            <div class="guess-header">
                <div></div>
                <button class="game-close-btn guess-close" id="guessCloseBtn2">${icon('x', { size: 18 })}</button>
            </div>
            <div class="guess-gameover">
                <div class="guess-over-icon ${result.poolExhausted || isNewBest ? 'guess-over-icon-win' : ''}">
                    ${
                        result.poolExhausted || isNewBest
                            ? '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h2.5a2.5 2.5 0 0 1 0 5H17M7 5H4.5a2.5 2.5 0 0 0 0 5H7"/></svg>'
                            : '<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 15s1-1.5 3-1.5S15 15 15 15M9 9h.01M15 9h.01"/></svg>'
                    }
                </div>
                <h2 class="guess-over-title">${result.poolExhausted ? 'Персонажи закончились!' : isNewBest ? 'Новый рекорд!' : 'Игра окончена'}</h2>
                <div class="guess-over-sub">${result.poolExhausted ? 'Ты прошёл весь доступный пул' : `Серия оборвалась на ${escapeHtml(prettifyTag(hid.tag))}`}</div>

                <div class="guess-tiles">
                    <div class="guess-tile guess-tile-score"><div class="guess-tile-num">${result.score}</div><div class="guess-tile-label">Счёт</div></div>
                    <div class="guess-tile guess-tile-best"><div class="guess-tile-num">${game.best}</div><div class="guess-tile-label">Рекорд</div></div>
                    <div class="guess-tile"><div class="guess-tile-num">${isNewBest ? prevBest : game.best}</div><div class="guess-tile-label">Было</div></div>
                </div>

                ${
                    result.poolExhausted
                        ? ''
                        : `
                <div class="guess-recap">
                    <div class="guess-recap-title">Последний раунд</div>
                    <div class="guess-recap-row">
                        <div class="guess-recap-side">
                            <div class="guess-recap-thumb"><img src="${escapeHtml(postImageUrl(cur.posts[cur.artIndex] || cur.posts[0]))}" alt=""></div>
                            <div class="guess-recap-info">
                                <div class="guess-recap-name">${escapeHtml(prettifyTag(cur.tag))}</div>
                                <div class="guess-recap-num">${fmt(cur.count)}</div>
                            </div>
                        </div>
                        <div class="guess-recap-verdict">${direction === 'more' ? 'Ты сказал «больше»' : 'Ты сказал «меньше»'}</div>
                        <div class="guess-recap-side guess-recap-side-right">
                            <div class="guess-recap-info">
                                <div class="guess-recap-name">${escapeHtml(prettifyTag(hid.tag))}</div>
                                <div class="guess-recap-num guess-recap-num-win">${fmt(result.revealed.count)}</div>
                            </div>
                            <div class="guess-recap-thumb guess-recap-thumb-win"><img src="${escapeHtml(postImageUrl(hid.posts[hid.artIndex] || hid.posts[0]))}" alt=""></div>
                        </div>
                    </div>
                </div>`
                }

                <div class="guess-over-actions">
                    <button class="game-btn-primary guess-btn-again" id="guessAgainBtn">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                        ${result.poolExhausted ? 'Новый пул' : 'Играть ещё раз'}
                    </button>
                    <button class="game-btn-secondary" id="guessMenuBtn">В меню игр</button>
                </div>
            </div>
        `;
        (card.querySelector('#guessCloseBtn2') as HTMLButtonElement).onclick = () => {
            if (modal._onEsc) document.removeEventListener('keydown', modal._onEsc);
            modal.remove();
        };
        (card.querySelector('#guessAgainBtn') as HTMLButtonElement).onclick = () => {
            const newGame = new GuessGame({ getGallery });
            GuessUI._renderLoading(card);
            newGame.startRound().then((ok) => {
                if (!modal.isConnected) return;
                if (!ok) GuessUI._renderError(card, modal);
                else GuessUI._renderRound(card, modal, newGame);
            });
        };
        (card.querySelector('#guessMenuBtn') as HTMLButtonElement).onclick = () => {
            if (modal._onEsc) document.removeEventListener('keydown', modal._onEsc);
            modal.remove();
            GuessUI.open();
        };
    }
}
