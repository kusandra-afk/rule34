/**
 * Окно «Что нового».
 *
 * Показывается только в APK после обновления версии. Текст берётся из
 * описания релиза на GitHub, которое передаёт Android-оболочка.
 */
import { openManagedModal, closeManagedModal } from './modalManager';

const INLINE_RE = /(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*)/g;

function appendInline(parent: HTMLElement, text: string): void {
    const source = String(text || '');
    let last = 0;
    let match: RegExpExecArray | null;
    INLINE_RE.lastIndex = 0;
    while ((match = INLINE_RE.exec(source)) !== null) {
        if (match.index > last) {
            parent.appendChild(document.createTextNode(source.slice(last, match.index)));
        }
        if (match[2] && match[3]) {
            const link = document.createElement('a');
            link.href = match[3];
            link.textContent = match[2];
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            parent.appendChild(link);
        } else if (match[4]) {
            const strong = document.createElement('strong');
            strong.textContent = match[4];
            parent.appendChild(strong);
        } else if (match[5]) {
            const code = document.createElement('code');
            code.textContent = match[5];
            parent.appendChild(code);
        } else if (match[6]) {
            const em = document.createElement('em');
            em.textContent = match[6];
            parent.appendChild(em);
        }
        last = INLINE_RE.lastIndex;
    }
    if (last < source.length) {
        parent.appendChild(document.createTextNode(source.slice(last)));
    }
}

function renderReleaseNotes(container: HTMLElement, notes: string): void {
    container.textContent = '';
    const lines = String(notes || '').replace(/\r\n?/g, '\n').split('\n');
    let card: HTMLDivElement | null = null;
    let listStack: Array<{ indent: number; list: HTMLUListElement }> = [];
    let paragraphLines: string[] = [];

    const closeLists = () => {
        listStack = [];
    };

    const flushParagraph = () => {
        if (!paragraphLines.length) return;
        if (!card) {
            card = document.createElement('div');
            card.className = 'tutorial-card';
            container.appendChild(card);
        }
        const p = document.createElement('p');
        appendInline(p, paragraphLines.join(' '));
        card.appendChild(p);
        paragraphLines = [];
    };

    const startCard = () => {
        flushParagraph();
        closeLists();
        card = document.createElement('div');
        card.className = 'tutorial-card';
        container.appendChild(card);
    };

    const ensureCard = (): HTMLDivElement => {
        if (!card) startCard();
        return card!;
    };

    for (const rawLine of lines) {
        const line = rawLine.replace(/\s+$/, '');
        const trimmed = line.trim();

        if (!trimmed) {
            flushParagraph();
            closeLists();
            continue;
        }

        const heading = /^(#{1,6})\s+(.+)$/.exec(trimmed);
        if (heading) {
            startCard();
            const header = document.createElement('div');
            header.className = 'tutorial-card-header';
            const title = document.createElement('h3');
            appendInline(title, heading[2]);
            header.appendChild(title);
            card!.appendChild(header);
            continue;
        }

        if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
            flushParagraph();
            closeLists();
            continue;
        }

        const bullet = /^(\s*)[-*+]\s+(.+)$/.exec(line);
        if (bullet) {
            flushParagraph();
            const target = ensureCard();
            const indent = bullet[1].replace(/\t/g, '  ').length;

            while (listStack.length && indent < listStack[listStack.length - 1].indent) {
                listStack.pop();
            }
            if (!listStack.length || indent > listStack[listStack.length - 1].indent) {
                const list = document.createElement('ul');
                list.className = 'tutorial-list';
                if (listStack.length) {
                    const parentList = listStack[listStack.length - 1].list;
                    const parentItem = parentList.lastElementChild;
                    if (parentItem) {
                        parentItem.appendChild(list);
                    } else {
                        target.appendChild(list);
                    }
                } else {
                    target.appendChild(list);
                }
                listStack.push({ indent, list });
            }

            const item = document.createElement('li');
            appendInline(item, bullet[2]);
            listStack[listStack.length - 1].list.appendChild(item);
            continue;
        }

        const quote = /^>\s?(.*)$/.exec(trimmed);
        if (quote) {
            closeLists();
            paragraphLines.push(quote[1]);
            continue;
        }

        closeLists();
        paragraphLines.push(trimmed);
    }
    flushParagraph();
}

export function initWhatsNewModal() {
    const modal = document.getElementById('whats-new-modal');
    const content = document.getElementById('whatsNewContent');
    const title = document.getElementById('whatsNewModalTitle');
    const gotItBtn = document.getElementById('whatsNewGotItBtn');
    const closeBtn = document.getElementById('whatsNewCloseBtn');

    function closeWhatsNew() {
        if (!modal || !modal.classList.contains('open')) return;
        modal.classList.remove('open');
        closeManagedModal(modal);
    }

    function showWhatsNew(notes: string, version?: string): boolean {
        const text = typeof notes === 'string' ? notes.trim() : '';
        if (!modal || !content || !text) return false;
        renderReleaseNotes(content, text);
        if (title) {
            title.textContent = version ? 'Что нового в ' + version : 'Что нового';
        }
        modal.classList.add('open');
        openManagedModal({
            element: modal,
            focusContainer: modal.querySelector<HTMLElement>('.settings-modal-card') || modal,
            onClose: closeWhatsNew,
            initialFocus: closeBtn || gotItBtn,
        });
        return true;
    }

    gotItBtn?.addEventListener('click', closeWhatsNew);
    closeBtn?.addEventListener('click', closeWhatsNew);

    const onBackdropClick = (e: MouseEvent) => {
        if (e.target === modal) {
            closeWhatsNew();
        }
    };
    modal?.addEventListener('click', onBackdropClick);

    return {
        showWhatsNew,
        closeWhatsNew,
        destroy() {
            gotItBtn?.removeEventListener('click', closeWhatsNew);
            closeBtn?.removeEventListener('click', closeWhatsNew);
            modal?.removeEventListener('click', onBackdropClick);
        },
    };
}
