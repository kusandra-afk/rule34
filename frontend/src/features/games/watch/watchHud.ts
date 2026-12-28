import type { WatchChatMessage } from './watchTypes';
import { WatchChatPanel } from './watchChatPanel';
import { WatchHudMount } from './watchHudMount';
import { WatchParticipants, type WatchParticipant } from './watchParticipants';
import { t } from '../../../shared/i18n/i18n';

function translateQueryLabel(label: string): string {
    if (label.startsWith('Поиск: ')) return `${t('Поиск: ')}${label.slice('Поиск: '.length)}`;
    return t(label);
}

export interface WatchHudState {
    isHost: boolean;
    roomId: string;
    hostName: string;
    playerCount: number;
    maxPlayers: number;
    queryLabel: string;
    participants: WatchParticipant[];
    fullscreenDetached: boolean;
    fullscreenOverlay: boolean;
    autoplayBlocked: boolean;
}

export interface WatchHudHandlers {
    onCopyCode: () => void;
    onOpenLobby: () => void;
    onReattachFullscreen: () => void;
    onResumeVideo: () => void;
    onRequestSync: () => void;
    onSendChat: (text: string) => void;
    onLeave: () => void;
}

const HUD_ELEMENT_ID = 'watch-together-hud';
const HUD_ANCHOR_ID = 'watch-together-hud-anchor';

export class WatchHud {
    private anchor: HTMLDivElement | null = null;
    private root: HTMLDivElement | null = null;
    private mountLifecycle = new WatchHudMount();
    private pillBtn: HTMLButtonElement | null = null;
    private pillCodeEl: HTMLSpanElement | null = null;
    private pillCountEl: HTMLSpanElement | null = null;
    private pillQueryEl: HTMLSpanElement | null = null;
    private chatPanel = new WatchChatPanel();
    private participantsPanel = new WatchParticipants();
    private quickFsBtn: HTMLButtonElement | null = null;
    private quickPlayBtn: HTMLButtonElement | null = null;
    private chevronEl: HTMLSpanElement | null = null;
    private popoverEl: HTMLDivElement | null = null;
    private titleEl: HTMLSpanElement | null = null;
    private subEl: HTMLSpanElement | null = null;
    private codeBtn: HTMLButtonElement | null = null;
    private lobbyBtn: HTMLButtonElement | null = null;
    private fsBtn: HTMLButtonElement | null = null;
    private playBtn: HTMLButtonElement | null = null;
    private syncBtn: HTMLButtonElement | null = null;
    private leaveBtn: HTMLButtonElement | null = null;
    private expanded = false;
    private outsideClickHandler: ((event: MouseEvent) => void) | null = null;
    private escapeHandler: ((event: KeyboardEvent) => void) | null = null;

