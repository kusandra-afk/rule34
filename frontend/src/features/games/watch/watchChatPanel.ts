import { WATCH_CHAT_MAX_HISTORY, WATCH_CHAT_MAX_LENGTH, type WatchChatMessage } from './watchTypes';

export interface WatchChatPanelElements {
    button: HTMLButtonElement;
    panel: HTMLDivElement;
}

function formatChatTime(timestamp: number): string {
    const safeTs = Number.isFinite(timestamp) && timestamp > 0 ? timestamp : Date.now();
    const date = new Date(safeTs);
    const hours = String(date.getHours()).padStart(2, '0');
    const mins = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${mins}`;
}

export class WatchChatPanel {
    private button: HTMLButtonElement | null = null;
    private badge: HTMLSpanElement | null = null;
    private panel: HTMLDivElement | null = null;
    private list: HTMLDivElement | null = null;
    private empty: HTMLDivElement | null = null;
    private input: HTMLInputElement | null = null;
    private root: HTMLDivElement | null = null;
    private open = false;
    private unreadCount = 0;
    private localPlayerId = '';
    private renderedIds = new Set<string>();
    private sendChat: ((text: string) => void) | null = null;

    mount(root: HTMLDivElement, onSendChat: (text: string) => void): WatchChatPanelElements {
        this.destroy();
        this.root = root;
        this.sendChat = onSendChat;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'watch-hud-quick watch-hud-chat-btn';
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-label', 'Чат комнаты');

        const label = document.createElement('span');
        label.textContent = 'Чат';
        const badge = document.createElement('span');
        badge.className = 'watch-hud-chat-badge';
        badge.hidden = true;
        button.append(label, badge);
        button.addEventListener('click', () => this.setOpen(!this.open));

        const panel = document.createElement('div');
        panel.className = 'watch-hud-chat';
        panel.hidden = true;
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'Чат комнаты');

        const head = document.createElement('div');
        head.className = 'watch-chat-head';
        const title = document.createElement('span');
        title.className = 'watch-chat-title';
        title.textContent = 'Чат комнаты';
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'watch-chat-close';
        close.textContent = '×';
        close.title = 'Закрыть чат';
        close.setAttribute('aria-label', 'Закрыть чат');
        close.addEventListener('click', () => this.setOpen(false));
        head.append(title, close);

        const list = document.createElement('div');
        list.className = 'watch-chat-list custom-scroll';
        list.setAttribute('role', 'log');
        list.setAttribute('aria-live', 'polite');
        const empty = document.createElement('div');
        empty.className = 'watch-chat-empty';
        empty.textContent = 'Сообщений пока нет. Напишите участникам!';
        list.appendChild(empty);

        const form = document.createElement('form');
        form.className = 'watch-chat-form';
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'watch-chat-input';
        input.maxLength = WATCH_CHAT_MAX_LENGTH;
        input.placeholder = 'Написать сообщение...';
        input.autocomplete = 'off';
        input.setAttribute('aria-label', 'Сообщение в чат');
        const send = document.createElement('button');
        send.type = 'submit';
        send.className = 'watch-chat-send';
        send.textContent = 'Отпр.';
        send.title = 'Отправить сообщение';
        send.setAttribute('aria-label', 'Отправить сообщение');
        form.append(input, send);
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const raw = input.value;
            if (!raw.trim()) return;
            this.sendChat?.(raw);
            input.value = '';
            input.focus({ preventScroll: true });
        });

        const stopGestureLeak = (event: Event) => event.stopPropagation();
        panel.addEventListener('touchstart', stopGestureLeak, { passive: true });
        panel.addEventListener('touchmove', stopGestureLeak, { passive: true });
        panel.addEventListener('touchend', stopGestureLeak, { passive: true });
        panel.addEventListener('wheel', stopGestureLeak, { passive: true });
        panel.addEventListener('pointerdown', stopGestureLeak);
        panel.addEventListener('click', stopGestureLeak);
        panel.append(head, list, form);

        this.button = button;
        this.badge = badge;
        this.panel = panel;
        this.list = list;
        this.empty = empty;
        this.input = input;
        this.open = false;
        this.unreadCount = 0;
        this.renderedIds.clear();
        return { button, panel };
    }

    private syncUnreadBadge(): void {
        if (!this.badge || !this.button) return;
        if (this.unreadCount <= 0) {
            this.badge.hidden = true;
            this.badge.textContent = '';
            this.button.classList.remove('has-unread');
            return;
        }
        this.badge.hidden = false;
        this.badge.textContent = this.unreadCount > 99 ? '99+' : String(this.unreadCount);
        this.button.classList.add('has-unread');
    }

    private scrollToBottom(): void {
        if (this.list) this.list.scrollTop = this.list.scrollHeight;
    }

    private createMessageElement(message: WatchChatMessage): HTMLDivElement {
        const item = document.createElement('div');
        item.className = 'watch-chat-item';
        if (this.localPlayerId && message.senderId === this.localPlayerId) item.classList.add('is-self');
        if (message.isHost) item.classList.add('is-host');

        const meta = document.createElement('div');
        meta.className = 'watch-chat-meta';
        const author = document.createElement('span');
        author.className = 'watch-chat-author';
        author.textContent = message.senderName;
        meta.appendChild(author);
        if (message.isHost) {
            const role = document.createElement('span');
            role.className = 'watch-chat-role';
            role.textContent = 'Хост';
            meta.appendChild(role);
        }
        const time = document.createElement('span');
        time.className = 'watch-chat-time';
        time.textContent = formatChatTime(message.createdAt);
        meta.appendChild(time);
        const body = document.createElement('div');
        body.className = 'watch-chat-text';
        body.textContent = message.text;
        item.append(meta, body);
        return item;
    }

    private setOpen(next: boolean): void {
        this.open = next;
        if (!this.root || !this.panel || !this.button) return;
        this.root.classList.toggle('is-chat-open', next);
        this.panel.hidden = !next;
        this.button.setAttribute('aria-expanded', next ? 'true' : 'false');
        this.button.classList.toggle('is-active', next);
        if (next) {
            this.unreadCount = 0;
            this.syncUnreadBadge();
            this.scrollToBottom();
            requestAnimationFrame(() => this.input?.focus({ preventScroll: true }));
        }
    }

    isOpen(): boolean {
        return this.open;
    }

    close(): void {
        this.setOpen(false);
    }

    setMessages(messages: WatchChatMessage[], localPlayerId = ''): void {
        if (localPlayerId) this.localPlayerId = localPlayerId;
        if (!this.list || !this.empty) return;
        this.renderedIds.clear();
        this.list.replaceChildren(this.empty);
        const safeList = Array.isArray(messages) ? messages.slice(-WATCH_CHAT_MAX_HISTORY) : [];
        safeList.forEach((message) => {
            if (!message.id || this.renderedIds.has(message.id)) return;
            this.renderedIds.add(message.id);
            this.list?.appendChild(this.createMessageElement(message));
        });
        this.empty.hidden = this.renderedIds.size > 0;
        if (this.open) this.scrollToBottom();
    }

    appendMessage(message: WatchChatMessage, isSelf: boolean, localPlayerId = ''): void {
        if (localPlayerId) this.localPlayerId = localPlayerId;
        if (!message.id || this.renderedIds.has(message.id) || !this.list || !this.empty) return;
        this.renderedIds.add(message.id);
        this.empty.hidden = true;
        this.list.appendChild(this.createMessageElement(message));
        while (this.list.children.length - 1 > WATCH_CHAT_MAX_HISTORY) {
            this.empty.nextElementSibling?.remove();
        }
        if (this.open) this.scrollToBottom();
        else if (!isSelf) {
            this.unreadCount += 1;
            this.syncUnreadBadge();
        }
    }

    appendSystemLine(text: string): void {
        if (!this.list || !this.empty) return;
        const line = document.createElement('div');
        line.className = 'watch-chat-system-line';
        line.textContent = text;
        this.empty.hidden = true;
        this.list.appendChild(line);
        while (this.list.children.length - 1 > WATCH_CHAT_MAX_HISTORY) {
            this.empty.nextElementSibling?.remove();
        }
        if (this.open) this.scrollToBottom();
        else {
            this.unreadCount += 1;
            this.syncUnreadBadge();
        }
    }

    destroy(): void {
        this.button?.remove();
        this.panel?.remove();
        this.button = null;
        this.badge = null;
        this.panel = null;
        this.list = null;
        this.empty = null;
        this.input = null;
        this.root = null;
        this.sendChat = null;
        this.open = false;
        this.unreadCount = 0;
        this.localPlayerId = '';
        this.renderedIds.clear();
    }
}
