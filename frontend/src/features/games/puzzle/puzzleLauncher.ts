import {
    setActivePuzzleGame,
    setPuzzleGameActive,
    setForceLoadPosts,
    setLoadMorePostsForPuzzle,
} from '../../../app/state/puzzleState';
import { lockPageScroll, releasePageScroll } from '../../../shared/utils/backgroundPause';
import { rememberScrollAt, restoreScroll } from '../../../shared/utils/scrollState';
/**
 * Puzzle Game Launcher & Menu Component
 */

import { PuzzleGame } from './puzzleGame';
import { PuzzleOnlineManager } from './puzzleOnline';
import { loadResume, clearResume } from './resume';
import { icon } from '../../../shared/utils/icons';
import { getSavedExcludedTags } from '../../../app/init/initServerSync';
import { createGameShellElements, renderShellHeader, renderModeCard, renderKeyWarningBox } from '../gameShell';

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
        const isFavActive = gallery && gallery.isFavoritesActive;
        const allPosts: any[] =
            gallery && Array.isArray(isFavActive ? gallery.favoritesPosts : gallery.currentPosts)
                ? isFavActive
                    ? gallery.favoritesPosts
                    : gallery.currentPosts
                : [];
        const isVideo = (p: any) => p.file_url && (p.file_url.endsWith('.webm') || p.file_url.endsWith('.mp4'));
        const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
        const isTooTall = (p: any) => {
            if (allowLong) return false;
            return p.width && p.height && p.height / p.width > 2.8;
        };

        const inactiveTags: string[] = tagSearch
            ? tagSearch.activeTags.filter((t: any) => !t.active).map((t: any) => t.value.toLowerCase())
            : [];
        const excludedTagsSet = new Set([
            ...(getSavedExcludedTags() || []).map((t: string) => t.toLowerCase()),
            ...inactiveTags,
        ]);

        return allPosts.filter((p) => {
            if (!p || !p.file_url || isVideo(p) || isTooTall(p)) return false;

            if (p.tags) {
                const postTags = String(p.tags)
                    .split(' ')
                    .filter(Boolean)
                    .map((t) => t.toLowerCase());
                const postTagsSet = new Set(postTags);

                for (const t of activeTags) {
                    if (!postTagsSet.has(t)) {
                        return false;
                    }
                }

                for (const t of postTags) {
                    if (excludedTagsSet.has(t)) {
                        return false;
                    }
                }
            } else if (activeTags.length > 0) {
                return false;
            }

            return true;
        });
    };

    const loadMorePostsForPuzzle = async (forceLoad = false): Promise<boolean> => {
        if (!galleryController) return false;
        if (galleryController.loading || galleryController.reachedEnd) return false;
        const modeGalleryBtn = document.getElementById('modeGalleryBtn');
        if (modeGalleryBtn && !modeGalleryBtn.classList.contains('active')) {
            return false;
        }
        if (forceLoad) {
            setForceLoadPosts(true);
        }
        galleryController.page++;
        try {
            const currentQuery = tagSearch ? tagSearch.getTagsQuery() : '';
            await galleryController.loadPosts(currentQuery, true);
            setForceLoadPosts(false);
            return true;
        } catch (e) {
            console.error('Failed to load more posts for puzzle:', e);
            setForceLoadPosts(false);
            return false;
        }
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

    const getUnsolvedPost = (excludePostId: any = null) => {
        const eligible = getEligiblePosts();
        let solvedIds: any[] = [];
        try {
            solvedIds = JSON.parse(localStorage.getItem('r34_solved_puzzles') || '[]');
        } catch {
            // ignore
        }

        let unsolved = eligible.filter((p) => p && p.id && !solvedIds.includes(p.id) && p.id !== excludePostId);
        if (unsolved.length === 0) {
            unsolved = eligible.filter((p) => p && p.id !== excludePostId);
        }
        if (unsolved.length === 0) {
            unsolved = eligible;
        }
        if (unsolved.length === 0) return null;
        const idx = Math.floor(Math.random() * unsolved.length);
        return unsolved[idx];
    };

    const startResumeGame = (snapshot: any) => {
        const post = snapshot && snapshot.post;
        if (!post) return;

        setPuzzleGameActive(true);
        if (getEligiblePosts().length < 15) {
            loadMorePostsForPuzzle();
        }

        const game = new PuzzleGame(
            post,
            null,
            async () => {
                setActivePuzzleGame(null);
                loadMorePostsForPuzzle();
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

        if (getEligiblePosts().length < 15) {
            loadMorePostsForPuzzle();
        }

        const game = new PuzzleGame(
            currentPost,
            null,
            async () => {
                setActivePuzzleGame(null);
                loadMorePostsForPuzzle();

                const nextPost = getUnsolvedPost(currentPost ? currentPost.id : null);
                if (nextPost) {
                    startGame(nextPost);
                } else {
                    showPuzzleToast('Загружаем новые картинки...', 2500);
                    await loadMorePostsForPuzzle(true);
                    const retryPost = getUnsolvedPost(currentPost ? currentPost.id : null);
                    if (retryPost) {
                        startGame(retryPost);
                    } else {
                        showPuzzleToast('В галерее больше нет подходящих картинок!', 4000);
                    }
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
            solvedCount = solvedIds.length;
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

        let cleanupMeteredListeners: (() => void) | null = null;
        const closeMenu = (afterClose?: (() => void) | null, immediate = false) => {
            if (isClosing) return;
            isClosing = true;
            document.removeEventListener('keydown', onEscClose);
            cleanupMeteredListeners?.();
            cleanupMeteredListeners = null;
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

            const initialEligible = getEligiblePosts();
            if (initialEligible.length === 0) {
                btn.innerHTML = `<div class="pz-mode-loading"><div class="puzzle-loader-spinner puzzle-loader-spinner-light"></div> <span class="puzzle-loader-text">Загрузка галереи...</span></div>`;
                btn.disabled = true;
                showPuzzleToast('В галерее пусто, автоматически подгружаем картинки для пазла...', 4000);
                (async () => {
                    try {
                        const currentQuery = tagSearch ? tagSearch.getTagsQuery() : '';
                        if (galleryController) {
                            await galleryController.immediateLoadPosts(currentQuery, false);
                        }
                        const loadedEligible = getEligiblePosts();
                        if (loadedEligible.length > 0) {
                            launch(getUnsolvedPost(null));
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
            } else {
                btn.innerHTML = `<div class="pz-mode-loading"><div class="puzzle-loader-spinner puzzle-loader-spinner-light"></div> <span class="puzzle-loader-text">Поиск пазла...</span></div>`;
                btn.disabled = true;
                setTimeout(() => {
                    const post = getUnsolvedPost(null);
                    if (post) {
                        launch(post);
                    } else {
                        showPuzzleToast('Не удалось найти подходящий пазл!', 4000);
                        btn.innerHTML = originalHtml;
                        btn.disabled = false;
                    }
                }, 100);
            }
        };

        // Multiplayer Mode Start
        const multiBtn = menuModal.querySelector('#pzStartMultiplayerBtn') as HTMLButtonElement;
        const warningTag = menuModal.querySelector('#pzKeyWarningTag') as HTMLElement | null;
        const updateMultiBtnState = () => {
            const key =
                localStorage.getItem('r34_metered_key') ||
                localStorage.getItem('gameMeteredKey') ||
                localStorage.getItem('hlMeteredKey');
            multiBtn.classList.remove('is-disabled');
            multiBtn.removeAttribute('aria-disabled');
            multiBtn.title = '';
            if (warningTag) warningTag.style.display = key ? 'none' : 'flex';
        };
        updateMultiBtnState();
        window.addEventListener('r34:metered-key-changed', updateMultiBtnState);
        window.addEventListener('storage', updateMultiBtnState);
        cleanupMeteredListeners = () => {
            window.removeEventListener('r34:metered-key-changed', updateMultiBtnState);
            window.removeEventListener('storage', updateMultiBtnState);
        };

        multiBtn.onclick = (e) => {
            const btn = e.currentTarget as HTMLButtonElement;
            const originalHtml = btn.innerHTML;

            const launch = (post: any) => {
                closeMenu(null, true);
                const startMultiplayerGameFlow = (p: any) => {
                    setPuzzleGameActive(true);
                    if (getEligiblePosts().length < 15) {
                        loadMorePostsForPuzzle();
                    }

                    const game = new PuzzleGame(
                        p,
                        null,
                        async () => {
                            setActivePuzzleGame(null);
                            loadMorePostsForPuzzle();

                            const nextPost = getUnsolvedPost(p ? p.id : null);
                            if (nextPost) {
                                startGame(nextPost);
                            } else {
                                showPuzzleToast('Загружаем новые картинки...', 2500);
                                await loadMorePostsForPuzzle(true);
                                const retryPost = getUnsolvedPost(p ? p.id : null);
                                if (retryPost) {
                                    startGame(retryPost);
                                } else {
                                    showPuzzleToast('В галерее больше нет подходящих картинок!', 4000);
                                }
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

            const initialEligible = getEligiblePosts();
            if (initialEligible.length === 0) {
                btn.innerHTML = `<div class="pz-mode-loading"><div class="puzzle-loader-spinner puzzle-loader-spinner-light"></div> <span class="puzzle-loader-text">Загрузка галереи...</span></div>`;
                btn.disabled = true;
                showPuzzleToast('В галерее пусто, автоматически подгружаем картинки для пазла...', 4000);
                (async () => {
                    try {
                        const currentQuery = tagSearch ? tagSearch.getTagsQuery() : '';
                        if (galleryController) {
                            await galleryController.immediateLoadPosts(currentQuery, false);
                        }
                        const loadedEligible = getEligiblePosts();
                        if (loadedEligible.length > 0) {
                            launch(getUnsolvedPost(null));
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
            } else {
                launch(getUnsolvedPost(null));
            }
        };
    };

    showModeMenu();
}
