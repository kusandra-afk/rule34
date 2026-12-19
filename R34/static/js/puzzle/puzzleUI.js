import { showCompletedModal } from './puzzleLibraryModal.js';
import { showFullImage } from './puzzleFullImage.js';
import { showPuzzleStats } from './puzzleStatsModal.js';

export class PuzzleUI {
    static async showCompletedModal(puzzleGame) {
        return showCompletedModal(puzzleGame);
    }

    static showFullImage(src, postId = '', puzzle = null) {
        return showFullImage(src, postId, puzzle);
    }

    static async showPuzzleStats(puzzleGame, puzzle, fromLibrary = false) {
        return showPuzzleStats(puzzleGame, puzzle, fromLibrary);
    }
}
