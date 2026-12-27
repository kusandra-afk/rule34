/**
 * Служебная панель (DEV) — метрики ленты и сети прямо в странице.
 *
 * Зачем: DevTools есть не везде. На телефоне открыть их нельзя вообще, а
 * именно там «тормозит» и «видео не грузится» — то есть панель нужна ровно в
 * том окружении, где инструментов разработчика нет.
 *
 * Что показывает: FPS и просадки кадров, память/размер DOM, состояние ленты
 * (режим, карточки, отрисовано, видео, колонки, предзагрузка), сеть (сколько
 * запросов, сколько упало, среднее и последнее время), журнал ошибок и
 * самопроверку — 13 живых проверок страницы и API, каждая с пояснением.
 *
 * Где видно: только при включённом переключателе в настройках или по
 * Ctrl+Shift+D; прячется только в полноэкранном просмотре поста, в неактивной
 * вкладке ничего не считает. В мини-играх и лобби панель остаётся на экране —
 * она выше их оверлеев и мешает только до тех пор, пока её не оттащат.
 *
 * ПК: карточка в правом нижнем углу, перетаскивается за заголовок, место
 * запоминается. Телефон: нижний лист на всю ширину (по умолчанию свёрнут в
 * круглый значок DEV, чтобы не закрывать ленту), тащится пальцем за заголовок,
 * место тоже запоминается.
 */

import '../../styles/features/devtools/devpanel.css';
import { t as i18n, getLanguage } from '../../shared/i18n/i18n';
import { copyText } from '../../shared/utils/clipboard';
import { apiFetch } from '../../shared/services/backend';
import { buildDevPanelSkeleton } from './devPanelSkeleton';
import { _selfTestChecks, _waitForMedia, isVideoPost, type SelfTestContext } from './devPanelSelfTest';
import { buildReport, fmtMb, staticVersions } from './devPanelReport';
import type {
    CardWithPost,
    DevGalleryLike,
    DevPanelNodes,
    DevPanelOptions,
    DragState,
    NetState,
    PerformanceMemory,
    R34RequestInit,
    SelfTestResult,
    SelfTestState,
    SelfTestVerdict,
} from './devPanelTypes';
export type { DevGalleryLike, DevGalleryPost, DevPanelOptions } from './devPanelTypes';

const ENABLED_KEY = 'r34_dev_mode';
const POS_KEY = 'r34_dev_pos';
const COLLAPSED_KEY = 'r34_dev_collapsed';

const tr = (text: string): string => {
    try {
        return typeof i18n === 'function' ? i18n(text) : text;
    } catch {
        return text;
    }
};

const readFlag = (key: string, fallback = false): boolean => {
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : raw === 'true';
    } catch {
        return fallback;
    }
};

const writeFlag = (key: string, value: boolean): void => {
    try {
        localStorage.setItem(key, value ? 'true' : 'false');
    } catch {
        /* приватный режим — панель просто не запомнит состояние */
    }
};

const isTouchLayout = (): boolean => {
    try {
        return window.matchMedia('(max-width: 640px), (pointer: coarse)').matches;
    } catch {
        return window.innerWidth <= 640;
    }
};

export class DevPanel {
    private getGallery: () => DevGalleryLike | null;
    private el: HTMLElement | null;
    private nodes: DevPanelNodes;
    enabled: boolean;
    collapsed: boolean;
    private interval: number;

    private _timer: number | null;
    private _rafId: number | null;
    private _width: number;
    private _dragMoved: boolean;
    private _lastFrame: number;
    private _frames: number;
    private _fps: number;
    private _jank: number;
    private _frameSampleStart: number;

    private _net: NetState;
    private _errors: string[];
    private _errorCount: number;
    private _selfTest: SelfTestState | null;
    private _drag: DragState | null;
    private _fetchWrapped: boolean;
    private _modalOpen: boolean;
    private _modalPeek: boolean;
    private _mobileTab: string;
    private _modalObserver: MutationObserver | null;

