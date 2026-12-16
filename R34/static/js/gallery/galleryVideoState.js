import { StorageManager } from '../storage.js';

export class GalleryVideoState {
    constructor(gallery) {
        this.gallery = gallery;
    }

    getSavedPosition(post) {
        if (!post?.id) return 0;
        const postId = post.id;
        const storedTs = parseInt(localStorage.getItem(`r34_video_position_ts_${postId}`), 10);
        const now = Date.now();
        if (isNaN(storedTs) || now - storedTs > 10000) {
            localStorage.removeItem(`r34_video_position_${postId}`);
            localStorage.removeItem(`r34_video_position_ts_${postId}`);
            delete this.gallery._savedVideoPositions[postId];
            if (this.gallery._savedVideoPositionTimestamps) {
                delete this.gallery._savedVideoPositionTimestamps[postId];
            }
            return 0;
        }

        this.gallery._savedVideoPositionTimestamps =
            this.gallery._savedVideoPositionTimestamps || {};
        this.gallery._savedVideoPositionTimestamps[postId] = storedTs;
        if (typeof this.gallery._savedVideoPositions[postId] === 'number') {
            return this.gallery._savedVideoPositions[postId];
        }

        const stored = parseFloat(localStorage.getItem(`r34_video_position_${postId}`));
        if (!isNaN(stored) && stored > 0) {
            this.gallery._savedVideoPositions[postId] = stored;
            return stored;
        }
        return 0;
    }

    savePosition(postId, currentTime) {
        if (!postId || isNaN(currentTime) || currentTime < 0) return;
        const timestamp = Date.now();
        this.gallery._savedVideoPositions[postId] = currentTime;
        this.gallery._savedVideoPositionTimestamps =
            this.gallery._savedVideoPositionTimestamps || {};
        this.gallery._savedVideoPositionTimestamps[postId] = timestamp;
        StorageManager.setItem(`r34_video_position_${postId}`, currentTime.toString());
        StorageManager.setItem(`r34_video_position_ts_${postId}`, timestamp.toString());
        if (!this.gallery._videoPositionCleanupTimer) {
            this.gallery._videoPositionCleanupTimer = setTimeout(
                () => this.cleanupExpired(),
                10000
            );
        }
    }

    cleanupExpired() {
        this.gallery._videoPositionCleanupTimer = null;
        const now = Date.now();
        this.gallery._savedVideoPositionTimestamps =
            this.gallery._savedVideoPositionTimestamps || {};

        Object.keys(this.gallery._savedVideoPositionTimestamps).forEach(postId => {
            const ts = this.gallery._savedVideoPositionTimestamps[postId];
            if (isNaN(ts) || now - ts > 10000) {
                delete this.gallery._savedVideoPositionTimestamps[postId];
                delete this.gallery._savedVideoPositions[postId];
                localStorage.removeItem(`r34_video_position_${postId}`);
                localStorage.removeItem(`r34_video_position_ts_${postId}`);
            }
        });

        const keysToDelete = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith('r34_video_position_ts_')) continue;
            const postId = key.replace('r34_video_position_ts_', '');
            const ts = parseInt(localStorage.getItem(key), 10);
            if (isNaN(ts) || now - ts > 10000) {
                keysToDelete.push({ key, postId });
            }
        }
        keysToDelete.forEach(({ key, postId }) => {
            localStorage.removeItem(key);
            localStorage.removeItem(`r34_video_position_${postId}`);
            delete this.gallery._savedVideoPositions[postId];
            delete this.gallery._savedVideoPositionTimestamps[postId];
        });
    }

    scheduleExpiry(postId) {
        if (!postId) return;
        this.gallery._videoPositionExpiryTimers =
            this.gallery._videoPositionExpiryTimers || {};
        if (this.gallery._videoPositionExpiryTimers[postId]) {
            clearTimeout(this.gallery._videoPositionExpiryTimers[postId]);
        }
        this.gallery._videoPositionExpiryTimers[postId] = setTimeout(() => {
            delete this.gallery._videoPositionExpiryTimers[postId];
            localStorage.removeItem(`r34_video_position_${postId}`);
            localStorage.removeItem(`r34_video_position_ts_${postId}`);
            delete this.gallery._savedVideoPositions[postId];
            if (this.gallery._savedVideoPositionTimestamps) {
                delete this.gallery._savedVideoPositionTimestamps[postId];
            }
        }, 10000);
    }

    pauseAllGridVideos() {
        if (!this.gallery.resultsDiv) return;
        this.gallery.resultsDiv.querySelectorAll('video.media-content').forEach(video => {
            try {
                video.pause();
            } catch (error) {
                console.log('Error pausing grid video before fullscreen:', error);
            }
        });
    }
}
