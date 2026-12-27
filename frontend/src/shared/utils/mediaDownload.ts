// Скачивание медиа из галереи.
//
// Ссылка идёт через собственный /proxy: файлы лежат на api-cdn.rule34.xxx, а
// браузер игнорирует атрибут download для чужого origin — вместо сохранения
// открылась бы вкладка с картинкой. Через прокси адрес свой, download
// работает, а сервер стримит файл, не держа его целиком в памяти.
//
// Кнопка при этом показывает ход дела:
//   1) «подготовка» — по краю кнопки бежит контур;
//   2) «загрузка» — контур и заливка растут по процентам;
//   3) в конце — галочка и вспышка.
//
// В APK проценты настоящие: скачивает DownloadManager, а страница спрашивает
// у оболочки, сколько байт уже получено (мост window.R34Download).
// В браузере файл читается через fetch по частям и сохраняется как blob.

import type { R34DownloadBridge } from '../types/android';
import { proxyUrl as rule34ProxyUrl } from '../services/api';
import { IS_WEB } from '../runtime';

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_MS = 350;

export interface DownloadPost {
    id: string | number;
    file_url: string;
}

interface DownloadRing {
    svg: SVGSVGElement;
    bar: SVGRectElement;
    remove(): void;
}

interface DownloadJob {
    cancelled: boolean;
    controller: AbortController | null;
    bridge: R34DownloadBridge | null;
    bridgeId: number;
}

interface DownloadButton extends HTMLButtonElement {
    _dlRing?: DownloadRing;
    _dlLastProgressAt?: number;
    _dlCancel?: () => void;
    _dlJob?: DownloadJob;
}

interface BridgeStatus {
    total: number;
    done: number;
    state?: string;
}

function buildDownloadName(post: DownloadPost): string {
    const cleanUrl = String((post && post.file_url) || '').split('?')[0];
    const match = cleanUrl.match(/\.[a-z0-9]{2,5}$/i);
    const ext = match ? match[0] : '.jpg';
    return `rule34_${post.id}${ext}`;
}

function proxyUrl(post: DownloadPost): string {
    return rule34ProxyUrl(post.file_url);
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// Обычная ссылка: так работало до появления прогресса. Нужна как запасной
// путь, если оболочка или сервер не дали скачать по-новому.
function legacyDownload(post: DownloadPost): void {
    if (IS_WEB) {
        window.open(post.file_url, '_blank', 'noopener,noreferrer');
        return;
    }
    const link = document.createElement('a');
    link.href = proxyUrl(post);
    link.download = buildDownloadName(post);
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
}

// Кольцо вокруг кнопки.
const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_STROKE = 3.5;
const RING_PAD = RING_STROKE / 2;
const DL_STATES = ['is-preparing', 'is-progress', 'is-done', 'is-failed'] as const;

function ringRect(btn: DownloadButton) {
    const rect = btn.getBoundingClientRect();
    const style = getComputedStyle(btn);
    const radius = parseFloat(style.borderTopLeftRadius) || 0;
    return {
        left: rect.left,
        top: rect.top,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height),
        radius: Math.min(radius, Math.min(rect.width, rect.height) / 2),
    };
}

