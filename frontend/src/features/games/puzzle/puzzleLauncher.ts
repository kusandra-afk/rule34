import '../../../styles/features/puzzle/puzzleLibrary.css';
import '../../../styles/features/lobby/lobby.css';
import '../../../styles/features/puzzle/puzzleSetup.css';
import '../../../styles/features/puzzle/puzzleLobby.css';
import '../../../styles/features/puzzle/puzzleOnline.css';
import '../../../styles/responsive/puzzle.css';
import '../../../styles/features/puzzle/puzzleResults.css';
import '../../../styles/features/puzzle/puzzleHud.css';
import {
    setActivePuzzleGame,
    setPuzzleGameActive,
    setLoadMorePostsForPuzzle,
} from '../../../shared/state/puzzleState';
import {
    filterEligiblePuzzlePosts,
    getPuzzleGalleryPosts,
    loadMorePuzzleGalleryPosts,
    pickRandomPuzzlePost,
    prefetchRandomPuzzlePool,
    recordRecentPuzzleId,
} from './puzzleGalleryPool';
import { lockPageScroll, releasePageScroll } from '../../../shared/utils/backgroundPause';
import { rememberScrollAt, restoreScroll } from '../../../shared/utils/scrollState';
import { hasCustomTurnConfigured, NETWORK_CONFIG_CHANGED_EVENT } from '../../../shared/config/networkConfig';
/**
 * Puzzle Game Launcher & Menu Component
 */

import { PuzzleGame } from './puzzleGame';
import { PuzzleOnlineManager } from './puzzleOnline';
import { loadResume, clearResume } from './resume';
import { icon } from '../../../shared/utils/icons';
import { getSavedExcludedTags } from '../../../shared/services/serverSync';
import { createGameShellElements, renderShellHeader, renderModeCard, renderKeyWarningBox } from '../gameShell';
import { fetchPuzzleCompleted } from '../../../shared/services/api';

export interface PuzzleServices {
    gallery?: any;
    tagSearch?: any;
    galleryController?: any;
}

let puzzleServices: PuzzleServices = { gallery: null, tagSearch: null, galleryController: null };

