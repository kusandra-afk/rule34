/**
 * Общие UI-хелперы и просмотрщик артов для одиночного и онлайн-режимов «Больше / Меньше».
 */
import { JUNK_COPYRIGHT_TAGS, normalizeTag, prettifyTag } from './guessTags';
import { localeTag } from '../../../shared/i18n/i18n';
import { icon } from '../../../shared/utils/icons';
import type { GuessClassificationResult } from './guessClassification';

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

const TYPE_ICONS: Record<string, string> = {
    tv: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M8 3l4 4 4-4"/>',
    book: '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M18 16H7a3 3 0 0 0-3 3"/>',
    pad: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M7 11v4M5 13h4M16 12h.01M19 15h.01"/>',
    chat: '<path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.5A8 8 0 1 1 21 12z"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
};

function typeIcon(name: string, size = 12): string {
    return `<svg class="guess-type-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TYPE_ICONS[name] || TYPE_ICONS.tv}</svg>`;
}

export function escapeHtml(str: unknown): string {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
}

export function fmt(n: unknown): string {
    return Number(n || 0).toLocaleString(localeTag());
}

export function fallbackFranchise(entry: { copyrightTags?: unknown } | null | undefined): string {
    const tags: unknown[] = Array.isArray(entry?.copyrightTags) ? entry.copyrightTags : [];
    const cleaned = tags
        .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
        .map((t) => ({ tag: t.trim(), normalized: normalizeTag(t) }))
        .filter((item) => item.normalized && !JUNK_COPYRIGHT_TAGS.has(item.normalized));
    return cleaned.length ? prettifyTag(cleaned[0].tag) : '';
}

export function applyGuessTypeChip(
    card: HTMLDivElement,
    elId: string,
    res: GuessClassificationResult | null | undefined,
    entry?: { copyrightTags?: unknown }
): void {
    if (!card.isConnected) return;
    const el = card.querySelector(`#${elId}`) as HTMLElement | null;
    if (!el) return;
    const meta = res && TYPE_META[res.type];
    if (!meta) {
        const fallback = entry ? fallbackFranchise(entry) : '';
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
        typeof res.title === 'string' && !JUNK_COPYRIGHT_TAGS.has(normalizeTag(res.title))
            ? prettifyTag(res.title)
            : '';
    const label = title || (entry ? fallbackFranchise(entry) : '') || meta.label;
    const resolvedKey = `${res.type}:${label}`;
    if (el.dataset.resolvedKey === resolvedKey) return;
    el.dataset.resolvedKey = resolvedKey;
    el.innerHTML = `<span class="guess-type-chip guess-type-typed is-resolved" data-type="${escapeHtml(res.type)}" title="${escapeHtml(label)}">${typeIcon(meta.icon)}<span>${escapeHtml(label)}</span></span>`;
}

export function openGuessArtViewer(urls: string[], startIndex: number, title: string): void {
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
