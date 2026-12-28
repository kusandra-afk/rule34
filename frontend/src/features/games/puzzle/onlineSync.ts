// ============================================================
// Online Sync Manager - Handles Puzzle Multiplayer Packets
// ============================================================

import { showConfirmModal } from '../../../modals/confirmModal';
import { ONLINE_SYNC_TEXT, formatPlayerEventToast } from '../gameShell';

export class OnlineSync {
    static handleHostReceivedMessage(onlineMgr: any, clientPlayerId: string, packet: any): void {
        if (packet.type === 'JOIN') {
            const alreadyExists = !!onlineMgr.roomData.players[clientPlayerId];
            onlineMgr.roomData.players[clientPlayerId] = packet.player;
            if (!alreadyExists) {
                const toast = formatPlayerEventToast(packet.player.name, 'joined', onlineMgr.inGame);
                onlineMgr.showToast(toast.message, toast.type, toast.iconName);
            }
            onlineMgr.addSyncLog(`Игрок ${packet.player.name} вошел в лобби`);
            onlineMgr.broadcastRoomData();
            if (!onlineMgr.inGame) onlineMgr.updateLobbyPlayerList();
            // Вернувшийся посреди партии гость собирает пазл заново с нуля —
            // отдаём ему текущую расстановку деталей, иначе он видит пустое поле.
            if (
                onlineMgr.inGame &&
                onlineMgr.roomData.mode === 'coop' &&
                onlineMgr.game &&
                typeof onlineMgr.game.getBoardSnapshot === 'function'
            ) {
                const tiles = onlineMgr.game.getBoardSnapshot();
                if (tiles && tiles.length) {
                    onlineMgr.sendToPlayer(clientPlayerId, { type: 'COOP_STATE', tiles });
                }
            }
        } else if (packet.type === 'PLAYER_READY') {
            const readyPlayer = onlineMgr.roomData?.players?.[clientPlayerId];
            if (readyPlayer) {
                readyPlayer.ready = !!packet.ready;
                onlineMgr.broadcastRoomData();
                if (!onlineMgr.inGame) onlineMgr.updateLobbyPlayerList();
            }
        } else if (packet.type === 'RACE_PROGRESS') {
            if (onlineMgr.roomData.players[clientPlayerId]) {
                Object.assign(onlineMgr.roomData.players[clientPlayerId], packet);
                if (onlineMgr.roomData.mode === 'coop') {
                    onlineMgr.roomData.teamProgress = packet.progressPct;
                }
                onlineMgr.broadcast(packet);
                onlineMgr.updateOnlineHUD();
            }
        } else if (packet.type === 'COOP_DRAG') {
            packet.playerId = clientPlayerId;
            onlineMgr.broadcast(packet);
            if (onlineMgr.game && typeof onlineMgr.game.handleRemoteCoopDrag === 'function') {
                onlineMgr.game.handleRemoteCoopDrag(packet);
            }
        } else if (packet.type === 'COOP_MOVE') {
            onlineMgr.broadcast(packet);
            if (onlineMgr.game && typeof onlineMgr.game.handleRemoteCoopMove === 'function') {
                onlineMgr.game.handleRemoteCoopMove(packet);
            }
        } else if (packet.type === 'COOP_STATE_REQUEST') {
            // Гость переподключился и просит актуальное поле. Повторяет запрос,
            // потому что канал unreliable — один пакет со снимком может потеряться.
            if (
                onlineMgr.inGame &&
                onlineMgr.game &&
                typeof onlineMgr.game.getBoardSnapshot === 'function'
            ) {
                const tiles = onlineMgr.game.getBoardSnapshot();
                if (tiles && tiles.length) {
                    onlineMgr.sendToPlayer(clientPlayerId, { type: 'COOP_STATE', tiles });
                }
            }
        } else if (packet.type === 'EMOTE') {
            const emotePlayer = onlineMgr.roomData?.players?.[clientPlayerId];
            const emoteName = (emotePlayer && emotePlayer.name) || 'Игрок';
            const emoji = String(packet.emoji || '').slice(0, 8);
            // broadcast уходит только гостям — хост эмоцию гостя должен
            // показать себе сам, иначе её видит лишь отправитель.
            onlineMgr.showEmote(emoji, emoteName);
            onlineMgr.broadcast({
                type: 'EMOTE',
                emoji,
                name: emoteName,
                playerId: clientPlayerId,
            });
        } else if (packet.type === 'PLAYER_WIN') {
            if (packet.playerId !== clientPlayerId || packet.winnerId !== clientPlayerId) return;
            const winPlayer = onlineMgr.roomData?.players?.[clientPlayerId];
            if (winPlayer?.won) return;
            if (winPlayer) {
                winPlayer.won = true;
                winPlayer.surrendered = !!packet.isSurrendered;
                if (typeof packet.moves === 'number') winPlayer.moves = packet.moves;
                if (typeof packet.time === 'number') winPlayer.time = packet.time;
                if (!packet.isSurrendered) winPlayer.progressPct = 100;
            }
            if (onlineMgr.roomData && (onlineMgr.roomData.mode === 'coop' || !packet.isSurrendered)) {
                onlineMgr.roomData.status = 'finished';
            }
            onlineMgr.broadcast(packet);
            onlineMgr.handlePlayerWin(packet);
        } else if (packet.type === 'LEAVE') {
            const oldPlayer = onlineMgr.roomData?.players?.[clientPlayerId];
            if (oldPlayer) {
                const toast = formatPlayerEventToast(oldPlayer.name, 'left', onlineMgr.inGame);
                onlineMgr.showToast(toast.message, toast.type, toast.iconName);
            }
            delete onlineMgr.roomData.players[clientPlayerId];
            if (onlineMgr.game && typeof onlineMgr.game.clearRemoteDrag === 'function') {
                onlineMgr.game.clearRemoteDrag(clientPlayerId);
            }
            if (onlineMgr.currentVote?.votes) {
                delete onlineMgr.currentVote.votes[clientPlayerId];
                onlineMgr.checkVoteResult();
            }
            onlineMgr.broadcastRoomData();
            if (!onlineMgr.inGame) onlineMgr.updateLobbyPlayerList();
            else onlineMgr.updateOnlineHUD();
        } else if (packet.type === 'ACTION_REQUEST') {
            if (onlineMgr.currentVote) {
                onlineMgr.addSyncLog(`Уже идет голосование за ${onlineMgr.currentVote.actionType}`);
                return;
            }
            onlineMgr.currentVote = {
                actionType: packet.actionType,
                requesterId: clientPlayerId,
                requesterName: onlineMgr.roomData.players[clientPlayerId]?.name || 'Участник',
                votes: { [clientPlayerId]: true },
            };
            onlineMgr.broadcast({
                type: 'VOTING_STARTED',
                actionType: packet.actionType,
                requesterId: clientPlayerId,
                requesterName: onlineMgr.currentVote.requesterName,
            });
            if (clientPlayerId !== onlineMgr.playerId) {
                onlineMgr.showVoteDialog(packet.actionType, clientPlayerId, onlineMgr.currentVote.requesterName);
            }
            onlineMgr.checkVoteResult();
        } else if (packet.type === 'CAST_VOTE') {
            if (onlineMgr.currentVote && onlineMgr.currentVote.actionType === packet.actionType) {
                onlineMgr.currentVote.votes[clientPlayerId] = packet.vote;
                onlineMgr.checkVoteResult();
            }
        }
    }

