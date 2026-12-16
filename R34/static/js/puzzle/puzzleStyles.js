export function injectPuzzleStyles() {
    if (document.getElementById('puzzle-game-styles')) return;
    const style = document.createElement('style');
    style.id = 'puzzle-game-styles';
    style.textContent = `
        /* // ИЗМЕНЕНО: Убран backdrop-filter, добавлен многослойный градиент */
        .puzzle-overlay {
            position: fixed;
            top: 0; left: 0;
            width: 100%; height: 100dvh;
            /* Фон сплошной, а не rgba(...,0.97): сквозь игру не должна
               просвечивать галерея — на светлых темах остаток прозрачности
               читался как «блок игры прозрачный». Градиенты поверх него
               дают тот же вид, но без просвета. */
            background:
                radial-gradient(ellipse at 20% 20%, rgba(139,92,246,0.12), transparent 50%),
                radial-gradient(ellipse at 80% 80%, rgba(236,72,153,0.08), transparent 50%),
                #08090d;
            z-index: 55000;
            display: flex;
            align-items: stretch;
            justify-content: stretch;
            color: #ffffff;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            overflow-y: auto;
            padding: 0;
            box-sizing: border-box;
        }

        /* // ИЗМЕНЕНО: Fullscreen карточка */
        .puzzle-card {
            background: var(--glass-bg-strong);
            border: none;
            border-radius: 0;
            padding: clamp(14px, 2.5vw, 24px);
            padding-bottom: max(clamp(14px, 2.5vw, 24px), env(safe-area-inset-bottom, 20px) + 20px);
            width: 100vw;
            max-width: 100vw;
            height: 100dvh;
            max-height: 100dvh;
            overflow-y: auto;
            box-shadow: none;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: clamp(10px, 1.8vh, 16px);
            position: relative;
            box-sizing: border-box;
            margin: 0;
            backdrop-filter: blur(var(--glass-blur));
            -webkit-backdrop-filter: blur(var(--glass-blur));
        }
        /* // ДОБАВЛЕНО: Декоративная линия сверху */
        .puzzle-card::before {
            content: '';
            position: absolute;
            top: 0; left: 20%; right: 20%;
            height: 1px;
            background: linear-gradient(90deg, transparent, rgba(139,92,246,0.6), transparent);
        }

        /* // Fullscreen puzzle card без ограничений ширины */
        .puzzle-card.size-large { width: 100vw !important; max-width: 100vw !important; }

        .puzzle-header { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-shrink: 0; }
        .puzzle-header-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }

        /* // ИЗМЕНЕНО: Новый градиент заголовка */
        .puzzle-title {
            font-size: 1.35rem; font-weight: 800;
            background: linear-gradient(135deg, var(--accent, #a78bfa), var(--accent-alt, #ec4899), #f59e0b);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0;
            filter: drop-shadow(0 0 12px var(--accent-glow, rgba(167,139,250,0.3)));
        }
        .puzzle-title > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        /* // ИЗМЕНЕНО: Конкретные transition вместо all */
        .puzzle-close {
            background: var(--glass-bg);
            border: 1px solid var(--glass-border);
            color: rgba(255,255,255,0.8);
            border-radius: 50%; width: 36px; height: 36px;
            display: flex; align-items: center; justify-content: center;
            cursor: pointer; font-size: 1.25rem;
            transition: transform 0.2s ease, background 0.2s ease, color 0.2s ease, border-color 0.2s ease;
        }
        .puzzle-close:hover {
            background: var(--accent);
            border-color: var(--accent);
            color: #fff;
            transform: rotate(90deg);
        }

        .puzzle-stats-row { display: flex; gap: 10px; width: 100%; justify-content: center; flex-wrap: wrap; }

        /* Раскладку окна «Статистика пазла» задаёт styles/css/ui.css.
           Здесь раньше лежали дубли этих правил (flex-колонка и grid с
           order/sticky) — они висят глобально и перебивали сетку модалки:
           картинка и блок информации сжимались до ширины своего
           содержимого вместо полной ширины экрана. */

        /* // ИЗМЕНЕНО: Бейджи с цветовыми акцентами */
        .puzzle-badge {
            background: var(--glass-bg);
            border: 1px solid var(--glass-border);
            padding: 6px 12px; border-radius: var(--radius-sm);
            font-size: 0.82rem; font-weight: 600;
            color: rgba(255,255,255,0.9);
            display: flex; align-items: center; gap: 6px;
        }
        #puzzle-timer-badge { border-left: 3px solid var(--accent, #8b5cf6); }
        #puzzle-moves-badge { border-left: 3px solid #3b82f6; }
        #puzzle-record-badge { border-left: 3px solid #f59e0b; }

        .puzzle-mode-selector {
            display: flex; gap: 12px;
            background: var(--glass-bg);
            border: 1px solid var(--glass-border);
            padding: 4px; border-radius: var(--radius-md);
            width: 100%; justify-content: center; flex-shrink: 0;
        }
        .puzzle-mode-btn {
            flex: 1; max-width: 180px;
            background: none; border: none;
            color: rgba(255,255,255,0.65);
            font-size: 0.82rem; font-weight: 700;
            padding: 8px 16px; border-radius: var(--radius-sm);
            cursor: pointer; white-space: nowrap; text-align: center;
            transition: background 0.2s ease, color 0.2s ease, transform 0.15s ease;
        }
        .puzzle-mode-btn:hover { color: #ffffff; background: var(--glass-bg-strong); }
        /* // ИЗМЕНЕНО: Новый градиент активной кнопки */
        .puzzle-mode-btn.active {
            background: var(--accent);
            color: #ffffff;
            box-shadow: 0 4px 12px var(--accent-glow);
        }

        .puzzle-difficulty-selector, .puzzle-shape-selector {
            display: flex; flex-wrap: nowrap; justify-content: flex-start; gap: 10px;
            background: var(--glass-bg);
            border: 1px solid var(--glass-border);
            padding: 6px; border-radius: var(--radius-md);
            width: 100%; overflow-x: auto; flex-shrink: 0;
            -webkit-overflow-scrolling: touch;
        }
        .puzzle-difficulty-selector::-webkit-scrollbar, .puzzle-shape-selector::-webkit-scrollbar { height: 4px; }
        .puzzle-difficulty-selector::-webkit-scrollbar-thumb, .puzzle-shape-selector::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 4px; }

        .puzzle-diff-short { display: none; }
        .puzzle-diff-full { display: inline; }

        .puzzle-diff-btn, .puzzle-shape-btn {
            flex: 0 0 auto; min-width: 70px;
            background: none; border: none;
            color: var(--adaptive-text-main, rgba(255,255,255,0.6));
            opacity: 0.6;
            font-size: 0.8rem; font-weight: 600;
            padding: 8px 12px; border-radius: var(--radius-sm);
            cursor: pointer; white-space: nowrap; text-align: center;
            transition: background 0.2s ease, color 0.2s ease, transform 0.15s ease, opacity 0.2s;
        }
        .puzzle-diff-btn:hover, .puzzle-shape-btn:hover { background: var(--glass-bg-strong); transform: translateY(-1px); opacity: 1; }
        /* // ИЗМЕНЕНО: Новый градиент */
        .puzzle-diff-btn.active, .puzzle-shape-btn.active {
            background: var(--accent);
            color: var(--btn-primary-color, #ffffff);
            opacity: 1;
            box-shadow: 0 2px 12px var(--accent-glow);
        }

        /* // ИЗМЕНЕНО: Доска с неоновым бордером */
        .puzzle-board-container {
            width: 100%;
            max-width: min(92vw, 680px);
            max-height: none !important;
            margin: 0 auto;
            background: var(--dark);
            border: 1px solid var(--glass-border);
            border-radius: var(--radius-lg);
            overflow: visible;
            position: relative;
            box-shadow: var(--shadow-md);
            box-sizing: border-box;
            display: flex; align-items: center; justify-content: center;
            padding: 0; flex-shrink: 0;
        }
        .puzzle-left-panel, .puzzle-right-panel { display: contents; }
        
        .puzzle-header { order: 1; }
        .puzzle-stats-row { order: 2; }
        .puzzle-mode-selector { order: 3; }
        .puzzle-difficulty-selector { order: 4; }
        .puzzle-tray-cols-selector { order: 5; }
        /* Поле «Открыть по ID» и тумблер длинных изображений оставались
           без order, то есть с order: 0 — flex выносил их выше заголовка
           и крестика, и первым на экране оказывалось служебное поле ввода.
           Ставим их в конец блока подготовки (сложность → лоток → выбор
           картинки), но выше доски: это настройка перед сборкой, за ней
           не нужно листать всю игру. */
        .puzzle-id-selector { order: 6; }
        .puzzle-allow-long-container { order: 7; }
        .info-help-box.puzzle-info-warn-box { order: 8; }
        .puzzle-board-container { order: 9; }
        .puzzle-tray { order: 10; }
        .puzzle-controls { order: 11; }

        .puzzle-card.size-large .puzzle-board-container { max-width: min(95vw, 840px); max-height: none !important; }
        @media (min-width: 900px) {
            .puzzle-card.mode-complex { 
                width: 100vw !important; max-width: 100vw !important;
                flex-direction: row;
                align-items: stretch;
                gap: 20px;
                padding: 16px;
                overflow: hidden;
            }
            .puzzle-card.mode-complex .puzzle-left-panel {
                display: flex;
                flex-direction: column;
                flex: 0 0 560px;
                max-width: 560px;
                gap: 12px;
                height: 100%;
                overflow-y: auto;
                padding-right: 8px;
            }
            .puzzle-card.mode-complex .puzzle-left-panel::-webkit-scrollbar { width: 6px; }
            .puzzle-card.mode-complex .puzzle-left-panel::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
            
            .puzzle-card.mode-complex .puzzle-right-panel {
                display: flex;
                flex-direction: column;
                flex: 1;
                height: 100%;
                overflow-y: auto;
                justify-content: flex-start;
                align-items: center;
                padding: 12px;
                box-sizing: border-box;
            }
            .puzzle-card.mode-complex .puzzle-right-panel::-webkit-scrollbar { width: 8px; }
            .puzzle-card.mode-complex .puzzle-right-panel::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }

            .puzzle-card.mode-complex .puzzle-board-container,
            .puzzle-card.size-large .puzzle-board-container { max-width: 100% !important; max-height: none !important; box-sizing: border-box; }
            .puzzle-board-container.desktop-complex {
                max-width: 100% !important;
                box-sizing: border-box;
            }
        }

        .puzzle-board { width: 100%; height: 100%; position: relative; overflow: visible; z-index: 1; }
        /* Контейнер лотка и кнопок: в обычном режиме не создаёт бокс,
           чтобы раскладка осталась прежней. На телефоне для длинных
           картинок он становится sticky-баром (см. .puzzle-card--tall). */
        .puzzle-bottom-dock { display: contents; }
        /* contain — чтобы прокрутка лотка на телефоне не «протекала» в
           страницу под пазлом и не дёргала карточку. */
        .puzzle-tray { overflow: hidden; isolation: isolate; overscroll-behavior: contain; }

        .puzzle-board.intro-mode .puzzle-tile { opacity: 1; filter: none !important; pointer-events: none; }
        .puzzle-board.intro-mode .puzzle-tile-outline,
        .puzzle-board.intro-mode .puzzle-tile-shading { opacity: 0 !important; transition: none !important; }
        .puzzle-board.intro-mode .puzzle-grid-mesh { opacity: 0 !important; transition: none !important; }
        .puzzle-grid-mesh { opacity: 1.0; transition: opacity 1.8s cubic-bezier(0.25, 0.46, 0.45, 0.94); }

        /* // ИЗМЕНЕНО: Убраны transition на left/top, только transform */
        .puzzle-tile.folding-to-tray {
            transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.45s ease-in-out !important;
            will-change: transform, opacity;
            z-index: 100 !important;
        }

        /* // ИЗМЕНЕНО: Убраны transition на left/top, contain без paint/size */
        .puzzle-tile {
            position: absolute;
            box-sizing: border-box;
            cursor: grab;
            overflow: hidden;
            transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease;
            user-select: none;
            touch-action: none;
            z-index: 1;
        }

        /* // ИЗМЕНЕНО: Улучшенный hover */
        .puzzle-tile:hover:not(.selected) {
            z-index: 15;
            transform: translateY(-4px) scale(1.02);
            box-shadow: 0 8px 32px var(--accent-glow), 0 0 0 1px rgba(var(--accent-rgb), 0.25);
        }
        .puzzle-tile.group-hover { z-index: 10; transform: translateY(-2px) scale(1.005); }

        /* // ИЗМЕНЕНО: Улучшенный selected с физичной 3D-тенью */
        .puzzle-tile.selected {
            z-index: 100 !important;
            transform: scale(1.08) translateY(-10px) translateZ(0) !important;
            filter: drop-shadow(0 14px 16px rgba(0, 0, 0, 0.7));
        }
        .puzzle-tile.selected .puzzle-tile-outline path {
            stroke: var(--accent-alt) !important;
            stroke-width: 4px !important;
            opacity: 1 !important;
            animation: puzzle-selected-glow 1.5s ease-in-out infinite;
        }
        @keyframes puzzle-selected-glow {
            0%, 100% { opacity: 0.6; }
            50% { opacity: 1; }
        }
        .puzzle-tile.selected .puzzle-tile-shading {
            background: linear-gradient(135deg, rgba(var(--accent-rgb), 0.4) 0%, rgba(255,255,255,0.15) 50%, rgba(var(--accent-rgb), 0.4) 100%) !important;
            opacity: 1 !important;
        }
        .puzzle-tile.selected .puzzle-tile-img { z-index: 2; }

        /* // ИЗМЕНЕНО: Улучшенный drag-target */
        .puzzle-tile.drag-target {
            z-index: 50 !important;
            transform: scale(1.05) !important;
            box-shadow: 0 0 0 3px var(--accent-glow);
        }

        .puzzle-board.cutting .puzzle-tile { z-index: 2; }
        /* // ИЗМЕНЕНО: Лазерный эффект при разрезании */
        .puzzle-board.cutting .puzzle-tile-outline path {
            stroke: var(--accent-alt) !important;
            stroke-width: 1.5px !important;
            filter: drop-shadow(0 0 4px var(--accent-glow));
        }
        .puzzle-board.won .puzzle-tile {
            touch-action: auto !important;
            pointer-events: none !important;
        }

        /* // ИЗМЕНЕНО: Стили для заблокированной другим игроком детали в coop режиме */
        .puzzle-tile.is-remote-locked {
            cursor: not-allowed !important;
            pointer-events: none !important;
        }
        .puzzle-tile.is-remote-locked .puzzle-tile-outline .stroke-dark,
        .puzzle-tile.is-remote-locked .puzzle-tile-outline .stroke-light,
        .puzzle-tile.is-remote-locked .puzzle-tile-outline path {
            stroke: #f59e0b !important;
            stroke-width: 3px !important;
            opacity: 0.9 !important;
        }
        .puzzle-tile.is-remote-locked .puzzle-tile-shading {
            background: linear-gradient(135deg, rgba(245, 158, 11, 0.4) 0%, rgba(255, 255, 255, 0.1) 50%, rgba(245, 158, 11, 0.4) 100%) !important;
            opacity: 0.8 !important;
        }

        /* // ИЗМЕНЕНО: Flash-анимации оптимизированы для производительности (убраны filter и box-shadow) */
        .puzzle-tile.flash-green {
            z-index: 50 !important;
        }
        .puzzle-tile.flash-green:not(.selected) .puzzle-tile-outline .stroke-dark,
        .puzzle-tile.flash-green:not(.selected) .puzzle-tile-outline .stroke-light,
        .puzzle-tile.flash-green .puzzle-tile-outline path {
            stroke: var(--success) !important;
            stroke-width: 4px !important;
            opacity: 1 !important;
            /* Без сброса задержки обводка нижних рядов перекрашивалась
               через 1.3 с — уже после снятия класса, и вспышки не было. */
            transition-delay: 0s !important;
        }

        /* Упрощённый режим: SVG-контуров у деталей нет, поэтому вспышку
           правильной стыковки рисуем заливкой по форме детали. */
        .puzzle-tile-flash {
            position: absolute;
            inset: 0;
            z-index: 4;
            pointer-events: none;
            background: rgba(74, 222, 128, 0.5);
            opacity: 0;
            transition: opacity 0.12s ease;
        }
        .puzzle-tile.flash-green .puzzle-tile-flash { opacity: 1; }

        /* Разрез в упрощённом режиме: контуров нет, поэтому линии сетки
           поднимаем над деталями и красим акцентом. Иначе нарезка
           выглядела так, будто детали просто уехали в лоток. */
        .puzzle-board.perf-mode.cutting .puzzle-grid-mesh {
            opacity: 1 !important;
            z-index: 5 !important;
            transition: none !important;
        }
        .puzzle-board.perf-mode.cutting .puzzle-grid-mesh line {
            stroke: var(--accent-alt) !important;
            stroke-width: 0.06 !important;
            stroke-dasharray: none !important;
        }

        .puzzle-tile-outline path {
            fill: none;
            transition: stroke 0.3s ease, stroke-width 0.3s ease;
            transition-delay: var(--row-delay, 0s);
            /* Removed expensive drop-shadow filter to resolve rendering lag entirely! */
        }

        /* // ИЗМЕНЕНО: Объемное 3D затенение для реалистичного рельефа */
        .puzzle-tile-shading {
            transition: opacity 0.35s ease;
            transition-delay: var(--row-delay, 0s);
            opacity: 0.85;
            background: linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 50%, rgba(0,0,0,0.28) 100%);
        }
        .puzzle-tile:hover .puzzle-tile-shading { opacity: 1; }

        /* Высококонтрастные bevel-обводки для глубокого 3D рельефа деталей */
        .puzzle-tile:not(.selected) .puzzle-tile-outline .stroke-dark {
            stroke: rgba(0,0,0,0.72) !important;
            stroke-width: var(--stroke-dark-w, 1.8px) !important;
        }
        .puzzle-tile:not(.selected) .puzzle-tile-outline .stroke-light {
            stroke: rgba(255,255,255,0.65) !important;
            stroke-width: var(--stroke-light-w, 2.0px) !important;
        }

        .puzzle-tile-outline {
            position: absolute; top: 0; left: 0; width: 100%; height: 100%;
            pointer-events: none; opacity: 1;
            transition: opacity 0.5s cubic-bezier(0.25, 0.46, 0.45, 0.94);
            transition-delay: var(--row-delay, 0s);
        }

        .puzzle-tile-num {
            position: absolute; top: 50%; left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0,0,0,0.85); color: #ffffff;
            font-size: 0.8rem; font-weight: 800;
            padding: 3px 8px; border-radius: 10px;
            border: 1px solid rgba(255,255,255,0.4);
            pointer-events: none; display: none;
            box-shadow: 0 2px 8px rgba(0,0,0,0.6); z-index: 5;
        }
        .puzzle-tile.show-num .puzzle-tile-num { display: block; }

        .puzzle-controls { width: 100%; display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 4px; flex-shrink: 0; }

        /* // ИЗМЕНЕНО: Конкретные transition */
        .puzzle-btn {
            background: var(--glass-bg);
            border: 1px solid var(--glass-border);
            color: var(--adaptive-text-main, #ffffff); font-weight: 600; font-size: 0.78rem;
            padding: 10px 6px; border-radius: var(--radius-sm); cursor: pointer;
            display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
            transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
            white-space: nowrap;
        }
        .puzzle-btn:hover:not(:disabled) {
            background: var(--glass-bg-strong);
            border-color: var(--glass-border-strong);
            transform: translateY(-2px) scale(1.02);
        }
        .puzzle-btn:active:not(:disabled) { transform: scale(0.96); }
        .puzzle-btn.active-toggle { background: rgba(var(--accent-rgb), 0.2); border-color: var(--accent); color: var(--accent); }
        .puzzle-btn:disabled.active-toggle { opacity: 0.85; }
        .puzzle-btn:disabled { opacity: 0.35; cursor: not-allowed; }
        /* Значки внутри кнопок и HUD: раньше inline-стили в puzzleDom.js. */
        .puzzle-btn > span:first-child {
            display: flex; align-items: center; justify-content: center;
        }
        #puzzle-status-icon {
            display: flex; align-items: center; justify-content: center;
        }
        #puzzle-status-text {
            font-size: 1.1rem; font-weight: 700;
        }
        .puzzle-tray-cols-label > span {
            display: flex; align-items: center; gap: 6px;
        }
        .puzzle-hud-id-badge > span:first-child {
            display: flex; align-items: center;
        }

        /* // ИЗМЕНЕНО: Новый градиент primary */
        .puzzle-btn-primary {
            background: var(--accent);
            border: none;
            box-shadow: 0 4px 12px var(--accent-glow);
            color: var(--btn-primary-color, #fff);
        }
        .puzzle-btn-primary:hover:not(:disabled) {
            background: var(--accent-alt);
            box-shadow: 0 6px 16px var(--accent-glow);
        }

        .puzzle-hint-overlay {
            position: absolute; top: 0; left: 0; width: 100%; height: 100%;
            border-radius: 16px; opacity: 0; visibility: hidden; pointer-events: none;
            transition: opacity 0.25s ease, visibility 0.25s ease;
            z-index: 25; box-sizing: border-box; overflow: hidden;
        }
        .puzzle-hint-overlay.visible { opacity: 0.65; visibility: visible; }
        .puzzle-board-container.hint-active .puzzle-tile { opacity: 0.35; transition: opacity 0.25s ease; }
        .puzzle-tile-img { width: 100%; height: 100%; pointer-events: none; }

        /* // ИЗМЕНЕНО: Win-оверлей с градиентным фоном */
        .puzzle-win-overlay {
            position: absolute; top: 0; left: 0; width: 100%; height: 100%;
            border-radius: var(--radius-lg);
            background: var(--modal-bg);
            border: 1px solid var(--success);
            z-index: 1000;
            display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
            opacity: 0; pointer-events: none;
            transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.3s ease;
            transform: scale(0.95);
            padding: 20px; box-sizing: border-box;
            backdrop-filter: blur(var(--glass-blur));
            -webkit-backdrop-filter: blur(var(--glass-blur));
        }
        .puzzle-win-overlay.visible { opacity: 1; pointer-events: auto; transform: scale(1); }

        /* // ИЗМЕНЕНО: Градиентный заголовок, убрана бесконечная пульсация */
        .puzzle-win-title {
            font-size: 1.6rem; font-weight: 800;
            background: var(--title-gradient);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            filter: drop-shadow(0 0 20px var(--accent-glow));
            text-align: center;
            display: flex; align-items: center; justify-content: center; gap: 10px;
            animation: puzzle-win-appear 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }
        @keyframes puzzle-win-appear {
            0% { transform: scale(0.8); opacity: 0; }
            60% { transform: scale(1.05); opacity: 1; }
            100% { transform: scale(1); opacity: 1; }
        }

        .puzzle-win-text { font-size: 0.9rem; color: rgba(255,255,255,0.9); text-align: center; line-height: 1.5; padding: 0 16px; }

        /* // ИЗМЕНЕНО: Убран backdrop-filter из лоадера */
        .puzzle-loader-overlay {
            position: absolute; top: 0; left: 0; width: 100%; height: 100%;
            background: var(--modal-bg);
            display: flex; flex-direction: column; align-items: center; justify-content: center;
            z-index: 200; border-radius: var(--radius-sm);
            transition: opacity 0.4s ease-in-out, visibility 0.4s ease-in-out;
            backdrop-filter: blur(var(--glass-blur));
            -webkit-backdrop-filter: blur(var(--glass-blur));
            pointer-events: none; opacity: 0; visibility: hidden;
        }
        .puzzle-loader-overlay.active { opacity: 1; visibility: visible; pointer-events: auto; }

        /* // ИЗМЕНЕНО: Новые цвета спиннера */
        .puzzle-loader-spinner {
            width: 54px; height: 54px;
            border: 4px solid rgba(255,255,255,0.08);
            border-left-color: var(--accent, #8b5cf6);
            border-top-color: var(--accent-alt, #ec4899);
            border-radius: 50%;
            animation: puzzle-spin 1.2s cubic-bezier(0.5, 0.1, 0.4, 0.9) infinite;
            margin-bottom: 20px;
            box-shadow: 0 0 20px var(--accent-glow, rgba(139,92,246,0.2));
        }
        .puzzle-loader-text { color: #fff; font-size: 0.95rem; font-weight: 700; margin-bottom: 12px; text-shadow: 0 2px 4px rgba(0,0,0,0.5); letter-spacing: 0.5px; }
        .puzzle-loader-progress-container { width: 220px; height: 8px; background: rgba(255,255,255,0.1); border-radius: 10px; overflow: hidden; box-shadow: inset 0 1px 3px rgba(0,0,0,0.4); }

        /* // ИЗМЕНЕНО: Новый градиент прогресс-бара */
        .puzzle-loader-progress-bar {
            width: 0%; height: 100%;
            background: linear-gradient(90deg, var(--accent, #8b5cf6), var(--accent-alt, #ec4899), #f59e0b);
            background-size: 200% 100%;
            animation: puzzle-progress-shine 2s linear infinite;
            transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }

        @keyframes puzzle-spin { to { transform: rotate(360deg); } }

        @media (max-width: 600px) {
            /* 100vh на телефоне равен экрану без адресной строки: нижний
               ряд кнопок уезжал под неё. 100dvh учитывает живую панель
               браузера, а env() — вырез и полоску жестов. */
            .puzzle-card {
                padding: max(8px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
                border-radius: 0; gap: 8px;
                width: 100%; height: 100dvh; max-height: 100dvh;
            }
            .puzzle-title { font-size: 1.05rem; gap: 6px; }
            .puzzle-close { position: relative; width: 40px; height: 40px; font-size: 1.15rem; }
            .puzzle-close::after, .puzzle-setup-toggle::after { content: ''; position: absolute; inset: -4px; }
            .puzzle-header-actions { gap: 8px; }
            /* На узком экране оборачиваем 4 чипа в две центрированные строки,
               чтобы «Библиотека» не обрезалась за правый край экрана. */
            .puzzle-stats-row { flex-wrap: wrap; gap: 5px; justify-content: center; overflow: visible; flex: 0 0 auto; }
            .puzzle-badge { padding: 4px 8px; font-size: 0.68rem; gap: 4px; flex: 0 0 auto; white-space: nowrap; }
            .puzzle-completed-btn { min-height: 30px; }
            .puzzle-mode-selector, .puzzle-difficulty-selector, .puzzle-shape-selector { gap: 8px; padding: 2px; border-radius: 10px; }
            .puzzle-mode-btn, .puzzle-diff-btn, .puzzle-shape-btn { padding: 6px 8px; font-size: 0.74rem; border-radius: 8px; min-width: 0; flex: 0 0 auto; }
            .puzzle-diff-btn { min-width: 44px; }

            /* Четыре кнопки в один ряд вместо сетки 2×2: освобождает
               ~85px высоты — ровно тот запас, которого не хватало доске. */
            .puzzle-controls { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
            .puzzle-btn { padding: 8px 3px; font-size: 0.66rem; min-height: 46px; border-radius: 10px; gap: 3px; overflow: hidden; }
            .puzzle-win-title { font-size: 1.3rem; }
            .puzzle-win-text { font-size: 0.82rem; }
        }

        /* Кнопка «Настройки» — только на телефоне (см. @media ниже).
           Сложность, лоток, «Открыть по ID» и тумблер длинных картинок
           занимали четыре ряда над доской: доска и лоток уезжали ниже
           экрана, и играть приходилось «через прокрутку», а деталь из
           лотка было видно только вместе с половиной доски. */
        .puzzle-setup-toggle {
            display: none;
            position: relative;
            align-items: center; justify-content: center;
            width: 40px; height: 40px; padding: 0; flex: 0 0 40px;
            order: -1;
            background: var(--glass-bg);
            border: 1px solid var(--glass-border);
            color: rgba(255,255,255,0.8);
            border-radius: 50%; cursor: pointer;
            transition: background 0.2s ease, color 0.2s ease, border-color 0.2s ease, transform 0.15s ease;
        }
        body.can-hover .puzzle-setup-toggle:hover { background: rgba(255,255,255,0.12); color: #fff; border-color: rgba(255,255,255,0.24); }
        .puzzle-setup-toggle:active { transform: scale(0.94); }
        .puzzle-setup-toggle.active {
            background: var(--accent); border-color: var(--accent);
            color: var(--btn-primary-color, #fff);
            box-shadow: 0 0 0 3px rgba(139,92,246,0.18), 0 4px 14px rgba(139,92,246,0.35);
        }

        /* До 900px игра живёт в одноколоночной раскладке (проверка
           isDesktop в updateBoardSize), поэтому панель «Настройки»
           нужна на всех таких ширинах — включая телефон в ландшафте,
           где из-за четырёх строк настроек доска уезжала за экран. */
        @media (max-width: 899px) {
            .puzzle-setup-toggle { display: inline-flex; }
            .puzzle-header { gap: 8px; }
            .puzzle-card { overscroll-behavior: contain; }
            .puzzle-stats-row { gap: 6px; }
            /* Свёрнутые настройки не занимают места: доска и лоток
               помещаются на экран без прокрутки. */
            .puzzle-card:not(.setup-open) .puzzle-difficulty-selector,
            .puzzle-card:not(.setup-open) .puzzle-tray-cols-selector,
            .puzzle-card:not(.setup-open) .puzzle-id-selector,
            .puzzle-card:not(.setup-open) .puzzle-allow-long-container,
            .puzzle-card:not(.setup-open) .puzzle-info-warn-box { display: none; }
            /* Поле на телефоне занимает всю ширину карточки: max-width:
               92vw отрезал по ~8px с каждой стороны, а узкому полю это
               особенно мешало. */
            .puzzle-board-container { max-width: 100% !important; }
            /* Детали лотка больше не упираются в потолок высоты — лоток
               растягивается на весь остаток колонки (flex: 1 в
               updateBoardSize). Жёсткий отступ снизу только оставлял
               пустой зазор между лотком и кнопками. */
            .puzzle-tray { margin-bottom: 0; }

            /* Длинная картинка: доска выше экрана и карточка листается —
               лоток с кнопками прилипает к низу, чтобы деталь и кнопки
               оставались под рукой. В обычном режиме у контейнера
               display: contents (см. createUI), здесь он превращается
               в обычный блок. */
            .puzzle-card.puzzle-card--tall .puzzle-bottom-dock {
                display: flex;
                flex-direction: column;
                gap: 8px;
                order: 10;
                /* У карточки align-items: center — без stretch
                   панель сжалась бы по ширине содержимого. */
                align-self: stretch;
                width: 100%;
                box-sizing: border-box;
                position: sticky;
                bottom: 0;
                z-index: 30;
                padding: 10px 0 calc(2px + env(safe-area-inset-bottom, 0px));
                margin: 0;
                background: linear-gradient(180deg, rgba(8,9,13,0) 0%, rgba(8,9,13,0.94) 18%, rgba(8,9,13,0.99) 100%);
            }

            /* На тач-экранах hover «залипает» после тапа: деталь и кнопка
               остаются приподнятыми и подсвеченными до следующего касания. */
            .puzzle-tile:hover:not(.selected) { transform: none; box-shadow: none; }
            .puzzle-btn:hover:not(:disabled) { transform: none; }

            /* Сложность — как на ПК: один ряд с горизонтальной прокруткой
               и полными подписями «5x5 (25 дет.)». Перенос строк прятал
               половину вариантов и отнимал высоту у доски. */
            .puzzle-difficulty-selector { flex-wrap: nowrap; overflow-x: auto; }
            .puzzle-diff-btn { flex: 0 0 auto; min-width: 70px; }
            .puzzle-diff-full { display: inline; }
            .puzzle-diff-short { display: none; }
        }
        .puzzle-tray-cols-selector select option { background: var(--modal-bg, #1a1a2e); color: var(--adaptive-text-main, #ffffff); padding: 4px 8px; }
        .puzzle-tray-cols-selector select:focus { border-color: rgba(139,92,246,0.6); box-shadow: 0 0 8px rgba(139,92,246,0.2); }
    `;
    document.head.appendChild(style);
}

// ============================================================
// // ИЗМЕНЕНО: createUI — статус-индикатор, прогресс-бар, трей
// ============================================================
