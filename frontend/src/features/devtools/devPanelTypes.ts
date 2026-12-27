export interface DevGalleryPost {
    file_url?: string;
    [key: string]: unknown;
}

export interface DevGalleryLike {
    isFavoritesActive?: boolean;
    currentPosts?: DevGalleryPost[];
    resultsDiv?: HTMLElement | null;
    currentColumns?: number;
    preloadMode?: string;
    observer?: IntersectionObserver | null;
    getDisplayedColumns?: () => number;
    getObserverRootMargin?: () => string;
    renderGallery?(...args: unknown[]): unknown;
    createCard?(...args: unknown[]): unknown;
    loadMedia?(card: HTMLElement, post: DevGalleryPost, idx: number): void;
}

export interface DevPanelOptions {
    getGallery?: () => DevGalleryLike | null;
}

interface NetEntry {
    path: string;
    code: string;
    ms: number;
}

export interface NetState {
    count: number;
    probes: number;
    errors: number;
    totalMs: number;
    lastPath: string;
    lastMs: number;
    codes: Record<string, number>;
    rateLimited: number;
    recent: NetEntry[];
}

export interface SelfTestVerdict {
    ok?: boolean | null;
    skipped?: boolean;
    detail?: string | null;
}

export interface SelfTestResult {
    label: string;
    ok: boolean | null;
    skipped: boolean;
    detail: string;
    ms: number;
}

export interface SelfTestState {
    results: SelfTestResult[];
    failed: number;
    skipped: number;
    ms: number;
}

export interface DragState {
    id: number;
    dx: number;
    dy: number;
    startX: number;
    startY: number;
}

export interface PerformanceMemory {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
}

export interface DevPanelNodes {
    head?: HTMLDivElement;
    tabs?: HTMLDivElement;
    body?: HTMLDivElement;
    log?: HTMLUListElement;
    tabButtons?: HTMLButtonElement[];
    subtitle?: HTMLSpanElement | null;
    collapseBtn?: HTMLButtonElement | null;
    closeBtn?: HTMLButtonElement | null;
    fps?: HTMLSpanElement;
    frame?: HTMLSpanElement;
    jank?: HTMLSpanElement;
    ram?: HTMLSpanElement;
    dom?: HTMLSpanElement;
    mode?: HTMLSpanElement;
    cards?: HTMLSpanElement;
    rendered?: HTMLSpanElement;
    videos?: HTMLSpanElement;
    cols?: HTMLSpanElement;
    preload?: HTMLSpanElement;
    reqs?: HTMLSpanElement;
    failed?: HTMLSpanElement;
    avg?: HTMLSpanElement;
    last?: HTMLSpanElement;
    codes?: HTMLSpanElement;
    rate?: HTMLSpanElement;
    requestLog?: HTMLUListElement;
    selfTest?: HTMLDivElement;
}

export type R34RequestInit = RequestInit & { __r34Probe?: boolean };
export type CardWithPost = HTMLElement & { _post?: DevGalleryPost };
