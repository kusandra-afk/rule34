export interface WatchParticipant {
    id: string;
    name: string;
    isHost: boolean;
    isSelf: boolean;
    connectionType: 'direct' | 'relay' | null;
}

export interface WatchParticipantsElements {
    button: HTMLButtonElement;
    panel: HTMLElement;
}

export class WatchParticipants {
    private button: HTMLButtonElement | null = null;
    private panel: HTMLElement | null = null;
    private count: HTMLSpanElement | null = null;
    private list: HTMLDivElement | null = null;

    mount(): WatchParticipantsElements {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'watch-hud-btn watch-participants-toggle';
        button.textContent = 'Участники';
        button.setAttribute('aria-expanded', 'false');
        const panel = document.createElement('section');
        panel.className = 'watch-participants-panel';
        panel.hidden = true;
        const head = document.createElement('div');
        head.className = 'watch-participants-head';
        const title = document.createElement('span');
        title.textContent = 'Участники';
        const count = document.createElement('span');
        count.className = 'watch-participants-count';
        head.append(title, count);
        const list = document.createElement('div');
        list.className = 'watch-participants-list';
        panel.append(head, list);
        button.addEventListener('click', () => {
            const expanded = button.getAttribute('aria-expanded') !== 'true';
            button.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            panel.hidden = !expanded;
        });
        this.button = button;
        this.panel = panel;
        this.count = count;
        this.list = list;
        return { button, panel };
    }

    update(participants: WatchParticipant[], playerCount: number, maxPlayers: number): void {
        if (!this.list || !this.count) return;
        this.count.textContent = `${playerCount}/${maxPlayers}`;
        const fragment = document.createDocumentFragment();
        participants.forEach((participant) => {
            const row = document.createElement('div');
            row.className = 'watch-participant-row';
            const identity = document.createElement('div');
            identity.className = 'watch-participant-identity';
            const name = document.createElement('span');
            name.className = 'watch-participant-name';
            name.textContent = participant.name;
            identity.appendChild(name);
            if (participant.isSelf) {
                const self = document.createElement('span');
                self.className = 'watch-participant-self';
                self.textContent = '(Вы)';
                identity.appendChild(self);
            }
            const role = document.createElement('span');
            role.className = 'watch-participant-role';
            role.textContent = participant.isHost ? 'Организатор' : 'Зритель';
            const transport = document.createElement('span');
            transport.className = 'watch-participant-transport';
            transport.textContent = participant.connectionType === 'relay' ? 'TURN' : 'P2P';
            row.append(identity, role, transport);
            fragment.appendChild(row);
        });
        this.list.replaceChildren(fragment);
    }

    destroy(): void {
        this.button?.remove();
        this.panel?.remove();
        this.button = null;
        this.panel = null;
        this.count = null;
        this.list = null;
    }
}
