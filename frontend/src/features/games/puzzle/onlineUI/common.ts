import { releasePageScroll } from '../../../../shared/utils/backgroundPause';
import { showToast as showToastMessage, type ToastType } from '../../../../shared/utils/toast';

export interface OnlineUIState {
    escHandler: ((e: KeyboardEvent) => void) | null;
    roomDirectoryCleanup: (() => void) | null;
}

// ntfy.sh молча превращает сообщение в файл-вложение, если тело превышает
// ~4096 байт, а клиент такое вложение не читает (JSON.parse падает на тексте
// "You received a file..."). Полный объект поста с rule34 (особенно
// tag_info — по записи на каждый тег) легко перебивает этот лимит, поэтому
// в roomData.post уходит только то, что реально нужно для рендера пазла.
export function toMinimalPost(post: any) {
    if (!post) return null;
    return {
        id: post.id,
        width: post.width,
        height: post.height,
        sample_url: post.sample_url,
        preview_url: post.preview_url,
        file_url: post.file_url,
    };
}

export function resolveOnlinePostImageUrl(post: any): string {
    if (!post) return '';
    const isGif = /\.gif(\?|$)/i.test(post.file_url || '') || /\.gif(\?|$)/i.test(post.sample_url || '');
    return isGif
        ? post.file_url || post.sample_url || post.preview_url || ''
        : post.sample_url || post.preview_url || post.file_url || '';
}

const QUICK_EMOTES = ['👍', '👎', '👏', '😂', '🔥'];

export function createEmoteBar(onlineMgr: any, className = ''): HTMLDivElement {
        const bar = document.createElement('div');
        bar.className = `pz-emotes ${className}`.trim();
        bar.innerHTML = QUICK_EMOTES.map(
            (emoji) =>
                `<button type="button" class="pz-emote-btn" data-emoji="${emoji}" title="Отправить эмоцию игрокам" aria-label="Отправить эмоцию ${emoji}">${emoji}</button>`
        ).join('');
        bar.querySelectorAll('.pz-emote-btn').forEach((node) => {
            const btn = node as HTMLButtonElement;
            btn.addEventListener('click', () => {
                if (typeof onlineMgr.sendEmote === 'function') {
                    onlineMgr.sendEmote(btn.dataset.emoji);
                }
            });
        });
        return bar;
    }

export function showToast(msg: string, type: ToastType = 'info', iconName: string | null = null): void {
        showToastMessage(msg, type, iconName || undefined);
}

export function closeLobbyModal(state: OnlineUIState): void {
        state.roomDirectoryCleanup?.();
        state.roomDirectoryCleanup = null;
        if (state.escHandler) {
            document.removeEventListener('keydown', state.escHandler);
            state.escHandler = null;
        }
        document.querySelectorAll('.game-custom-dropdown-panel').forEach((p) => {
            if (p.parentNode === document.body) p.remove();
        });
        const existing = document.getElementById('puzzle-online-modal');
        if (existing) existing.remove();
        releasePageScroll();
    }