    mount(handlers: WatchHudHandlers): void {
        this.destroy();
        this.expanded = false;

        const anchor = document.createElement('div');
        anchor.id = HUD_ANCHOR_ID;
        anchor.className = 'watch-hud-anchor';

        const root = document.createElement('div');
        root.id = HUD_ELEMENT_ID;
        root.className = 'watch-hud';
        root.setAttribute('role', 'region');
        root.setAttribute('aria-label', t('Совместный просмотр'));
        const chatParts = this.chatPanel.mount(root, handlers.onSendChat);
        const participantParts = this.participantsPanel.mount();

        const bar = document.createElement('div');
        bar.className = 'watch-hud-bar';

        const pillBtn = document.createElement('button');
        pillBtn.type = 'button';
        pillBtn.className = 'watch-hud-pill';
        pillBtn.setAttribute('aria-expanded', 'false');
        pillBtn.setAttribute('aria-label', 'Развернуть');

        const dot = document.createElement('span');
        dot.className = 'watch-hud-dot';
        dot.setAttribute('aria-hidden', 'true');

        const pillCodeEl = document.createElement('span');
        pillCodeEl.className = 'watch-hud-pill-code';

        const pillCountEl = document.createElement('span');
        pillCountEl.className = 'watch-hud-pill-count';

        const pillQueryEl = document.createElement('span');
        pillQueryEl.className = 'watch-hud-pill-query';

        const chevronEl = document.createElement('span');
        chevronEl.className = 'watch-hud-chevron';
        chevronEl.setAttribute('aria-hidden', 'true');
        chevronEl.textContent = '▾';

        pillBtn.append(dot, pillCodeEl, pillCountEl, pillQueryEl, chevronEl);
        pillBtn.addEventListener('click', () => this.toggleExpanded());

        const quickFsBtn = document.createElement('button');
        quickFsBtn.type = 'button';
        quickFsBtn.className = 'watch-hud-quick watch-hud-quick--accent';
        quickFsBtn.textContent = 'Полный экран';
        quickFsBtn.hidden = true;
        quickFsBtn.addEventListener('click', handlers.onReattachFullscreen);

        const quickPlayBtn = document.createElement('button');
        quickPlayBtn.type = 'button';
        quickPlayBtn.className = 'watch-hud-quick watch-hud-quick--accent';
        quickPlayBtn.textContent = 'Запустить видео';
        quickPlayBtn.hidden = true;
        quickPlayBtn.addEventListener('click', handlers.onResumeVideo);

        bar.append(pillBtn, chatParts.button, quickFsBtn, quickPlayBtn);

        const popoverEl = document.createElement('div');
        popoverEl.className = 'watch-hud-popover';
        popoverEl.hidden = true;

        const head = document.createElement('div');
        head.className = 'watch-hud-head';
        head.setAttribute('role', 'status');
        head.setAttribute('aria-live', 'polite');

        const headDot = document.createElement('span');
        headDot.className = 'watch-hud-dot';
        headDot.setAttribute('aria-hidden', 'true');

        const textWrap = document.createElement('div');
        textWrap.className = 'watch-hud-text';

        const titleEl = document.createElement('span');
        titleEl.className = 'watch-hud-title';

        const subEl = document.createElement('span');
        subEl.className = 'watch-hud-sub';

        textWrap.append(titleEl, subEl);
        head.append(headDot, textWrap);

        const codeRow = document.createElement('div');
        codeRow.className = 'watch-hud-code-row';

        const codeBtn = document.createElement('button');
        codeBtn.type = 'button';
        codeBtn.className = 'watch-hud-code';
        codeBtn.title = 'Скопировать код комнаты';
        codeBtn.setAttribute('aria-label', 'Скопировать код комнаты');
        codeBtn.addEventListener('click', handlers.onCopyCode);
        codeRow.appendChild(codeBtn);

        const actions = document.createElement('div');
        actions.className = 'watch-hud-actions';

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'watch-hud-btn watch-hud-btn--accent watch-hud-btn--full';
        fsBtn.textContent = 'Полный экран';
        fsBtn.hidden = true;
        fsBtn.addEventListener('click', () => {
            this.setExpanded(false);
            handlers.onReattachFullscreen();
        });

        const playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'watch-hud-btn watch-hud-btn--accent watch-hud-btn--full';
        playBtn.textContent = 'Запустить видео';
        playBtn.hidden = true;
        playBtn.addEventListener('click', () => {
            this.setExpanded(false);
            handlers.onResumeVideo();
        });

        const syncBtn = document.createElement('button');
        syncBtn.type = 'button';
        syncBtn.className = 'watch-hud-btn';
        syncBtn.textContent = 'Синхр.';
        syncBtn.title = 'Синхронизировать с организатором';
        syncBtn.addEventListener('click', () => {
            this.setExpanded(false);
            handlers.onRequestSync();
        });

        const lobbyBtn = document.createElement('button');
        lobbyBtn.type = 'button';
        lobbyBtn.className = 'watch-hud-btn';
        lobbyBtn.textContent = 'Комната';
        lobbyBtn.addEventListener('click', () => {
            this.setExpanded(false);
            handlers.onOpenLobby();
        });

        const leaveBtn = document.createElement('button');
        leaveBtn.type = 'button';
        leaveBtn.className = 'watch-hud-btn watch-hud-btn--danger watch-hud-btn--full';
        leaveBtn.addEventListener('click', () => {
            this.setExpanded(false);
            handlers.onLeave();
        });

        actions.append(fsBtn, playBtn, syncBtn, participantParts.button, lobbyBtn, leaveBtn);
        popoverEl.append(head, codeRow, participantParts.panel, actions);

        root.append(bar, popoverEl, chatParts.panel);
        anchor.appendChild(root);

        this.mountLifecycle.mount(anchor, root);

        this.outsideClickHandler = (event: MouseEvent) => {
            if ((!this.expanded && !this.chatPanel.isOpen()) || !this.root) return;
            const target = event.target;
            if (target instanceof Node && !this.root.contains(target)) {
                // Keep the chat open while the viewer interacts with fullscreen slides,
                // video controls or the safe screen, so typing is not interrupted.
                if (target instanceof Element && target.closest('.media-fullscreen-container, .safe-screen-overlay')) {
                    return;
                }
                this.setExpanded(false);
                this.chatPanel.close();
            }
        };
        document.addEventListener('click', this.outsideClickHandler, true);

        this.escapeHandler = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            if (this.chatPanel.isOpen()) {
                event.preventDefault();
                event.stopPropagation();
                this.chatPanel.close();
                return;
            }
            if (this.expanded) {
                event.preventDefault();
                this.setExpanded(false);
            }
        };
        document.addEventListener('keydown', this.escapeHandler);

