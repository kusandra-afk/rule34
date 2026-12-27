/**
 * Excluded Tags sync.
 *
 * Excluded tags are managed inline via the tag chips above the search bar; the
 * old settings popup (#tag-modal) is gone. This module only keeps the saved
 * excluded-tags list in sync with tagSearch's active tags.
 */

export interface ExcludedTagsSyncSearchRef {
    activeTags: Array<{ value: string; active: boolean }>;
    updateActiveTagsDisplay(): void;
}

export interface ExcludedTagsSyncOptions {
    getSavedExcludedTags?: () => string[];
    saveSavedExcludedTags?: (tags: string[]) => Promise<void>;
    getTagSearch?: () => ExcludedTagsSyncSearchRef | null;
    onReloadSearch?: () => void;
}

export class ExcludedTagsSync {
    getSavedExcludedTags: () => string[];
    saveSavedExcludedTags: (tags: string[]) => Promise<void>;
    getTagSearch: () => ExcludedTagsSyncSearchRef | null;
    onReloadSearch: () => void;
    initialized = false;

    constructor(options: ExcludedTagsSyncOptions = {}) {
        this.getSavedExcludedTags = options.getSavedExcludedTags || (() => []);
        this.saveSavedExcludedTags = options.saveSavedExcludedTags || (async () => {});
        this.getTagSearch = options.getTagSearch || (() => null);
        this.onReloadSearch = options.onReloadSearch || (() => {});
    }

    init(): void {
        if (this.initialized) return;
        this.initialized = true;

        this.syncInitialTagsToSearch();
    }

    syncInitialTagsToSearch(): void {
        const tagSearch = this.getTagSearch();
        if (!tagSearch || !tagSearch.activeTags) return;

        const initialExcluded = this.getSavedExcludedTags();

        tagSearch.activeTags = tagSearch.activeTags.filter((t) => {
            if (t.active) return true;
            return initialExcluded.includes(t.value);
        });

        initialExcluded.forEach((tag) => {
            if (!tagSearch.activeTags.some((t) => t.value === tag)) {
                tagSearch.activeTags.push({ value: tag, active: false });
            }
        });
        tagSearch.updateActiveTagsDisplay();
    }
}