    constructor(options: DevPanelOptions = {}) {
        this.getGallery = typeof options.getGallery === 'function' ? options.getGallery : () => null;
        this.el = null;
        this.nodes = {};
        this.enabled = readFlag(ENABLED_KEY, false);
        this.collapsed = readFlag(COLLAPSED_KEY, false);
        this.interval = 1000;

        this._timer = null;
        this._rafId = null;
        this._width = 0;
        this._dragMoved = false;
        this._lastFrame = 0;
        this._frames = 0;
        this._fps = 0;
        this._jank = 0;
        this._frameSampleStart = 0;

        this._net = {
            count: 0,
            probes: 0,
            errors: 0,
            totalMs: 0,
            lastPath: '',
            lastMs: 0,
            codes: {},
            rateLimited: 0,
            recent: []
        };
        this._errors = [];
        this._errorCount = 0;
        this._selfTest = null;
        this._drag = null;
        this._fetchWrapped = false;
        this._modalOpen = false;
        this._modalPeek = false;
        this._mobileTab = 'metrics';
        this._modalObserver = null;

        this._onKeyDown = this._onKeyDown.bind(this);
        this._onFullscreenChange = this._onFullscreenChange.bind(this);
        this._onVisibilityChange = this._onVisibilityChange.bind(this);
        this._onModalsChanged = this._onModalsChanged.bind(this);
    }

    // ── Публичный интерфейс ────────────────────────────────────────────

    mount(): void {
        this.el = document.getElementById('r34-dev-panel');
        if (!this.el) {
            this.el = document.createElement('div');
            this.el.id = 'r34-dev-panel';
            document.body.appendChild(this.el);
        }
        this.el.classList.add('r34-dev-panel');
        if (this.el) this.nodes = buildDevPanelSkeleton(this.el, tr);
        this._bindEvents();
        this._wrapFetch();
        this._bindGlobalErrors();

        if (isTouchLayout() && !localStorage.getItem(COLLAPSED_KEY)) {
            this.collapsed = true;
        }
        this._modalOpen = this._detectOpenModal();
        this.applyState();
    }

    private _detectOpenModal(): boolean {
        return Boolean(
            document.body.classList.contains('modal-open') ||
                document.querySelector(
                    '#settings-modal.open, #tutorial-modal.open, #whats-new-modal.open, ' +
                        '#confirm-modal.open, ' +
                        '#game-choice-modal:not([data-closing="1"]), .instr-modal-overlay:not([data-closing="1"]), ' +
                        '.puzzle-overlay, .puzzle-lib-modal-overlay.open, .puzzle-stats-modal-overlay.open, ' +
                        '.guess-overlay, .preview-fullscreen-active'
                )
        );
    }

    private _isEffectivelyCollapsed(): boolean {
        return this.collapsed || (this._modalOpen && !this._modalPeek);
    }

    private _onModalsChanged(): void {
        const nextOpen = this._detectOpenModal();
        if (nextOpen === this._modalOpen) return;
        this._modalOpen = nextOpen;
        if (!nextOpen) {
            this._modalPeek = false;
        }
        this.applyState();
    }

    isVisible(): boolean {
        return Boolean(this.el) && !this.el!.hidden;
    }

    setEnabled(value: boolean): void {
        const wasEnabled = this.enabled;
        this.enabled = Boolean(value);
        writeFlag(ENABLED_KEY, this.enabled);
        if (this.enabled && !wasEnabled && this.collapsed && isTouchLayout()) {
            this.collapsed = false;
            writeFlag(COLLAPSED_KEY, false);
        }
        this._modalOpen = this._detectOpenModal();
        if (!this.enabled) this._modalPeek = false;
        this.applyState();
        if (this.enabled) this.refresh();
    }

    toggle(): void {
        this.setEnabled(!this.enabled);
    }

    collapse(value?: boolean): void {
        if (this._modalOpen && this._modalPeek && (value === undefined || value === true)) {
            this._modalPeek = false;
            this.applyState();
            return;
        }
        this.collapsed = value === undefined ? !this.collapsed : Boolean(value);
        writeFlag(COLLAPSED_KEY, this.collapsed);
        this.applyState();
        if (!this._isEffectivelyCollapsed()) this.refresh();
    }

