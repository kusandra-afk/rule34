export function handleRemoteCoopMove(game, packet) {
        if (!game.isPlaying || game.isSolving) return;
        const { srcTileId, leftPct, topPct, isTrayTarget, targetPos, playerName, playerId } = packet;
        
        // Clear any real-time drag visual for this player
        if (playerId) game.clearRemoteDrag(playerId);

        game._isApplyingRemoteMove = true;
        game.placeGroupComplex(srcTileId, leftPct, topPct, isTrayTarget, targetPos);
        game._isApplyingRemoteMove = false;
        
        if (game.onlineManager) {
            game.onlineManager.updateOnlineHUD();
        }
}

export function isTileRemoteLocked(game, tileId) {
        if (!game._remoteDrags || game._remoteDrags.size === 0) return false;
        const tile = game.tileById.get(tileId);
        for (const remoteDrag of game._remoteDrags.values()) {
            if (!remoteDrag || !remoteDrag.groupTileIds) continue;
            if (remoteDrag.groupTileIds.includes(tileId)) return true;
            if (tile && tile.groupId && remoteDrag.groupTileIds.some(id => {
                const gt = game.tileById.get(id);
                return gt && gt.groupId === tile.groupId;
            })) {
                return true;
            }
        }
        return false;
}

export function handleRemoteCoopDrag(game, packet) {
        const { playerId, srcTileId, leftPct, topPct, groupTileIds } = packet;
        if (!game.isPlaying || !game.board) return;

        let remoteDrag = game._remoteDrags.get(playerId);
        if (remoteDrag && remoteDrag.srcTileId !== srcTileId) {
            game.clearRemoteDrag(playerId);
            remoteDrag = null;
        }

        if (!remoteDrag) {
            const srcTile = game.tileById.get(srcTileId);
            if (!srcTile) return;

            const groupContainer = document.createElement('div');
            groupContainer.id = `remote-drag-${playerId}`;
            groupContainer.className = 'remote-puzzle-drag-clone';
            groupContainer.style.cssText = `position:absolute;pointer-events:none;z-index:99999;transition:none;margin:0;padding:0;will-change:transform;`;
            
            const boardRect = game.board.getBoundingClientRect();
            groupContainer.style.width = `${boardRect.width}px`;
            groupContainer.style.height = `${boardRect.height}px`;
            
            const F = 1.80; 
            groupTileIds.forEach(id => {
                const gt = game.tileById.get(id);
                const el = game.tileElements.get(id);
                if (gt && el) {
                    const clone = el.cloneNode(true);
                    clone.classList.remove('is-remote-locked', 'selected');
                    clone.style.cssText = `position:absolute;pointer-events:none;opacity:0.6;transition:none;margin:0;transform:scale(1);transform-origin:0 0;filter: brightness(1.2);`;
                    const gtData = game.getTileJigsawShape(gt.correctRow, gt.correctCol);
                    clone.style.width = `${gtData.tileW * F * 100}%`;
                    clone.style.height = `${gtData.tileH * F * 100}%`;
                    clone.style.left = `${gt.boardX - srcTile.boardX}%`;
                    clone.style.top = `${gt.boardY - srcTile.boardY}%`;
                    groupContainer.appendChild(clone);
                    el.style.opacity = '0.35';
                    el.classList.add('is-remote-locked');
                }
            });
            
            game.board.appendChild(groupContainer);
            remoteDrag = { srcTileId, groupTileIds, clone: groupContainer };
            game._remoteDrags.set(playerId, remoteDrag);
        }

        if (remoteDrag.clone) {
            remoteDrag.clone.style.left = `${leftPct}%`;
            remoteDrag.clone.style.top = `${topPct}%`;
        }
}

export function clearRemoteDrag(game, playerId) {
        const remoteDrag = game._remoteDrags.get(playerId);
        if (remoteDrag) {
            if (remoteDrag.clone) remoteDrag.clone.remove();
            remoteDrag.groupTileIds.forEach(id => {
                const el = game.tileElements.get(id);
                if (el) {
                    el.style.opacity = '1';
                    el.classList.remove('is-remote-locked');
                }
            });
            game._remoteDrags.delete(playerId);
        }
}