export function startPuzzleGame(options: PuzzleServices = {}): void {
    puzzleServices = { ...puzzleServices, ...options };
    const { tagSearch, gallery, galleryController } = puzzleServices;
    const activeTags: string[] = tagSearch
        ? tagSearch.activeTags.filter((t: any) => t.active).map((t: any) => t.value.toLowerCase())
        : [];

    if (activeTags.includes('video')) {
        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.6);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 100000;
            animation: pzFadeIn 0.2s ease-out;
        `;

        const modalContent = document.createElement('div');
        modalContent.style.cssText = `
            background: var(--modal-bg, rgba(4, 5, 9, 0.72));
            color: white;
            padding: 30px 40px;
            border-radius: var(--radius-xl, 28px);
            font-size: 1.2rem;
            font-weight: 500;
            max-width: 500px;
            text-align: center;
            box-shadow: var(--shadow-lg);
            border: 1px solid var(--glass-border);
            backdrop-filter: blur(var(--glass-blur));
            animation: pzSlideUp 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        `;
        modalContent.textContent = "Уберите тэг 'video' из активных тэгов, чтобы играть в пазл!";

        const okBtn = document.createElement('button');
        okBtn.textContent = 'ОК';
        okBtn.style.cssText = `
            margin-top: 25px;
            padding: 12px 35px;
            background: var(--accent, #ff3b6b);
            color: white;
            border: none;
            border-radius: 12px;
            font-size: 1rem;
            font-weight: 600;
            cursor: pointer;
            transition: all 0.2s ease;
            box-shadow: 0 4px 15px var(--accent-glow);
        `;
        okBtn.onmouseover = () => {
            okBtn.style.transform = 'translateY(-2px)';
            okBtn.style.boxShadow = '0 6px 20px var(--accent-glow)';
        };
        okBtn.onmouseout = () => {
            okBtn.style.transform = 'translateY(0)';
            okBtn.style.boxShadow = '0 4px 15px var(--accent-glow)';
        };
        okBtn.onclick = () => {
            modal.style.animation = 'pzFadeOut 0.2s ease-out';
            modalContent.style.animation = 'pzSlideDown 0.2s cubic-bezier(0.4, 0, 0.2, 1)';
            setTimeout(() => modal.remove(), 200);
        };

        modalContent.appendChild(okBtn);
        modal.appendChild(modalContent);
        document.body.appendChild(modal);

        if (!document.getElementById('modal-animations')) {
            const style = document.createElement('style');
            style.id = 'modal-animations';
            style.textContent = `
                @keyframes pzFadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes pzFadeOut { from { opacity: 1; } to { opacity: 0; } }
                @keyframes pzSlideUp { from { transform: translateY(30px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
                @keyframes pzSlideDown { from { transform: translateY(0); opacity: 1; } to { transform: translateY(30px); opacity: 0; } }
            `;
            document.head.appendChild(style);
        }
        return;
    }

    const getEligiblePosts = (): any[] => {
        const currentQuery = tagSearch ? tagSearch.getTagsQuery() : '';
        const allPosts = getPuzzleGalleryPosts(gallery, currentQuery);
        const inactiveTags: string[] = tagSearch
            ? tagSearch.activeTags.filter((t: any) => !t.active).map((t: any) => t.value.toLowerCase())
            : [];
        const excludedTagsSet = new Set([
            ...(getSavedExcludedTags() || []).map((t: string) => t.toLowerCase()),
            ...inactiveTags,
        ]);

        return filterEligiblePuzzlePosts(allPosts, {
            activeTags,
            excludedTags: excludedTagsSet,
        });
    };

    const loadMorePostsForPuzzle = async (forceLoad = false): Promise<boolean> => {
        return loadMorePuzzleGalleryPosts({
            gallery,
            galleryController,
            tagSearch,
            forceLoad,
        });
    };
    const ensureInitialPostsForPuzzle = async (): Promise<boolean> => {
        for (let attempt = 0; attempt < 2; attempt++) {
            const loaded = await loadMorePostsForPuzzle(true);
            if (getEligiblePosts().length > 0) return true;
            if (!loaded) break;
        }
        return getEligiblePosts().length > 0;
    };
    setLoadMorePostsForPuzzle(loadMorePostsForPuzzle);

    const showPuzzleToast = (msg: string, duration = 3500) => {
        const tempErr = document.getElementById('error');
        if (tempErr) {
            tempErr.classList.remove('rate-limit');
            tempErr.textContent = msg;
            tempErr.classList.add('active');
            setTimeout(() => {
                tempErr.classList.remove('active');
            }, duration);
        }
    };

    const getNextPuzzlePost = async (excludePostId: any = null): Promise<any | null> => {
        const fallbackEligible = getEligiblePosts();
        const picked = await pickRandomPuzzlePost({
            gallery,
            tagSearch,
            excludePostId,
            fallbackEligible,
        });
        if (picked) return picked;

        for (let attempt = 0; attempt < 2; attempt++) {
            const loaded = await loadMorePostsForPuzzle(true);
            if (!loaded) break;
            const retry = await pickRandomPuzzlePost({
                gallery,
                tagSearch,
                excludePostId,
                fallbackEligible: getEligiblePosts(),
            });
            if (retry) return retry;
        }
        return null;
    };

    const startResumeGame = (snapshot: any) => {
        const post = snapshot && snapshot.post;
        if (!post) return;

        setPuzzleGameActive(true);
        recordRecentPuzzleId(post.id);
        prefetchRandomPuzzlePool({ gallery, tagSearch, excludePostId: post.id });
        if (getEligiblePosts().length < 15) {
            loadMorePostsForPuzzle();
        }

        const game = new PuzzleGame(
            post,
            null,
            async () => {
                setActivePuzzleGame(null);
                showPuzzleToast('Загружаем новые картинки...', 2000);
                const nextPost = await getNextPuzzlePost(post.id);
                if (nextPost) {
                    startGame(nextPost);
                } else {
                    showPuzzleToast('В галерее больше нет подходящих картинок!', 4000);
                }
            },
            { gallery }
        );
        setActivePuzzleGame(game);

        if (post.width && post.height) {
            game.aspectRatio = post.width / post.height;
        }
        game.targetPieces = snapshot.targetPieces || game.targetPieces;
        game.seamsSeed = snapshot.seamsSeed;
        game._pendingResume = snapshot;
        game.start();

        showPuzzleToast('Продолжаем незаконченный пазл', 2000);
    };

    const startGame = (currentPost: any) => {
        if (!currentPost) {
            showPuzzleToast('Не удалось найти подходящих медиа для пазла!', 4000);
            return;
        }

        setPuzzleGameActive(true);
        clearResume();
        recordRecentPuzzleId(currentPost.id);
        prefetchRandomPuzzlePool({ gallery, tagSearch, excludePostId: currentPost.id });

        if (getEligiblePosts().length < 15) {
            loadMorePostsForPuzzle();
        }

        const game = new PuzzleGame(
            currentPost,
            null,
            async () => {
                setActivePuzzleGame(null);
                const nextPost = await getNextPuzzlePost(currentPost ? currentPost.id : null);
                if (nextPost) {
                    startGame(nextPost);
                } else {
                    showPuzzleToast('В галерее больше нет подходящих картинок!', 4000);
                }
            },
            { gallery }
        );
        setActivePuzzleGame(game);
        game.start();
    };

    const showModeMenu = () => {
        let solvedCount = 0;
        try {
            const solvedIds = JSON.parse(localStorage.getItem('r34_solved_puzzles') || '[]');
            solvedCount = Array.isArray(solvedIds)
                ? new Set(solvedIds.filter((id) => id !== null && id !== undefined && id !== '').map(String)).size
                : 0;
        } catch {
            // ignore
        }

        if (!document.getElementById('puzzle-library-animations')) {
            const style = document.createElement('style');
            style.id = 'puzzle-library-animations';
            style.textContent = `
                @keyframes pzFadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes pzFadeOut { from { opacity: 1; } to { opacity: 0; } }
                @keyframes pzSlideUp { from { transform: translateY(30px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
                @keyframes pzSlideDown { from { transform: translateY(0); opacity: 1; } to { transform: translateY(30px); opacity: 0; } }
            `;
            document.head.appendChild(style);
        }

        const { modal: menuModal, card } = createGameShellElements(
            'puzzle-mode-menu-modal',
            'pzMenuModalTitle',
            'menu'
        );

        card.innerHTML = `
            ${renderShellHeader({
                titleId: 'pzMenuModalTitle',
                titleHtml: 'Пазлы',
                subtitle: 'Соберите картинку из элементов',
                iconHtml: icon('puzzle', { size: 22 }),
                backBtnId: 'pzMenuBackBtn',
                closeBtnId: 'pzMenuCloseBtn',
            })}

            <div class="gm-modal-body custom-scroll">
                <section class="gm-section" id="pzModesSection">
                    <p class="gm-section-title">Выберите режим</p>
                    <div class="gm-modes">
                        ${renderModeCard({
                            id: 'pzStartSoloBtn',
                            variant: 'solo',
                            iconName: 'gamepad',
                            title: 'Одиночный режим',
                            sub: 'Без сети и таймера',
                            desc: 'Собирайте пазлы в своём темпе из любого выбранного арта в галерее.',
                            chipsHtml: `<span class="gm-mode-chip">Решено пазлов: <span id="pzSolvedCountValue">${solvedCount}</span></span>`,
                            ctaLabel: 'Играть',
                        })}
                        ${renderModeCard({
                            id: 'pzStartMultiplayerBtn',
                            variant: 'online',
                            iconName: 'users',
                            title: 'Онлайн режим',
                            sub: 'С друзьями',
                            badge: 'Бета',
                            desc: 'Создайте комнату и соревнуйтесь в скорости или собирайте один пазл вместе.',
                            chipsHtml: '<span class="gm-mode-chip">До 8 игроков</span><span class="gm-mode-chip">Вход по коду</span>',
                            ctaLabel: 'Создать комнату',
                        })}
                    </div>
                </section>

                <p class="gm-intro-note">Пазл собирается из картинки, выбранной в галерее. Играйте сами или позовите друзей в общую комнату.</p>

                ${renderKeyWarningBox('pzKeyWarningTag')}
            </div>
        `;

        menuModal.appendChild(card);
        document.body.appendChild(menuModal);

        const solvedCountValue = menuModal.querySelector<HTMLElement>('#pzSolvedCountValue');
        if (solvedCountValue) {
            void fetchPuzzleCompleted()
                .then((puzzles) => {
                    if (Array.isArray(puzzles)) {
                        solvedCountValue.textContent = String(Math.max(solvedCount, puzzles.length));
                    }
                })
                .catch((error) => {
                    console.error('[Puzzle] Failed to refresh solved puzzle count:', error);
                });
        }

        const resumeSnapshot: any = loadResume();
        if (resumeSnapshot && resumeSnapshot.post) {
            const total = (resumeSnapshot.cols || 0) * (resumeSnapshot.rows || 0);
            const placed =
                total > 0
                    ? (resumeSnapshot.tiles || []).filter(
                          (tile: any) => Number.isInteger(tile.pos) && tile.pos < total
                      ).length
                    : 0;
            const pct = total > 0 ? Math.min(100, Math.round((placed / total) * 100)) : 0;
            const resumeBar = document.createElement('button');
            resumeBar.type = 'button';
            resumeBar.className = 'pz-resume';
            resumeBar.id = 'pzResumeBtn';
            resumeBar.innerHTML = `
                <span class="pz-resume-icon" aria-hidden="true">${icon('play', { size: 18 })}</span>
                <span class="pz-resume-text">
                    <b>Продолжить пазл</b>
                    <small>${placed} из ${total} деталей уже на месте</small>
                    <span class="pz-resume-progress" aria-hidden="true"><span class="pz-resume-progress-fill" style="width:${pct}%"></span></span>
                </span>
                <span class="pz-resume-cta"><span class="pz-resume-cta-text">Продолжить</span> ${icon('chevronRight', { size: 16 })}</span>
            `;
            const bodyEl = card.querySelector('.gm-modal-body');
            const modesSection = card.querySelector('#pzModesSection');
            if (bodyEl && modesSection) bodyEl.insertBefore(resumeBar, modesSection);
            resumeBar.onclick = () => {
                closeMenu(null, true);
                startResumeGame(resumeSnapshot);
            };
        }

        rememberScrollAt('puzzleMenu', window.scrollY || window.pageYOffset || 0);
        lockPageScroll();

        let isClosing = false;

        const onEscClose = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeMenu();
            }
        };
        document.addEventListener('keydown', onEscClose);

        let cleanupNetworkListeners: (() => void) | null = null;
        const closeMenu = (afterClose?: (() => void) | null, immediate = false) => {
            if (isClosing) return;
            isClosing = true;
            document.removeEventListener('keydown', onEscClose);
            cleanupNetworkListeners?.();
            cleanupNetworkListeners = null;
            const finish = () => {
                menuModal.remove();
                releasePageScroll();
                restoreScroll('puzzleMenu');
                if (typeof afterClose === 'function') afterClose();
            };
            if (immediate) {
                finish();
                return;
            }
            menuModal.style.animation = 'pzFadeOut 0.18s ease-out forwards';
            setTimeout(finish, 180);
        };

        (menuModal.querySelector('#pzMenuCloseBtn') as HTMLButtonElement).onclick = () => closeMenu();
        const backBtn = menuModal.querySelector('#pzMenuBackBtn') as HTMLButtonElement | null;
        if (backBtn) {
            backBtn.onclick = () => {
                closeMenu(() => {
                    import('../gameLaunchers')
                        .then(({ openGameChoiceModal, startGuessGame }) => {
                            openGameChoiceModal(startPuzzleGame, startGuessGame);
                        })
                        .catch((error) => {
                            console.error('[Puzzle] Failed to open game menu:', error);
                        });
                }, true);
            };
        }
        menuModal.onclick = (e: MouseEvent) => {
            if (e.target === menuModal) closeMenu();
        };

        // Solo Mode Start
        (menuModal.querySelector('#pzStartSoloBtn') as HTMLButtonElement).onclick = (e) => {
            const btn = e.currentTarget as HTMLButtonElement;
            const originalHtml = btn.innerHTML;

            const launch = (post: any) => {
                closeMenu(null, true);
                startGame(post);
            };

            btn.innerHTML = `<div class="pz-mode-loading"><div class="puzzle-loader-spinner puzzle-loader-spinner-light"></div> <span class="puzzle-loader-text">Поиск пазла...</span></div>`;
            btn.disabled = true;
            (async () => {
                try {
                    let post = await getNextPuzzlePost(null);
                    if (!post) {
                        await ensureInitialPostsForPuzzle();
                        post = await getNextPuzzlePost(null);
                    }
                    if (post) {
                        launch(post);
                    } else {
                        showPuzzleToast(
                            'Не удалось найти подходящие картинки для пазла (видео и вертикальные пропускаются)!',
                            5000
                        );
                        btn.innerHTML = originalHtml;
                        btn.disabled = false;
                    }
                } catch {
                    showPuzzleToast('Ошибка при загрузке картинок для пазла!', 4000);
                    btn.innerHTML = originalHtml;
                    btn.disabled = false;
                }
            })();
        };

        // Multiplayer Mode Start
        const multiBtn = menuModal.querySelector('#pzStartMultiplayerBtn') as HTMLButtonElement;
        const warningTag = menuModal.querySelector('#pzKeyWarningTag') as HTMLElement | null;
        const updateMultiBtnState = () => {
            const hasRelay = hasCustomTurnConfigured();
            multiBtn.classList.remove('is-disabled');
            multiBtn.removeAttribute('aria-disabled');
            multiBtn.title = '';
            if (warningTag) warningTag.style.display = hasRelay ? 'none' : 'flex';
        };
        updateMultiBtnState();
        window.addEventListener(NETWORK_CONFIG_CHANGED_EVENT, updateMultiBtnState);
        window.addEventListener('storage', updateMultiBtnState);
        cleanupNetworkListeners = () => {
            window.removeEventListener(NETWORK_CONFIG_CHANGED_EVENT, updateMultiBtnState);
            window.removeEventListener('storage', updateMultiBtnState);
        };

        multiBtn.onclick = (e) => {
            const btn = e.currentTarget as HTMLButtonElement;
            const originalHtml = btn.innerHTML;

            const launch = (post: any) => {
                closeMenu(null, true);
                const startMultiplayerGameFlow = (p: any) => {
                    setPuzzleGameActive(true);
                    if (p?.id) recordRecentPuzzleId(p.id);
                    prefetchRandomPuzzlePool({ gallery, tagSearch, excludePostId: p?.id ?? null });
                    if (getEligiblePosts().length < 15) {
                        loadMorePostsForPuzzle();
                    }

                    const game = new PuzzleGame(
                        p,
                        null,
                        async () => {
                            setActivePuzzleGame(null);
                            const nextPost = await getNextPuzzlePost(p ? p.id : null);
                            if (nextPost) {
                                startGame(nextPost);
                            } else {
                                showPuzzleToast('В галерее больше нет подходящих картинок!', 4000);
                            }
                        },
                        { gallery }
                    );
                    setActivePuzzleGame(game);

                    if (p && p.width && p.height) {
                        game.aspectRatio = p.width / p.height;
                    }
                    game.onlineManager = new PuzzleOnlineManager(game);
                    game.onlineManager.renderLobbySetupUI();
                };
                startMultiplayerGameFlow(post);
            };

            btn.innerHTML = `<div class="pz-mode-loading"><div class="puzzle-loader-spinner puzzle-loader-spinner-light"></div> <span class="puzzle-loader-text">Поиск пазла...</span></div>`;
            btn.disabled = true;
            (async () => {
                try {
                    let post = await getNextPuzzlePost(null);
                    if (!post) {
                        await ensureInitialPostsForPuzzle();
                        post = await getNextPuzzlePost(null);
                    }
                    if (post) {
                        launch(post);
                    } else {
                        showPuzzleToast(
                            'Не удалось найти подходящие картинки для пазла (видео и вертикальные пропускаются)!',
                            5000
                        );
                        btn.innerHTML = originalHtml;
                        btn.disabled = false;
                    }
                } catch {
                    showPuzzleToast('Ошибка при загрузке картинок для пазла!', 4000);
                    btn.innerHTML = originalHtml;
                    btn.disabled = false;
                }
            })();
        };
    };

    showModeMenu();
}