        this.anchor = anchor;
        this.root = root;
        this.pillBtn = pillBtn;
        this.pillCodeEl = pillCodeEl;
        this.pillCountEl = pillCountEl;
        this.pillQueryEl = pillQueryEl;
        this.quickFsBtn = quickFsBtn;
        this.quickPlayBtn = quickPlayBtn;
        this.chevronEl = chevronEl;
        this.popoverEl = popoverEl;
        this.titleEl = titleEl;
        this.subEl = subEl;
        this.codeBtn = codeBtn;
        this.lobbyBtn = lobbyBtn;
        this.fsBtn = fsBtn;
        this.playBtn = playBtn;
        this.syncBtn = syncBtn;
        this.leaveBtn = leaveBtn;
    }

    private toggleExpanded(): void {
        this.setExpanded(!this.expanded);
    }

    private setExpanded(next: boolean): void {
        if (next && this.chatPanel.isOpen()) this.chatPanel.close();
        this.expanded = next;
        if (!this.root || !this.popoverEl || !this.pillBtn || !this.chevronEl) return;
        this.root.classList.toggle('is-expanded', next);
        this.popoverEl.hidden = !next;
        this.pillBtn.setAttribute('aria-expanded', next ? 'true' : 'false');
        this.pillBtn.setAttribute('aria-label', next ? 'Свернуть' : 'Развернуть');
        this.chevronEl.textContent = next ? '▴' : '▾';
    }

    setChatMessages(messages: WatchChatMessage[], localPlayerId = ''): void {
        this.chatPanel.setMessages(messages, localPlayerId);
    }

    appendChatMessage(message: WatchChatMessage, isSelf: boolean, localPlayerId = ''): void {
        this.chatPanel.appendMessage(message, isSelf, localPlayerId);
    }

    appendSystemLine(text: string): void {
        this.chatPanel.appendSystemLine(text);
    }

    update(state: WatchHudState): void {
        this.mountLifecycle.syncMountTarget();
        if (
            !this.root || !this.pillCodeEl || !this.pillCountEl || !this.pillQueryEl ||
            !this.quickFsBtn || !this.quickPlayBtn ||
            !this.titleEl || !this.subEl || !this.codeBtn ||
            !this.fsBtn || !this.playBtn || !this.syncBtn || !this.leaveBtn
        ) {
            return;
        }
        this.participantsPanel.update(state.participants, state.playerCount, state.maxPlayers);
        const needFs = !state.isHost && (state.fullscreenDetached || state.fullscreenOverlay);
        const needPlay = !state.isHost && state.autoplayBlocked;

        this.pillCodeEl.textContent = state.roomId;
        this.pillCountEl.textContent = `${state.playerCount}/${state.maxPlayers}`;
        this.pillQueryEl.textContent = translateQueryLabel(state.queryLabel);
        this.quickFsBtn.hidden = !needFs;
        this.quickPlayBtn.hidden = !needPlay;

        this.titleEl.textContent = state.isHost
            ? `${t('Организатор')}: ${state.hostName}`
            : `${t('Вы смотрите: ')}${state.hostName}`;
        this.subEl.textContent = `${translateQueryLabel(state.queryLabel)} · ${state.playerCount}/${state.maxPlayers}`;
        this.codeBtn.textContent = state.roomId;
        this.fsBtn.hidden = !needFs;
        this.playBtn.hidden = !needPlay;
        this.syncBtn.hidden = state.isHost;
        this.leaveBtn.textContent = t('Выйти');
        if (this.lobbyBtn) {
            this.lobbyBtn.textContent = 'Комната просмотра';
        }
    }

    destroy(): void {
        if (this.outsideClickHandler) {
            document.removeEventListener('click', this.outsideClickHandler, true);
            this.outsideClickHandler = null;
        }
        if (this.escapeHandler) {
            document.removeEventListener('keydown', this.escapeHandler);
            this.escapeHandler = null;
        }
        this.mountLifecycle.destroy();
        if (this.root) {
            this.root.remove();
            this.root = null;
        }
        if (this.anchor) {
            this.anchor.remove();
            this.anchor = null;
        }
        const stale = document.getElementById(HUD_ELEMENT_ID);
        if (stale) stale.remove();
        const staleAnchor = document.getElementById(HUD_ANCHOR_ID);
        if (staleAnchor) staleAnchor.remove();
        this.expanded = false;
        this.chatPanel.destroy();
        this.participantsPanel.destroy();
        this.pillBtn = null;
        this.pillCodeEl = null;
        this.pillCountEl = null;
        this.pillQueryEl = null;
        this.quickFsBtn = null;
        this.quickPlayBtn = null;
        this.chevronEl = null;
        this.popoverEl = null;
        this.titleEl = null;
        this.subEl = null;
        this.codeBtn = null;
        this.lobbyBtn = null;
        this.fsBtn = null;
        this.playBtn = null;
        this.syncBtn = null;
        this.leaveBtn = null;
    }
}
