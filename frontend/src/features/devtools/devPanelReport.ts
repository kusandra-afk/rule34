import { getLanguage } from '../../shared/i18n/i18n';
import type { DevGalleryLike, NetState, PerformanceMemory, SelfTestState } from './devPanelTypes';

export const fmtMb = (bytes: number): string => (bytes / 1024 / 1024).toFixed(0);

export function staticVersions(): { main: string | null; devPanel: string | null; css: string | null } {
        const versionOf = (src: string | null | undefined): string | null => {
            if (!src) return null;
            try {
                return new URL(src, window.location.href).searchParams.get('v') || null;
            } catch {
                return null;
            }
        };
        const script = document.querySelector('script[src*="main.js"]');
        const link = document.querySelector('link[href*="devpanel.css"]');
        const panelEntry = performance
            .getEntriesByType('resource')
            .map((entry) => entry.name)
            .filter((name) => name.includes('devPanel'))
            .pop();
        return {
            main: script ? versionOf(script.getAttribute('src')) : null,
            devPanel: versionOf(panelEntry),
            css: link ? versionOf(link.getAttribute('href')) : null
        };
}

interface DevPanelReportContext {
    gallery: DevGalleryLike | null;
    fps: number;
    net: NetState;
    errorCount: number;
    errors: string[];
    selfTest: SelfTestState | null;
    versions: { main: string | null; devPanel: string | null; css: string | null };
}

export function buildReport(context: DevPanelReportContext): Record<string, unknown> {
        const g: DevGalleryLike = context.gallery || {};
        const mem = (performance as Performance & { memory?: PerformanceMemory }).memory;
        return {
            time: new Date().toISOString(),
            page: window.location.pathname,
            viewport: `${window.innerWidth}x${window.innerHeight}`,
            language: getLanguage() || '—',
            fps: context.fps,
            memoryMb: mem ? fmtMb(mem.usedJSHeapSize) : null,
            domNodes: document.getElementsByTagName('*').length,
            gallery: {
                mode: g.isFavoritesActive ? 'favorites' : 'gallery',
                posts: g.currentPosts ? g.currentPosts.length : 0,
                rendered: g.resultsDiv ? g.resultsDiv.querySelectorAll('.media-container').length : 0,
                videos: g.resultsDiv ? g.resultsDiv.querySelectorAll('video.media-content').length : 0,
                columns: g.currentColumns ?? null,
                preloadMode: g.preloadMode || null
            },
            network: {
                ...context.net,
                avgMs: context.net.count ? Math.round(context.net.totalMs / context.net.count) : 0
            },
            errors: { count: context.errorCount, last: context.errors.slice(-10) },
            selfTest: context.selfTest
                ? {
                      durationMs: context.selfTest.ms,
                      failed: context.selfTest.failed,
                      skipped: context.selfTest.skipped,
                      checks: context.selfTest.results
                  }
                : null,
            versions: context.versions,
            userAgent: navigator.userAgent
        };
}
