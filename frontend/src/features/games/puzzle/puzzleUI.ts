import { showCompletedModal } from './puzzleLibraryModal';
import { showFullImage } from './puzzleFullImage';
import { showPuzzleStats } from './puzzleStatsModal';

export class PuzzleUI {
    static async showCompletedModal(puzzleGame: any): Promise<void> {
        return showCompletedModal(puzzleGame);
    }

    static showFullImage(src: string, postId: string | number = '', puzzle: any = null): void {
        return showFullImage(src, postId, puzzle);
    }

    static async showPuzzleStats(puzzleGame: any, puzzle: any, fromLibrary = false): Promise<void> {
        return showPuzzleStats(puzzleGame, puzzle, fromLibrary);
    }
}