    private _setMobileTab(tabName: string): void {
        const valid = ['metrics', 'network', 'logs'];
        const next = valid.includes(tabName) ? tabName : 'metrics';
        this._mobileTab = next;
        if (!this.el) return;
        this.el.setAttribute('data-dev-active-tab', next);
        this.nodes.tabButtons?.forEach((btn) => {
            const active = btn.dataset.devTab === next;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        if (this.nodes.body) this.nodes.body.scrollTop = 0;
    }

    applyState(): void {
        if (!this.el) return;
        const inFullscreen = Boolean(
            document.fullscreenElement ||
                (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement
        );
        const visible = this.enabled && !inFullscreen;
        const isMuted = this._modalOpen && !this._modalPeek;
        const effectiveCollapsed = this._isEffectivelyCollapsed();

        this.el.hidden = !visible;
        this.el.classList.toggle('is-collapsed', effectiveCollapsed);
        this.el.classList.toggle('is-modal-muted', isMuted);
        this.el.classList.toggle('is-idle', Boolean(document.hidden));
        this.el.setAttribute('data-dev-active-tab', this._mobileTab);

        if (effectiveCollapsed) {
            this.el.style.width = '';
        } else if (!this.el.style.width && this._width) {
            this.el.style.width = `${Math.round(this._width)}px`;
        }

        if (visible && !effectiveCollapsed) {
            this.refresh();
            this._startTimers();
        } else {
            this._stopTimers();
        }
    }

    /** Обновление метрик. Зовётся таймером и из gallery после отрисовки. */
    refresh(): void {
        if (!this.el || this.el.hidden || this._isEffectivelyCollapsed()) return;
        this._updateHeader();
        this._updateMemory();
        this._updateGallery();
        this._updateNetwork();
        this._updateErrors();
    }

    // ── Разметка ───────────────────────────────────────────────────────

    // ── События ────────────────────────────────────────────────────────

    private _bindEvents(): void {
        if (!this.el) return;
        document.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('fullscreenchange', this._onFullscreenChange);
        document.addEventListener('webkitfullscreenchange', this._onFullscreenChange);
        document.addEventListener('visibilitychange', this._onVisibilityChange);
        document.addEventListener('r34:modals-changed', this._onModalsChanged);
        if (typeof MutationObserver !== 'undefined' && document.body) {
            this._modalObserver = new MutationObserver(this._onModalsChanged);
            this._modalObserver.observe(document.body, {
                attributes: true,
                subtree: true,
                attributeFilter: ['class']
            });
        }
        window.addEventListener(
            'resize',
            () => {
                if (this._drag) return;
                this._clampPosition();
            },
            { passive: true }
        );

        this.nodes.tabs?.addEventListener('click', (event: MouseEvent) => {
            const target = event.target as HTMLElement | null;
            const tab = target ? target.closest<HTMLElement>('.r34-dev-tab') : null;
            if (!tab) return;
            this._setMobileTab(tab.dataset.devTab || 'metrics');
        });

        this.nodes.collapseBtn?.addEventListener('click', (event) => {
            event.stopPropagation();
            this.collapse();
        });
        this.nodes.closeBtn?.addEventListener('click', (event) => {
            event.stopPropagation();
            this.setEnabled(false);
        });
        this.nodes.head?.addEventListener('click', (event: MouseEvent) => {
            if (!this._isEffectivelyCollapsed()) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest('button')) return;
            if (this._dragMoved) {
                this._dragMoved = false;
                return;
            }
            if (this._modalOpen && !this._modalPeek) {
                this._modalPeek = true;
                this.applyState();
                return;
            }
            this.collapse(false);
        });
        this.el.querySelector('.r34-dev-tools')?.addEventListener('click', (event) => {
            const target = event.target as HTMLElement | null;
            const btn = target ? target.closest<HTMLButtonElement>('[data-action]') : null;
            if (!btn) return;
            const action = btn.dataset.action;
            if (action === 'copy') void this._copyReport();
            else if (action === 'json') this._downloadReport();
            else if (action === 'test') {
                this._setMobileTab('logs');
                void this._runSelfTest();
            } else if (action === 'deep') {
                this._setMobileTab('logs');
                void this._runDeepTest(btn);
            } else if (action === 'reload') window.location.reload();
        });

        this._bindDrag();
        this._restorePosition();
    }

    private _bindDrag(): void {
        const head = this.nodes.head;
        if (!head || !this.el) return;
        const el = this.el;

        head.addEventListener('pointerdown', (event: PointerEvent) => {
            const target = event.target as HTMLElement | null;
            if (target?.closest('button')) return;

            const rect = el.getBoundingClientRect();
            if (!this._isEffectivelyCollapsed()) {
                if (!el.style.width || el.style.width === 'auto') {
                    el.style.width = `${this._panelWidth()}px`;
                }
                this._width = el.offsetWidth || this._panelWidth();
            }
            this._dragMoved = false;
            this._drag = {
                id: event.pointerId,
                dx: event.clientX - rect.left,
                dy: event.clientY - rect.top,
                startX: event.clientX,
                startY: event.clientY
            };
            head.setPointerCapture?.(event.pointerId);
            event.preventDefault();
        });

        head.addEventListener('pointermove', (event: PointerEvent) => {
            if (!this._drag || this._drag.id !== event.pointerId) return;
            const left = Math.min(Math.max(0, event.clientX - this._drag.dx), window.innerWidth - el.offsetWidth);
            const top = Math.min(Math.max(0, event.clientY - this._drag.dy), window.innerHeight - el.offsetHeight);
            el.style.left = `${Math.round(left)}px`;
            el.style.top = `${Math.round(top)}px`;
            el.style.right = 'auto';
            el.style.bottom = 'auto';
            if (Math.abs(event.clientX - this._drag.startX) + Math.abs(event.clientY - this._drag.startY) > 4) {
                this._dragMoved = true;
            }
        });

        const endDrag = (event?: PointerEvent): void => {
            if (!this._drag || (event && this._drag.id !== event.pointerId)) return;
            this._drag = null;
            if (el.style.left) {
                try {
                    localStorage.setItem(
                        POS_KEY,
                        JSON.stringify({
                            left: parseInt(el.style.left, 10),
                            top: parseInt(el.style.top, 10),
                            width: this._isEffectivelyCollapsed()
                                ? Math.round(this._width || this._panelWidth())
                                : el.offsetWidth
                        })
                    );
                } catch {
                    /* не критично */
                }
            }
        };
        head.addEventListener('pointerup', endDrag);
        head.addEventListener('pointercancel', endDrag);
    }

    private _restorePosition(): void {
        if (!this.el) return;
        let pos: { left?: number; top?: number; width?: number } | null = null;
        try {
            pos = JSON.parse(localStorage.getItem(POS_KEY) || 'null') as {
                left?: number;
                top?: number;
                width?: number;
            } | null;
        } catch {
            pos = null;
        }
        if (!pos || typeof pos.left !== 'number' || typeof pos.top !== 'number') return;
        const width = Math.round(typeof pos.width === 'number' && pos.width > 0 ? pos.width : this._panelWidth());
        this._width = width;
        this.el.style.width = `${width}px`;
        this.el.style.left = `${Math.max(0, Math.min(pos.left, window.innerWidth - width))}px`;
        this.el.style.top = `${Math.max(0, Math.min(pos.top, window.innerHeight - 60))}px`;
        this.el.style.right = 'auto';
        this.el.style.bottom = 'auto';
        requestAnimationFrame(() => {
            if (this.el) this._clampPosition();
        });
    }

    private _panelWidth(): number {
        const base = isTouchLayout() ? window.innerWidth - 16 : 268;
        return Math.max(200, Math.min(base, window.innerWidth - 16));
    }

    private _clampPosition(): void {
        if (!this.el || !this.el.style.left) return;
        if (this.el.offsetWidth > window.innerWidth - 8) {
            this.el.style.width = `${Math.max(200, window.innerWidth - 16)}px`;
        }
        const maxLeft = Math.max(0, window.innerWidth - this.el.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - this.el.offsetHeight);
        const left = Math.min(parseInt(this.el.style.left, 10), maxLeft);
        const top = Math.min(parseInt(this.el.style.top, 10), maxTop);
        this.el.style.left = `${left}px`;
        this.el.style.top = `${top}px`;
    }

    private _onKeyDown(event: KeyboardEvent): void {
        if (!event.ctrlKey || !event.shiftKey) return;
        if (event.code !== 'KeyD' && String(event.key).toLowerCase() !== 'd') return;
        const target = event.target as HTMLElement | null;
        const tag = (target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
        event.preventDefault();
        this.toggle();
    }

    private _onFullscreenChange(): void {
        this.applyState();
    }

    private _onVisibilityChange(): void {
        this.el?.classList.toggle('is-idle', Boolean(document.hidden));
        if (document.hidden) {
            this._stopTimers();
        } else if (this.enabled) {
            this.applyState();
        }
    }

    // ── Таймеры ────────────────────────────────────────────────────────

    private _startTimers(): void {
        if (this._timer !== null) return;
        this._lastFrame = performance.now();
        this._frameSampleStart = this._lastFrame;
        this._timer = window.setInterval(() => this.refresh(), this.interval);
        this._rafId = requestAnimationFrame(this._loopFrames);
    }

    private _stopTimers(): void {
        if (this._timer !== null) {
            clearInterval(this._timer);
            this._timer = null;
        }
        if (this._rafId !== null) {
            cancelAnimationFrame(this._rafId);
            this._rafId = null;
        }
    }

    private _loopFrames = (): void => {
        const now = performance.now();
        const dt = now - this._lastFrame;
        this._lastFrame = now;

        if (dt > 1000) {
            this._frames = 0;
            this._jank = 0;
            this._frameSampleStart = now;
        } else if (dt > 0) {
            this._frames += 1;
            if (dt > 50) this._jank += 1;
        }

        if (now - this._frameSampleStart >= 1000) {
            const windowMs = now - this._frameSampleStart;
            this._fps = Math.round((this._frames * 1000) / windowMs);
            this._renderFrames(windowMs > 1200 ? 0 : dt);
            this._frames = 0;
            this._jank = 0;
            this._frameSampleStart = now;
        }

        if (document.hidden) {
            this._rafId = null;
            return;
        }
        this._rafId = requestAnimationFrame(this._loopFrames);
    };

    // ── Метрики ────────────────────────────────────────────────────────

    private _renderFrames(lastDt: number): void {
        if (!this.nodes.fps) return;
        this.nodes.fps.textContent = String(this._fps);
        this._setTone(this.nodes.fps, this._fps >= 50 ? 'good' : this._fps >= 30 ? 'warn' : 'bad');

        if (this.nodes.frame) {
            if (lastDt > 0) {
                this.nodes.frame.textContent = `${lastDt.toFixed(1)} ms`;
                this._setTone(this.nodes.frame, lastDt > 50 ? 'warn' : '');
            } else {
                this.nodes.frame.textContent = '—';
                this._setTone(this.nodes.frame, 'dim');
            }
        }

        if (this.nodes.jank) {
            this.nodes.jank.textContent = String(this._jank);
            this._setTone(this.nodes.jank, this._jank > 0 ? 'warn' : 'good');
        }
    }

    private _updateHeader(): void {
        if (!this.nodes.subtitle) return;
        const lang = getLanguage() || '—';
        this.nodes.subtitle.textContent = `${window.innerWidth}×${window.innerHeight} · ${lang}`;
    }

    private _updateMemory(): void {
        if (!this.nodes.ram) return;
        const mem = (performance as Performance & { memory?: PerformanceMemory }).memory;
        if (mem && mem.usedJSHeapSize) {
            this.nodes.ram.textContent = `${fmtMb(mem.usedJSHeapSize)} / ${fmtMb(mem.jsHeapSizeLimit)} МБ`;
        } else {
            this.nodes.ram.textContent = 'н/д';
            this._setTone(this.nodes.ram, 'dim');
        }
        if (this.nodes.dom) {
            this.nodes.dom.textContent = String(document.getElementsByTagName('*').length);
        }
    }

    private _updateGallery(): void {
        const g = this.getGallery();
        if (!this.nodes.mode) return;
        if (!g) {
            this.nodes.mode.textContent = '—';
            return;
        }
        this.nodes.mode.textContent = g.isFavoritesActive ? tr('избранное') : tr('лента');
        if (this.nodes.cards) {
            this.nodes.cards.textContent = String(g.currentPosts ? g.currentPosts.length : 0);
        }

        const rendered = g.resultsDiv ? g.resultsDiv.querySelectorAll('.media-container').length : 0;
        if (this.nodes.rendered) this.nodes.rendered.textContent = String(rendered);

        const videos = g.resultsDiv ? g.resultsDiv.querySelectorAll('video.media-content').length : 0;
        if (this.nodes.videos) this.nodes.videos.textContent = String(videos);

        let columns = g.currentColumns;
        try {
            columns = typeof g.getDisplayedColumns === 'function' ? g.getDisplayedColumns() : columns;
        } catch {
            /* остаётся g.currentColumns */
        }
        if (this.nodes.cols) this.nodes.cols.textContent = String(columns ?? '—');

        const mode = g.preloadMode || 'near';
        let margin = '';
        try {
            margin = typeof g.getObserverRootMargin === 'function' ? g.getObserverRootMargin() : '';
        } catch {
            margin = '';
        }
        if (this.nodes.preload) this.nodes.preload.textContent = margin ? `${mode} · ${margin}` : mode;
    }

    private _updateNetwork(): void {
        if (!this.nodes.reqs) return;
        const net = this._net;
        this.nodes.reqs.textContent = String(net.count);
        if (this.nodes.failed) {
            this.nodes.failed.textContent = String(net.errors);
            this._setTone(this.nodes.failed, net.errors > 0 ? 'bad' : 'good');
        }
        if (this.nodes.avg) {
            this.nodes.avg.textContent = net.count ? `${Math.round(net.totalMs / net.count)} ms` : '—';
        }
        if (this.nodes.last) {
            this.nodes.last.textContent = net.lastPath ? `${net.lastPath} ${Math.round(net.lastMs)}ms` : '—';
        }

        const buckets = { ok: 0, client: 0, server: 0, broken: 0 };
        for (const [key, count] of Object.entries(net.codes)) {
            const code = Number(key);
            if (!Number.isFinite(code)) buckets.broken += count;
            else if (code >= 500) buckets.server += count;
            else if (code >= 400) buckets.client += count;
            else buckets.ok += count;
        }
        if (this.nodes.codes) {
            this.nodes.codes.textContent =
                `OK ${buckets.ok} · 4xx ${buckets.client}` +
                ` · 5xx ${buckets.server}${buckets.broken ? ` · err ${buckets.broken}` : ''}`;
            this._setTone(
                this.nodes.codes,
                buckets.server > 0 ? 'bad' : buckets.client > 0 ? 'warn' : 'good'
            );
        }

        if (this.nodes.rate) {
            this.nodes.rate.textContent = String(net.rateLimited);
            this._setTone(this.nodes.rate, net.rateLimited > 0 ? 'bad' : 'good');
        }

        const log = this.nodes.requestLog;
        if (log) {
            log.textContent = '';
            if (!net.recent.length) {
                const li = document.createElement('li');
                li.className = 'is-empty';
                li.textContent = tr('нет запросов');
                log.appendChild(li);
            } else {
                for (const item of net.recent.slice(-4).reverse()) {
                    const li = document.createElement('li');
                    li.textContent = `${item.code} · ${item.path} · ${Math.round(item.ms)} ms`;
                    li.title = li.textContent;
                    log.appendChild(li);
                }
            }
        }
    }

    private _updateErrors(): void {
        const log = this.nodes.log;
        if (!log) return;
        log.textContent = '';
        if (!this._errors.length) {
            const li = document.createElement('li');
            li.className = 'is-empty';
            li.textContent = tr('нет ошибок');
            log.appendChild(li);
            return;
        }
        for (const item of this._errors.slice(-4)) {
            const li = document.createElement('li');
            li.textContent = item;
            li.title = item;
            log.appendChild(li);
        }
    }

    private _setTone(node: HTMLElement | undefined, tone: string): void {
        if (!node) return;
        node.classList.remove('is-good', 'is-warn', 'is-bad', 'is-dim');
        if (tone) node.classList.add(`is-${tone}`);
    }

    // ── Перехват сети и ошибок ─────────────────────────────────────────

    private _wrapFetch(): void {
        if (this._fetchWrapped || typeof window.fetch !== 'function') return;
        this._fetchWrapped = true;
        const original = window.fetch.bind(window);
        const panel = this;

        const patchedFetch: typeof window.fetch = async function patchedFetch(
            input: RequestInfo | URL,
            init?: R34RequestInit
        ): Promise<Response> {
            const started = performance.now();
            const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url || '';
            const probe = Boolean(init && init.__r34Probe);
            let path = url;
            try {
                path = new URL(url, window.location.href).pathname;
            } catch {
                path = String(url);
            }
            try {
                const response = await original(input, init);
                panel._recordRequest(path, response.status, performance.now() - started, probe);
                return response;
            } catch (error) {
                const err = error as { name?: string } | null;
                panel._recordRequest(
                    path,
                    err && err.name === 'AbortError' ? 'abort' : 'err',
                    performance.now() - started,
                    probe
                );
                throw error;
            }
        };

        try {
            const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
            if (desc && !desc.configurable && desc.writable) {
                window.fetch = patchedFetch;
            } else if (!desc || desc.configurable) {
                Object.defineProperty(window, 'fetch', {
                    value: patchedFetch,
                    configurable: true,
                    writable: true,
                    enumerable: desc ? desc.enumerable : true
                });
            }
        } catch {
            // В средах с read-only/getter-only window.fetch пропускаем перехват
        }
    }

    private _recordRequest(path: string, code: number | string, ms: number, probe: boolean): void {
        const net = this._net;
        if (probe) {
            net.probes += 1;
            return;
        }
        net.count += 1;
        net.totalMs += ms;
        net.lastPath = path;
        net.lastMs = ms;
        if (code === 'abort' || code === 'err' || Number(code) >= 400) {
            net.errors += 1;
        }
        const key = String(code);
        net.codes[key] = (net.codes[key] || 0) + 1;
        if (key === '429') net.rateLimited += 1;
        net.recent.push({ path, code: key, ms });
        if (net.recent.length > 8) net.recent.shift();
        this._updateNetwork();
    }

    private _bindGlobalErrors(): void {
        window.addEventListener('error', (event: ErrorEvent) => {
            const where = event.filename ? ` @ ${event.filename.split('/').pop()}:${event.lineno}` : '';
            const message = event.message || (event.error && (event.error as Error).message) || 'Ошибка';
            this._pushError(`${message}${where}`);
        });
        window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
            const reason = event.reason as { message?: string } | null;
            const message = reason && reason.message ? reason.message : String(reason);
            this._pushError(`Promise: ${message}`);
        });
    }

    private _pushError(text: string): void {
        this._errorCount += 1;
        this._errors.push(String(text).slice(0, 160));
        if (this._errors.length > 20) this._errors.shift();
        this._updateErrors();
    }

    // ── Самопроверка и отчёт ───────────────────────────────────────────

    private async _probe(
        url: string,
        validate: (response: Response, data: unknown, text: string) => SelfTestVerdict,
        options: { credentials?: RequestCredentials } = {}
    ): Promise<{ ok: boolean; detail: string }> {
        const controller = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
        try {
            const init: R34RequestInit = {
                credentials: options.credentials || 'same-origin',
                cache: 'no-store',
                signal: controller ? controller.signal : undefined,
                __r34Probe: true,
                headers: { 'X-R34-Self-Test': '1' }
            };
            const response = url.startsWith('/api/') ? await apiFetch(url, init) : await fetch(url, init);
            const text = await response.text();
            let data: unknown = null;
            try {
                data = JSON.parse(text);
            } catch {
                data = null;
            }
            const verdict = validate(response, data, text);
            const extra = verdict.detail || (data === null ? 'invalid JSON' : '');
            return {
                ok: Boolean(verdict.ok),
                detail: `HTTP ${response.status}${extra ? ` · ${extra}` : ''}`
            };
        } catch (error) {
            const err = error as { name?: string; message?: string } | null;
            const message = err && err.name === 'AbortError' ? 'timeout 5s' : (err && err.message) || String(error);
            return { ok: false, detail: `${url}: ${message}` };
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    private async _runSelfTest(): Promise<void> {
        const netBefore = this._net.count + this._net.probes;
        const started = performance.now();
        const results: SelfTestResult[] = [];
        const panel = this;
        const context: SelfTestContext = {
            getGallery: () => panel.getGallery(),
            get net() {
                return panel._net;
            },
            get errors() {
                return panel._errors;
            },
            get errorCount() {
                return panel._errorCount;
            },
            probe: (url, validate, options) => panel._probe(url, validate, options),
            get el() {
                return panel.el;
            }
        };
        for (const [label, run] of _selfTestChecks(context, netBefore)) {
            const checkStart = performance.now();
            let ok: boolean | null = false;
            let skipped = false;
            let detail = '';
            try {
                const verdict = await run();
                ok = Boolean(verdict && verdict.ok);
                skipped = Boolean(verdict && verdict.skipped) && !ok;
                if (skipped) ok = null;
                detail = (verdict && verdict.detail) || '';
            } catch (error) {
                ok = false;
                detail = (error as Error)?.message || String(error);
            }
            results.push({ label, ok, skipped, detail, ms: Math.round(performance.now() - checkStart) });
        }
        const failed = results.filter((item) => !item.ok && !item.skipped).length;
        const skipped = results.filter((item) => item.skipped).length;
        this._selfTest = { results, failed, skipped, ms: Math.round(performance.now() - started) };
        this._renderSelfTest();
    }

    private async _runDeepTest(button?: HTMLButtonElement): Promise<void> {
        const gallery = this.getGallery();
        const container = gallery && gallery.resultsDiv;
        const label = button ? button.textContent : '';
        if (button) {
            button.disabled = true;
            button.textContent = '…';
        }
        try {
            if (container && gallery && typeof gallery.loadMedia === 'function') {
                const posts = gallery.currentPosts || [];
                const cards = Array.from(container.querySelectorAll<CardWithPost>('.media-container'));
                const scrollTop = container.scrollTop;
                const videoCards = cards
                    .filter((card) => isVideoPost(card._post || posts[parseInt(card.dataset.idx || '-1', 10)]))
                    .slice(0, 2);
                const targets = [...cards.slice(0, 10), ...videoCards];
                for (const card of targets) {
                    const idx = parseInt(card.dataset.idx || '-1', 10);
                    const post = card._post || posts[idx];
                    if (!post || card.dataset.loaded === '1') continue;
                    gallery.loadMedia(card, post, idx);
                    card.dataset.loaded = '1';
                }
                await _waitForMedia(container, 6000);
                container.scrollTop = scrollTop;
            }
            await this._runSelfTest();
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = label;
            }
        }
    }

    private _renderSelfTest(): void {
        const box = this.nodes.selfTest;
        if (!box) return;
        if (!this._selfTest) {
            box.hidden = true;
            return;
        }
        const { results, failed, skipped, ms } = this._selfTest;
        box.hidden = false;
        box.textContent = '';

        const checked = results.length - skipped;
        const title = document.createElement('div');
        title.className = 'r34-dev-group-title';
        title.textContent =
            `${tr('Самопроверка')} · ${checked - failed}/${checked}` +
            `${skipped ? ` · ${skipped} ~` : ''} · ${ms} ms`;
        box.appendChild(title);

        for (const item of results) {
            const wrap = document.createElement('div');
            wrap.className = 'r34-dev-check';

            const row = document.createElement('div');
            row.className = 'r34-dev-row';
            const name = document.createElement('span');
            name.className = 'r34-dev-row-label';
            name.textContent = tr(item.label);
            const value = document.createElement('span');
            value.className = `r34-dev-row-value ${item.skipped ? 'is-muted' : item.ok ? 'is-good' : 'is-bad'}`;
            value.textContent = item.skipped ? '~' : item.ok ? '✓' : '✕';
            row.append(name, value);
            wrap.appendChild(row);

            if (item.detail) {
                const note = document.createElement('div');
                note.className = `r34-dev-note${item.ok || item.skipped ? '' : ' is-bad'}`;
                note.textContent = `${item.detail}${item.ms > 50 ? ` · ${item.ms} ms` : ''}`;
                note.title = item.detail;
                wrap.appendChild(note);
            }
            box.appendChild(wrap);
        }
    }

    private _staticVersions(): { main: string | null; devPanel: string | null; css: string | null } {
        return staticVersions();
    }

    private _buildReport(): Record<string, unknown> {
        return buildReport({
            gallery: this.getGallery(),
            fps: this._fps,
            net: this._net,
            errorCount: this._errorCount,
            errors: this._errors,
            selfTest: this._selfTest,
            versions: this._staticVersions()
        });
    }

    private async _copyReport(): Promise<void> {
        const text = JSON.stringify(this._buildReport(), null, 2);
        try {
            if (!(await copyText(text))) throw new Error('copy failed');
        } catch {
            const win = window.open('', '_blank');
            if (win) {
                const style = win.document.createElement('style');
                style.textContent = 'pre { white-space: pre-wrap; font: 12px monospace; }';
                win.document.head.appendChild(style);
                win.document.body.innerHTML = '<pre></pre>';
                const pre = win.document.querySelector('pre');
                if (pre) pre.textContent = text;
            }
        }
    }

    private _downloadReport(): void {
        const text = JSON.stringify(this._buildReport(), null, 2);
        const blob = new Blob([text], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `r34-dev-${Date.now()}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}