function ensureRing(btn: DownloadButton): SVGRectElement {
    if (btn._dlRing) return btn._dlRing.bar;

    const first = ringRect(btn);
    const pad = RING_PAD;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'r34-dl-ring');
    svg.setAttribute('viewBox', `0 0 ${first.width + pad * 2} ${first.height + pad * 2}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');

    const makeRect = (cls: string): SVGRectElement => {
        const el = document.createElementNS(SVG_NS, 'rect');
        el.setAttribute('class', cls);
        el.setAttribute('x', String(pad));
        el.setAttribute('y', String(pad));
        el.setAttribute('width', String(first.width));
        el.setAttribute('height', String(first.height));
        el.setAttribute('rx', String(first.radius));
        return el;
    };

    const track = makeRect('r34-dl-ring-track');
    const bar = makeRect('r34-dl-ring-bar');
    bar.setAttribute('pathLength', '100');
    bar.setAttribute('stroke-dashoffset', '100');

    svg.appendChild(track);
    svg.appendChild(bar);
    const active = DL_STATES.find((name) => btn.classList.contains(name));
    if (active) svg.classList.add(active);
    document.body.appendChild(svg);

    const place = () => {
        if (!svg.isConnected) return;
        const now = ringRect(btn);
        svg.style.left = `${now.left - pad}px`;
        svg.style.top = `${now.top - pad}px`;
        svg.style.width = `${now.width + pad * 2}px`;
        svg.style.height = `${now.height + pad * 2}px`;
    };

    let frame = 0;
    const schedule = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            place();
        });
    };

    place();
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('resize', schedule);

    btn._dlRing = {
        svg,
        bar,
        remove() {
            window.removeEventListener('scroll', schedule, true);
            window.removeEventListener('resize', schedule);
            if (frame) cancelAnimationFrame(frame);
            svg.remove();
            delete btn._dlRing;
        },
    };
    return bar;
}

function setButtonState(btn: DownloadButton, state: (typeof DL_STATES)[number] | null): void {
    DL_STATES.forEach((name) => btn.classList.remove(name));
    const ring = btn._dlRing;
    if (ring) {
        DL_STATES.forEach((name) => ring.svg.classList.remove(name));
        if (state) ring.svg.classList.add(state);
    }
    if (state) btn.classList.add(state);
}

function setProgress(btn: DownloadButton, percent: number): void {
    const value = Math.max(0, Math.min(100, percent));
    if (btn._dlRing) {
        btn._dlRing.bar.setAttribute(
            'stroke-dashoffset',
            String((100 - value).toFixed(2)),
        );
    }
}

function updateProgress(btn: DownloadButton, percent: number): void {
    if (!btn._dlRing) return;
    const value = Math.max(0, Math.min(100, percent));
    const now = performance.now();
    if (value < 100 && btn._dlLastProgressAt && now - btn._dlLastProgressAt < 100) {
        return;
    }
    btn._dlLastProgressAt = now;
    setProgress(btn, value);
}

const CHECK_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"' +
    ' stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
const CANCEL_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"' +
    ' stroke-linecap="round" stroke-linejoin="round"><line x1="16" y1="8" x2="8" y2="16"></line>' +
    '<line x1="8" y1="8" x2="16" y2="16"></line></svg>';

function rememberIcon(btn: DownloadButton): void {
    if (!btn.dataset.dlIcon) {
        btn.dataset.dlIcon = btn.innerHTML;
    }
}

function replaceIcon(btn: DownloadButton, markup: string): void {
    const icon = btn.querySelector(':scope > svg');
    if (icon) icon.remove();
    btn.insertAdjacentHTML('afterbegin', markup);
}

function resetButton(btn: DownloadButton): void {
    delete btn.dataset.downloading;
    delete btn._dlLastProgressAt;
    delete btn._dlCancel;
    delete btn._dlJob;
    setButtonState(btn, null);
    btn.removeAttribute('aria-busy');
    if (btn._dlRing) {
        btn._dlRing.remove();
    }
    if (btn.dataset.dlIcon) {
        btn.innerHTML = btn.dataset.dlIcon;
    }
}

function finishDone(btn: DownloadButton): void {
    rememberIcon(btn);
    setProgress(btn, 100);
    setButtonState(btn, 'is-done');
    delete btn._dlCancel;
    delete btn._dlJob;
    btn.removeAttribute('aria-busy');
    replaceIcon(btn, CHECK_ICON);
    setTimeout(() => resetButton(btn), 1700);
}

function finishFailed(btn: DownloadButton): void {
    setButtonState(btn, 'is-failed');
    btn.removeAttribute('aria-busy');
    setTimeout(() => resetButton(btn), 1700);
}

async function downloadWithBridge(
    post: DownloadPost,
    btn: DownloadButton,
    bridge: R34DownloadBridge,
    job: DownloadJob,
): Promise<void> {
    const name = buildDownloadName(post);
    job.bridge = bridge;
    let id = 0;
    try {
        id = Number(bridge.start(proxyUrl(post), name));
    } catch {
        id = 0;
    }
    if (job.cancelled) {
        if (id > 0 && typeof bridge.cancel === 'function') {
            try {
                bridge.cancel(id);
            } catch {
                /* ignore */
            }
        }
        return;
    }
    if (!id || id < 0) {
        resetButton(btn);
        legacyDownload(post);
        return;
    }
    job.bridgeId = id;

    const started = Date.now();
    while (true) {
        await sleep(POLL_MS);
        if (job.cancelled) return;
        let data: BridgeStatus | null = null;
        try {
            data = JSON.parse(bridge.status(id)) as BridgeStatus;
        } catch {
            data = null;
        }
        if (job.cancelled) return;
        if (data) {
            if (data.total > 0) {
                if (!btn.classList.contains('is-progress')) {
                    setButtonState(btn, 'is-progress');
                    ensureRing(btn);
                }
                updateProgress(btn, (data.done / data.total) * 100);
            }
            if (data.state === 'done') {
                finishDone(btn);
                return;
            }
            if (data.state === 'failed') {
                finishFailed(btn);
                return;
            }
        }
        if (Date.now() - started > DOWNLOAD_TIMEOUT_MS) {
            finishFailed(btn);
            return;
        }
    }
}

async function downloadWithFetch(
    post: DownloadPost,
    btn: DownloadButton,
    job: DownloadJob,
): Promise<void> {
    const controller = new AbortController();
    job.controller = controller;
    let response: Response | null;
    try {
        response = await fetch(proxyUrl(post), { signal: controller.signal });
    } catch {
        if (job.cancelled) return;
        response = null;
    }
    if (job.cancelled) return;
    if (!response || !response.ok || !response.body) {
        resetButton(btn);
        legacyDownload(post);
        return;
    }

    const total = Number(response.headers.get('content-length')) || 0;
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;

    try {
        while (true) {
            const { done, value } = await reader.read();
            if (job.cancelled) return;
            if (done) break;
            chunks.push(value);
            received += value.length;
            if (!btn.classList.contains('is-progress')) {
                setButtonState(btn, 'is-progress');
                ensureRing(btn);
            }
            if (total > 0) {
                updateProgress(btn, Math.min(99, (received / total) * 100));
            }
        }
    } catch (error) {
        if (job.cancelled) return;
        throw error;
    }
    if (job.cancelled) return;

    const blob = new Blob(chunks, {
        type: response.headers.get('content-type') || 'application/octet-stream',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildDownloadName(post);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    finishDone(btn);
}

export function downloadMedia(post: DownloadPost | null | undefined, btn?: HTMLButtonElement | null): boolean {
    if (!post || !post.file_url) return false;

    if (!btn) {
        legacyDownload(post);
        return true;
    }
    const dlBtn = btn as DownloadButton;
    if (dlBtn.dataset.downloading === '1') {
        if (typeof dlBtn._dlCancel === 'function') dlBtn._dlCancel();
        return false;
    }

    dlBtn.dataset.downloading = '1';
    rememberIcon(dlBtn);
    dlBtn.classList.add('r34-dl-btn');
    setButtonState(dlBtn, 'is-preparing');
    dlBtn.setAttribute('aria-busy', 'true');
    replaceIcon(dlBtn, CANCEL_ICON);
    ensureRing(dlBtn);

    const job: DownloadJob = { cancelled: false, controller: null, bridge: null, bridgeId: 0 };
    dlBtn._dlJob = job;
    dlBtn._dlCancel = () => {
        if (job.cancelled) return;
        job.cancelled = true;
        if (job.controller) {
            try {
                job.controller.abort();
            } catch {
                /* ignore */
            }
        }
        if (job.bridge && job.bridgeId && typeof job.bridge.cancel === 'function') {
            try {
                job.bridge.cancel(job.bridgeId);
            } catch {
                /* ignore */
            }
        }
        resetButton(dlBtn);
    };

    const bridge = window.R34Download;
    const task =
        bridge && typeof bridge.start === 'function' && typeof bridge.status === 'function'
            ? downloadWithBridge(post, dlBtn, bridge, job)
            : downloadWithFetch(post, dlBtn, job);

    task.catch((error) => {
        if (job.cancelled) return;
        console.error('[download] error:', error);
        resetButton(dlBtn);
    });

    return true;
}