    static handleClientReceivedMessage(onlineMgr: any, packet: any): void {
        if (packet.type === 'ROOM_DATA') {
            onlineMgr.roomData = packet.roomData;
            onlineMgr.gameMode = packet.roomData.mode;
            if (!onlineMgr.inGame) {
                const playerList = document.getElementById('pzPlayerList');
                if (!playerList) {
                    onlineMgr.renderLobbyUI();
                } else {
                    onlineMgr.updateLobbyPlayerList();
                    const previewImg = document.getElementById('pzPreviewImg');
                    if (previewImg && packet.roomData.postUrl) {
                        previewImg.style.backgroundImage = `url('${packet.roomData.postUrl}')`;
                    }
                    const piecesInfo = document.getElementById('pzPiecesInfoText');
                    if (piecesInfo && packet.roomData.targetPieces) {
                        if (packet.roomData.aspectRatio && onlineMgr.game) {
                            onlineMgr.game.aspectRatio = packet.roomData.aspectRatio;
                        }
                        const target = packet.roomData.targetPieces;
                        if (onlineMgr.game && typeof onlineMgr.game.calculateGrid === 'function') {
                            const { cols: c, rows: r } = onlineMgr.game.calculateGrid(
                                target,
                                onlineMgr.game.aspectRatio || 1.0
                            );
                            piecesInfo.textContent = `${c * r} деталей (${c}x${r})`;
                        } else {
                            piecesInfo.textContent = `${target} деталей`;
                        }
                    }
                    onlineMgr.updateLobbyPuzzleIdPill();
                }
            }
            if (packet.roomData.status === 'playing' && !onlineMgr.inGame) {
                onlineMgr.startGameFromData(packet.roomData);
            }
        } else if (packet.type === 'START_GAME') {
            onlineMgr.roomData = packet.roomData;
            onlineMgr.startGameFromData(packet.roomData);
        } else if (packet.type === 'RACE_PROGRESS') {
            if (onlineMgr.roomData?.players[packet.playerId]) {
                Object.assign(onlineMgr.roomData.players[packet.playerId], packet);
                if (onlineMgr.roomData.mode === 'coop') {
                    onlineMgr.roomData.teamProgress = packet.progressPct;
                }
                onlineMgr.updateOnlineHUD();
            }
        } else if (packet.type === 'COOP_MOVE') {
            if (
                packet.playerId !== onlineMgr.playerId &&
                onlineMgr.game &&
                typeof onlineMgr.game.handleRemoteCoopMove === 'function'
            ) {
                onlineMgr.game.handleRemoteCoopMove(packet);
            }
        } else if (packet.type === 'COOP_DRAG') {
            if (
                packet.playerId !== onlineMgr.playerId &&
                onlineMgr.game &&
                typeof onlineMgr.game.handleRemoteCoopDrag === 'function'
            ) {
                onlineMgr.game.handleRemoteCoopDrag(packet);
            }
        } else if (packet.type === 'COOP_STATE') {
            // Снимок поля может прийти раньше, чем гость достроил пазл после
            // переподключения (startGameFromData грузит картинку асинхронно) —
            // тогда держим его до готовности доски.
            onlineMgr._pendingCoopState = Array.isArray(packet.tiles) ? packet.tiles : null;
            onlineMgr.applyCoopStateIfReady();
        } else if (packet.type === 'EMOTE') {
            if (packet.playerId !== onlineMgr.playerId) {
                onlineMgr.showEmote(packet.emoji, packet.name);
            }
        } else if (packet.type === 'PLAYER_WIN') {
            const winPlayer = onlineMgr.roomData?.players?.[packet.winnerId];
            if (winPlayer?.won) return;
            if (winPlayer) {
                winPlayer.won = true;
                winPlayer.surrendered = !!packet.isSurrendered;
                if (typeof packet.moves === 'number') winPlayer.moves = packet.moves;
                if (typeof packet.time === 'number') winPlayer.time = packet.time;
                if (!packet.isSurrendered) winPlayer.progressPct = 100;
            }
            if (onlineMgr.roomData && (onlineMgr.roomData.mode === 'coop' || !packet.isSurrendered)) {
                onlineMgr.roomData.status = 'finished';
            }
            onlineMgr.handlePlayerWin(packet);
        } else if (packet.type === 'RETURN_TO_LOBBY') {
            onlineMgr.handleReturnToLobby(packet.roomData);
        } else if (packet.type === 'LEAVE' || packet.type === 'ROOM_CLOSED') {
            if (
                onlineMgr.roomData &&
                (packet.playerId === onlineMgr.roomData.hostId || packet.type === 'ROOM_CLOSED')
            ) {
                if (onlineMgr.active) {
                    onlineMgr.showToast(ONLINE_SYNC_TEXT.hostClosedToast, 'danger', 'ban');
                    showConfirmModal(
                        ONLINE_SYNC_TEXT.hostClosedModalTitle,
                        ONLINE_SYNC_TEXT.hostClosedModalBody,
                        { hideCancel: true, confirmLabel: 'Понятно' }
                    ).then(() => {
                        onlineMgr.leaveRoom();
                    });
                }
            } else if (onlineMgr.roomData?.players) {
                const oldPlayer = onlineMgr.roomData.players[packet.playerId];
                if (oldPlayer) {
                    const toast = formatPlayerEventToast(oldPlayer.name, 'left', onlineMgr.inGame);
                    onlineMgr.showToast(toast.message, toast.type, toast.iconName);
                }
                delete onlineMgr.roomData.players[packet.playerId];
                if (onlineMgr.game && typeof onlineMgr.game.clearRemoteDrag === 'function') {
                    onlineMgr.game.clearRemoteDrag(packet.playerId);
                }
                onlineMgr.updateLobbyPlayerList();
                onlineMgr.updateOnlineHUD();
            }
        } else if (packet.type === 'VOTING_STARTED') {
            if (packet.requesterId !== onlineMgr.playerId) {
                onlineMgr.showVoteDialog(packet.actionType, packet.requesterId, packet.requesterName);
            }
        } else if (packet.type === 'EXECUTE_ACTION') {
            onlineMgr.showToast(
                `Действие ${packet.actionType === 'RESTART' ? 'перезапуск' : 'автосбор'} одобрено командой!`,
                'success',
                'check'
            );
            onlineMgr.executeAction(packet.actionType);
        } else if (packet.type === 'VOTING_REJECTED') {
            onlineMgr.showToast('Команда отклонила действие!', 'danger');
        }
    }
}
