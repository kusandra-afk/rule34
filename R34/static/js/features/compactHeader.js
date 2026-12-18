/* Compact search header and scroll behavior. */

export function initCompactHeader({ tagInput }) {
// Панель поиска: ручного сворачивания стрелкой больше нет — панель
// сама уезжает при прокрутке вниз и возвращается при прокрутке вверх
// (см. «Умная шапка» ниже). Осталось только найти контейнер и панель.
const searchContainer = document.getElementById('searchContainer');
const searchBlock = document.getElementById('searchBlock');

// ── Умная шапка по направлению скролла (ПК и телефоны) ──────────
// Вниз по ленте — полная панель уезжает, вместо неё узкая полоска
// с лупой и активными тегами. Вверх — панель возвращается.
// Клик по полоске, фокус на поиске или Esc-очистка — раскрывают сразу.
// Работает одинаково на ПК и на телефоне.
if (searchContainer && searchBlock) {
    const miniBar = document.getElementById('searchMiniBar');
    const miniTags = document.getElementById('searchMiniTags');
    const miniWrap = document.getElementById('searchMiniBarWrap');
    const miniActions = document.getElementById('miniActions');
    const filtersBtn = document.getElementById('searchFiltersBtn');
    const HIDE_DELTA = 8;      // порог, чтобы не дёргать на микроскролле
    const HIDE_AFTER = 120;    // ниже этого от верха не прячем вовсе

    const isTouchDevice = () => (
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
        || (navigator.maxTouchPoints || 0) > 0
    );

    // Настройки поведения шапки (вкладка «Оформление»).
    const readSettings = () => {
        const behavior = localStorage.getItem('r34_header_behavior') || 'smart';
        const thresholdKey = localStorage.getItem('r34_header_reveal_threshold') || 'auto';
        const touchOnly = localStorage.getItem('r34_header_touch_only') !== 'false';
        const twoStep = localStorage.getItem('r34_header_two_step') === 'true';
        const thresholds = { small: 16, medium: 60, large: 120 };
        let revealThreshold = thresholds[thresholdKey];
        if (!revealThreshold) revealThreshold = isTouchDevice() ? 60 : 24;
        return { behavior, revealThreshold, touchOnly, twoStep };
    };

    let settings = readSettings();

    // ── Быстрый доступ к режимам в свёрнутой шапке (ПК) ─────────────
    // Табы «Галерея / Избранное / Настройки» уезжают вместе с шапкой,
    // поэтому при скролле их иконки показываются рядом с полоской поиска.
    // Кнопки не дублируют разметку: иконка берётся из существующего таба,
    // клик прокидывается в него же, а состояние .active подхватывается.
    const miniActionButtons = [];

    const syncMiniActions = () => {
        miniActionButtons.forEach(({ btn, source }) => {
            btn.classList.toggle('active', source.classList.contains('active'));
        });
    };

    if (miniActions) {
        [
            { id: 'modeGalleryBtn', label: 'Галерея' },
            { id: 'modeProfileBtn', label: 'Избранное' },
            { id: 'openGamesBtn', label: 'Игры' },
            { id: 'settingsBtn', label: 'Настройки' }
        ].forEach(({ id, label }) => {
            const source = document.getElementById(id);
            if (!source) return;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'r34-mini-action';
            btn.title = label;
            btn.setAttribute('aria-label', label);

            const svg = source.querySelector('svg');
            btn.innerHTML = svg ? svg.outerHTML : label;

            btn.addEventListener('click', (e) => {
                // Клик не должен доходить до document: глобальный обработчик
                // «клик вне окна» иначе сразу закроет только что открытые
                // настройки (кнопка-дубль находится вне модалки).
                e.stopPropagation();
                source.dispatchEvent(new MouseEvent('click', { bubbles: false, cancelable: true }));
                requestAnimationFrame(syncMiniActions);
            });

            miniActions.appendChild(btn);
            miniActionButtons.push({ btn, source });
        });

        // Если режим поменяли не отсюда (нижняя навигация, хоткеи, профиль),
        // подсветка в полоске должна остаться правдивой.
        if (typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(syncMiniActions);
            ['modeGalleryBtn', 'modeProfileBtn'].forEach(id => {
                const el = document.getElementById(id);
                if (el) observer.observe(el, { attributes: true, attributeFilter: ['class'] });
            });
        }
        syncMiniActions();
    }

    let lastScrollY = window.scrollY;
    let ticking = false;
    let hidden = false;
    let peek = false;
    let compactOpen = false;
    let touchActive = false;
    let accumulatedScrollDelta = 0;

    const readActiveTagsText = () => {
        if (!miniTags) return;
        const tags = document.querySelectorAll('#activeTags .tag');
        if (!tags.length) {
            miniTags.textContent = 'Все посты';
            return;
        }
        const parts = [];
        tags.forEach(t => {
            const label = (t.textContent || '').trim().replace(/\s+/g, ' ');
            if (!label) return;
            const excluded = t.classList.contains('inactive') || t.classList.contains('tag-exclude');
            parts.push((excluded ? '-' : '') + label);
        });
        miniTags.textContent = parts.join(' · ');
    };

    // «Плавающая» шапка: контейнер прилип к верху вьюпорта (position:
    // sticky сработал). Только в этом состоянии список тегов ограничен по
    // высоте и скроллится внутри себя — иначе панель уходила бы за экран.
    // Пока шапка на своём месте в потоке, теги могут занимать сколько
    // угодно места: они просто раздвигают ленту, ничего не перекрывая.
    //
    // Порог «прилип» считаем по положению контейнера в документе (offsetTop),
    // пока он ещё не прилип: после этого offsetTop следует за прокруткой.
    // Ограничение тегов уменьшает панель. При включении класса сохраняем
    // исходную высоту контейнера, чтобы контент галереи не подпрыгивал.
    let floatingThreshold = Infinity;

    const docTop = (el) => {
        let y = 0;
        let node = el;
        while (node) {
            y += node.offsetTop || 0;
            node = node.offsetParent;
        }
        return y;
    };

    let cachedStickyOffset = parseFloat(getComputedStyle(searchContainer).top) || 0;

    const updateFloatingState = () => {
        // offsetParent === null — контейнер скрыт (режим «Избранное»):
        // оставляем прежний порог, чтобы возврат в галерею не мигал.
        // После прилипания offsetTop уже меняется вместе с scrollY,
        // поэтому порог обновляется только до достижения sticky-позиции.
        if (searchContainer.offsetParent && window.scrollY <= floatingThreshold + 0.5) {
            floatingThreshold = Math.max(0, docTop(searchContainer) - cachedStickyOffset);
        }
        const stuck = window.scrollY > floatingThreshold + 0.5;
        const isFloating = searchContainer.classList.contains('is-floating');
        if (stuck && !isFloating) {
            searchContainer.style.minHeight = `${searchContainer.getBoundingClientRect().height}px`;
            searchContainer.classList.add('is-floating');
        } else if (!stuck && isFloating) {
            searchContainer.classList.remove('is-floating');
            searchContainer.style.removeProperty('min-height');
        }
    };

    const refreshStickyMetrics = () => {
        cachedStickyOffset = parseFloat(getComputedStyle(searchContainer).top) || 0;
        updateFloatingState();
    };

    const setHidden = (next) => {
        if (hidden === next) return;
        hidden = next;
        searchContainer.classList.toggle('is-scrolled-away', next);
        if (next) {
            peek = false;
            searchContainer.classList.remove('is-peek');
        }
        if (miniWrap) {
            miniWrap.classList.toggle('is-visible', next);
        }
        if (miniBar) {
            if (next) readActiveTagsText();
            miniBar.classList.toggle('is-visible', next);
            miniBar.setAttribute('aria-hidden', String(!next));
        }
        if (miniActions) {
            miniActions.setAttribute('aria-hidden', String(!next));
        }
    };

    const setPeek = (next) => {
        if (next) setHidden(false);
        peek = next;
        searchContainer.classList.toggle('is-peek', next);
    };

    const revealBlock = () => {
        setHidden(false);
        setPeek(false);
        lastScrollY = window.scrollY;
        accumulatedScrollDelta = 0;
        updateFloatingState();
    };

    // Двухступенчатое раскрытие: сначала компактная строка поиска,
    // полный блок с тегами — по кнопке «Показать фильтры».
    const revealStep = () => {
        if (settings.twoStep) {
            setPeek(true);
            lastScrollY = window.scrollY;
            accumulatedScrollDelta = 0;
            updateFloatingState();
        } else {
            revealBlock();
        }
    };

    // Пока пользователь работает с самой панелью, «умная шапка» не должна
    // её прятать. Клик внутри панели и сворачивание группы тегов меняют
    // высоту документа (список тегов схлопывается анимацией ~0.4s), и
    // браузер подтягивает прокрутку — для обработчика ниже это выглядит
    // как рывок вниз на десятки пикселей, и панель уезжала прямо из-под
    // курсора. holdPanelOpen() гасит ровно это окно, а жест пользователя
    // (колесо, свайп) снова прячет панель, как только оно истечёт.
    let suppressHideUntil = 0;

    const holdPanelOpen = () => {
        suppressHideUntil = performance.now() + 800;
        lastScrollY = window.scrollY;
        accumulatedScrollDelta = 0;
    };

    const onScroll = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            ticking = false;

            const y = window.scrollY;
            const delta = y - lastScrollY;

            // В режимах «всегда компактная» и «всегда открыта» шапка
            // не прячется по скроллу — только следим за прилипанием.
            if (settings.behavior === 'compact' || settings.behavior === 'always') {
                lastScrollY = y;
                updateFloatingState();
                return;
            }

            // Панель только что трогали: прокрутка ниже — не жест
            // пользователя, а подстройка после смены высоты панели.
            // Просто выравниваем отсчёт, чтобы следующий настоящий скролл
            // считался от нового положения.
            if (performance.now() < suppressHideUntil) {
                accumulatedScrollDelta = 0;
                lastScrollY = y;
                updateFloatingState();
                return;
            }

            // В самом верху страницы панель всегда видна
            if (y <= HIDE_AFTER) {
                if (hidden || peek) revealBlock();
                accumulatedScrollDelta = 0;
                lastScrollY = y;
                updateFloatingState();
                return;
            }

            // Пока пользователь печатает (особенно на телефоне, когда
            // открыта клавиатура), панель не прячем — иначе поле ввода
            // уезжает из-под пальца. Обратное раскрытие работает всегда.
            const inputFocused = tagInput && document.activeElement === tagInput;

            if (inputFocused && delta > 0) {
                accumulatedScrollDelta = 0;
            } else if (delta !== 0) {
                // Суммируем мелкие шаги одного направления — при медленном скролле
                // движение за кадр часто меньше порога переключения.
                if (Math.sign(delta) !== Math.sign(accumulatedScrollDelta)) {
                    accumulatedScrollDelta = delta;
                } else {
                    accumulatedScrollDelta += delta;
                }
            }

            if (accumulatedScrollDelta > HIDE_DELTA && !hidden && !inputFocused) {
                // Скролл вниз — прячем
                setHidden(true);
                accumulatedScrollDelta = 0;
            } else if (accumulatedScrollDelta < -settings.revealThreshold && hidden) {
                // Скролл вверх — показываем. В режиме «только по нажатию»
                // авто-раскрытия нет; на телефоне при «только пальцем»
                // игнорируем инерционный докрут после отпускания пальца.
                const inertiaBlocked = settings.touchOnly && isTouchDevice() && !touchActive;
                if (settings.behavior === 'smart' && !inertiaBlocked) {
                    revealStep();
                    accumulatedScrollDelta = 0;
                }
            }

            lastScrollY = y;
            updateFloatingState();
        });
    };

    // Применяем выбранный режим шапки (в т.ч. после смены в настройках).
    const applyMode = () => {
        const behavior = settings.behavior;
        searchContainer.classList.toggle('is-compact', behavior === 'compact');
        if (behavior !== 'compact') {
            compactOpen = false;
            searchContainer.classList.remove('is-compact-open');
        } else {
            searchContainer.classList.toggle('is-compact-open', compactOpen);
        }

        if (behavior === 'compact' || behavior === 'always') {
            setHidden(false);
            setPeek(false);
        } else {
            revealBlock();
        }

        lastScrollY = window.scrollY;
        accumulatedScrollDelta = 0;
        updateFloatingState();
    };

    const refreshFloating = () => {
        if (searchContainer.classList.contains('is-floating')) {
            searchContainer.classList.remove('is-floating');
            searchContainer.style.removeProperty('min-height');
        }
        updateFloatingState();
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', refreshStickyMetrics, { passive: true });

    // Отслеживаем палец: на телефоне раскрытие по инерции отключается.
    window.addEventListener('touchstart', () => { touchActive = true; }, { passive: true });
    window.addEventListener('touchend', () => {
        touchActive = false;
        accumulatedScrollDelta = 0;
    }, { passive: true });
    window.addEventListener('touchcancel', () => {
        touchActive = false;
        accumulatedScrollDelta = 0;
    }, { passive: true });

    window.addEventListener('r34:header-settings-changed', () => {
        settings = readSettings();
        applyMode();
    });

    // Любое взаимодействие с панелью (клик по тегу, по полю, по шапке
    // группы, фокус в поле) держит её раскрытой — см. holdPanelOpen.
    if (searchContainer) {
        searchContainer.addEventListener('pointerdown', holdPanelOpen, { passive: true });
        searchContainer.addEventListener('click', holdPanelOpen, { passive: true });
        searchContainer.addEventListener('focusin', holdPanelOpen);
    }

    // Клик по полоске — раскрыть панель (или компактную строку при
    // двухступенчатом раскрытии). Фокус пользователь поставит сам.
    if (miniBar) {
        miniBar.addEventListener('click', () => {
            revealStep();
            // tagInput.focus() намеренно не вызываем: на телефоне это сразу
            // открывает клавиатуру и сдвигает экран, хотя пользователь мог
            // хотеть просто посмотреть, что в поиске. Тап по самому полю —
            // его дело.
        });
    }

    // Кнопка фильтров: в компактном режиме разворачивает/сворачивает
    // полный блок, в двухступенчатом — раскрывает теги и фильтры.
    if (filtersBtn) {
        filtersBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (settings.behavior === 'compact') {
                compactOpen = !compactOpen;
                searchContainer.classList.toggle('is-compact-open', compactOpen);
                refreshFloating();
            } else {
                revealBlock();
            }
        });
    }

    // Фокус в поле поиска всегда возвращает панель
    if (tagInput) {
        tagInput.addEventListener('focus', revealBlock);
    }

    // Esc в поле — снять фокус и вернуть панель
    if (tagInput) {
        tagInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                tagInput.blur();
                revealBlock();
            }
        });
    }

    // Держим текст в полоске в актуальном состоянии: теги добавляются,
    // удаляются и переключаются включ/исключ — обновляем по факту.
    const activeTagsEl = document.getElementById('activeTags');
    if (activeTagsEl && miniTags) {
        const refreshMiniTags = () => { if (hidden) readActiveTagsText(); };
        if (typeof MutationObserver !== 'undefined') {
            new MutationObserver(refreshMiniTags).observe(activeTagsEl, {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: ['class']
            });
        }
    }

    applyMode();
}
}
