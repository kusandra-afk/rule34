export class WatchHudMount {
    private anchor: HTMLDivElement | null = null;
    private root: HTMLDivElement | null = null;
    private bodyObserver: MutationObserver | null = null;
    private mountedFullscreen: Element | null = null;

    mount(anchor: HTMLDivElement, root: HTMLDivElement): void {
        this.destroy();
        this.anchor = anchor;
        this.root = root;
        const countBar = document.querySelector('.r34-results-count-bar');
        const searchContainer = document.getElementById('searchContainer');
        if (countBar?.parentNode) countBar.parentNode.insertBefore(anchor, countBar);
        else if (searchContainer?.parentNode) searchContainer.after(anchor);
        else document.body.prepend(anchor);

        this.syncMountTarget();
        this.bodyObserver = new MutationObserver(() => this.syncMountTarget());
        this.bodyObserver.observe(document.body, { childList: true });
    }

    syncMountTarget(): void {
        if (!this.root || !this.anchor) return;
        const fullscreen = document.querySelector('.media-fullscreen-container');
        const active = document.activeElement;
        const focusInside = active instanceof HTMLElement && this.root.contains(active);
        if (fullscreen) {
            if (this.mountedFullscreen !== fullscreen || this.root.parentNode !== fullscreen) {
                this.mountedFullscreen = fullscreen;
                fullscreen.appendChild(this.root);
                if (focusInside) active.focus({ preventScroll: true });
            }
            this.root.classList.add('is-in-fullscreen');
            this.root.classList.remove('is-floating');
        } else {
            if (this.mountedFullscreen || this.root.parentNode !== this.anchor) {
                this.mountedFullscreen = null;
                this.anchor.appendChild(this.root);
                if (focusInside) active.focus({ preventScroll: true });
            }
            this.root.classList.remove('is-in-fullscreen');
            this.root.classList.add('is-floating');
        }
    }

    destroy(): void {
        this.bodyObserver?.disconnect();
        this.bodyObserver = null;
        this.mountedFullscreen = null;
        this.anchor = null;
        this.root = null;
    }
}
