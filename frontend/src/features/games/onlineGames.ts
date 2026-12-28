export const ONLINE_GAMES = [
    {
        gameType: 'puzzle',
        label: 'Пазл',
        icon: 'puzzle',
        openLobby: () => import('./gameLaunchers')
            .then(({ openPuzzleOnlineLobby }) => openPuzzleOnlineLobby())
            .catch((error: unknown) => logLobbyLoadError('puzzle', error)),
    },
    {
        gameType: 'guess',
        label: 'Больше / Меньше',
        icon: 'scales',
        openLobby: () => import('./gameLaunchers')
            .then(({ openGuessOnlineLobby }) => openGuessOnlineLobby())
            .catch((error: unknown) => logLobbyLoadError('guess', error)),
    },
    {
        gameType: 'watch',
        label: 'Совместный просмотр',
        icon: 'tv',
        openLobby: () => import('./gameLaunchers')
            .then(({ openWatchLobby }) => openWatchLobby())
            .catch((error: unknown) => logLobbyLoadError('watch', error)),
    },
] as const;

function logLobbyLoadError(gameType: string, error: unknown): void {
    console.error(`[OnlineGames] Failed to load ${gameType} lobby:`, error);
}

export type OnlineGameType = (typeof ONLINE_GAMES)[number]['gameType'];
export type OnlineGameIcon = (typeof ONLINE_GAMES)[number]['icon'];

export function getOnlineGame(gameType: string) {
    return ONLINE_GAMES.find((game) => game.gameType === gameType) ?? null;
}
