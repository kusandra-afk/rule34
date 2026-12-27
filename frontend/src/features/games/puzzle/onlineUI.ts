import { type ToastType } from '../../../shared/utils/toast';
import {
    closeLobbyModal as closeLobbyModalImpl,
    createEmoteBar as createEmoteBarImpl,
    showToast as showToastImpl,
    type OnlineUIState,
} from './onlineUI/common';
import {
    renderLobbyUI as renderLobbyUIImpl,
    updateLobbyPlayerList as updateLobbyPlayerListImpl,
    updateLobbyPuzzleIdPill as updateLobbyPuzzleIdPillImpl,
} from './onlineUI/lobby';
import {
    renderLobbySetupUI as renderLobbySetupUIImpl,
    updateHostPiecesDropdown as updateHostPiecesDropdownImpl,
} from './onlineUI/lobbySetup';
import {
    renderSyncScreen as renderSyncScreenImpl,
    renderOnlineHUD as renderOnlineHUDImpl,
    updateOnlineHUD as updateOnlineHUDImpl,
} from './onlineUI/hud';
import { renderLeaderboardModal as renderLeaderboardModalImpl } from './onlineUI/leaderboard';

const onlineUIState: OnlineUIState = {
    get escHandler() {
        return OnlineUI._escHandler;
    },
    set escHandler(value) {
        OnlineUI._escHandler = value;
    },
    get roomDirectoryCleanup() {
        return OnlineUI._roomDirectoryCleanup;
    },
    set roomDirectoryCleanup(value) {
        OnlineUI._roomDirectoryCleanup = value;
    },
};

export class OnlineUI {
    static _escHandler: ((e: KeyboardEvent) => void) | null = null;
    static _roomDirectoryCleanup: (() => void) | null = null;

    static createEmoteBar(onlineMgr: any, className = ''): HTMLDivElement {
        return createEmoteBarImpl(onlineMgr, className);
    }

    static showToast(msg: string, type: ToastType = 'info', iconName: string | null = null): void {
        showToastImpl(msg, type, iconName);
    }

    static closeLobbyModal(): void {
        closeLobbyModalImpl(onlineUIState);
    }

    static renderLobbyUI(onlineMgr: any): void {
        renderLobbyUIImpl(onlineMgr, onlineUIState);
    }

    static renderLobbySetupUI(onlineMgr: any): void {
        renderLobbySetupUIImpl(onlineMgr, onlineUIState);
    }

    static updateHostPiecesDropdown(onlineMgr: any): void {
        updateHostPiecesDropdownImpl(onlineMgr);
    }

    static updateLobbyPlayerList(onlineMgr: any): void {
        updateLobbyPlayerListImpl(onlineMgr);
    }

    static updateLobbyPuzzleIdPill(onlineMgr: any): void {
        updateLobbyPuzzleIdPillImpl(onlineMgr);
    }

    static renderSyncScreen(onlineMgr: any, title: string, subtitle: string): void {
        renderSyncScreenImpl(onlineMgr, title, subtitle, onlineUIState);
    }

    static renderOnlineHUD(onlineMgr: any): void {
        renderOnlineHUDImpl(onlineMgr);
    }

    static updateOnlineHUD(onlineMgr: any): void {
        updateOnlineHUDImpl(onlineMgr);
    }

    static renderLeaderboardModal(onlineMgr: any, winData: any): void {
        renderLeaderboardModalImpl(onlineMgr, winData);
    }
}
