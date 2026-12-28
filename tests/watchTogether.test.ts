import test from 'node:test';
import assert from 'node:assert/strict';

import {
  chunkWatchPosts,
  computePostsSignature,
  isFreshRevision,
  sanitizeWatchChatText,
  sanitizeWatchPost,
  sanitizeWatchSafeScreen,
  sanitizeWatchUrl,
} from '../frontend/src/features/games/watch/watchTypes';
import { WatchRoomManager } from '../frontend/src/features/games/watch/watchRoom';
import type { Post } from '../frontend/src/shared/types/index';

if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, String(value)); },
      removeItem: (key: string) => { store.delete(key); },
      clear: () => { store.clear(); },
    },
  });
}

function makePosts(count: number): Post[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx + 1,
    file_url: `https://api-cdn.rule34.xxx/media/${idx + 1}.jpg`,
    sample_url: `https://api-cdn.rule34.xxx/sample/${idx + 1}.jpg`,
    preview_url: `https://api-cdn.rule34.xxx/preview/${idx + 1}.jpg`,
    tags: `tag_${idx + 1} artist_name`,
    score: idx * 10,
    width: 1200,
    height: 900,
  }));
}

test('sanitizeWatchUrl removes auth params and accepts only bounded HTTPS Rule34 URLs', () => {
  assert.equal(sanitizeWatchUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeWatchUrl('data:text/html,<script>'), '');
  assert.equal(
    sanitizeWatchUrl('https://api-cdn.rule34.xxx/a.jpg?api_key=secret&user_id=123&ok=1'),
    'https://api-cdn.rule34.xxx/a.jpg?ok=1',
  );
  assert.equal(sanitizeWatchUrl('https://rule34.xxx/a.jpg'), 'https://rule34.xxx/a.jpg');
  assert.equal(sanitizeWatchUrl('http://api-cdn.rule34.xxx/a.jpg'), '');
  assert.equal(sanitizeWatchUrl('https://rule34.xxx.attacker.example/a.jpg'), '');
  assert.equal(sanitizeWatchUrl('https://cdn.example.com/a.jpg'), '');
  assert.equal(sanitizeWatchUrl(`https://rule34.xxx/${'a'.repeat(2048)}`), '');
  assert.equal(sanitizeWatchUrl('/api/proxy?url=abc&api_key=secret&user_id=42'), '');
});

test('sanitizeWatchPost strips missing URLs and keeps serializable metadata', () => {
  assert.equal(sanitizeWatchPost({ id: 1, file_url: '' }), null);
  const sanitized = sanitizeWatchPost({
    id: 42,
    file_url: 'https://api-cdn.rule34.xxx/42.mp4?api_key=hidden',
    tags: 'blue_sky solo',
    score: '99' as unknown as number,
    width: 1920,
    height: 1080,
  });
  assert.ok(sanitized);
  assert.equal(sanitized.id, 42);
  assert.equal(sanitized.file_url, 'https://api-cdn.rule34.xxx/42.mp4');
  assert.equal(sanitized.score, 99);
  assert.equal(sanitized.width, 1920);
});

test('chunkWatchPosts prioritizes chunk containing current focus index', () => {
  const posts = makePosts(55).map((p) => sanitizeWatchPost(p)!);
  const chunks = chunkWatchPosts(posts, 3, 20, 44);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].chunkIndex, 2);
  assert.equal(chunks[0].offset, 40);
  assert.ok(chunks[0].posts.some((p) => p.id === 45));
  assert.equal(chunks[1].chunkIndex, 1);
  assert.equal(chunks[2].chunkIndex, 0);
});

test('computePostsSignature changes when list length or key IDs change', () => {
  const postsA = makePosts(10);
  const postsB = makePosts(11);
  assert.notEqual(computePostsSignature(postsA), computePostsSignature(postsB));
  assert.equal(computePostsSignature([]), '0');
  assert.equal(isFreshRevision(5, 4), true);
  assert.equal(isFreshRevision(4, 4), false);
});

test('WatchRoomManager sends full snapshot and prioritized chunks to late joiners', () => {
  const host = new WatchRoomManager();
  host.isHost = true;
  host.active = true;
  host.roomId = 'ABCDE';
  host.inSession = true;
  host.roomData = {
    gameType: 'watch',
    status: 'watching',
    mode: 'watch',
    maxPlayers: 12,
    players: {
      [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
      viewer_late: { id: 'viewer_late', name: 'Late', isHost: false },
    },
  };

  const sentToLate: Array<{ type: string; [key: string]: unknown }> = [];
  host.sendToPlayer = (targetId, packet) => {
    if (targetId === 'viewer_late') {
      sentToLate.push(typeof packet === 'string' ? JSON.parse(packet) : packet);
    }
  };

  const posts = makePosts(45);
  host.hostSetPosts(posts, { query: 'landscape', isFavorites: false, totalCount: 120 });
  host.hostUpdateFullscreen({
    open: true,
    index: 42,
    postId: 43,
    infoOpen: true,
    videoTime: 12.5,
    videoPaused: false,
    updatedAt: Date.now(),
  });
  sentToLate.length = 0;

  host.sendFullSyncTo('viewer_late');

  assert.equal(sentToLate[0]?.type, 'WATCH_STATE');
  assert.equal(sentToLate[1]?.type, 'WATCH_POSTS_START');
  const chunkPackets = sentToLate.filter((p) => p.type === 'WATCH_POSTS_CHUNK');
  assert.equal(chunkPackets.length, 3);
  const firstChunk = chunkPackets[0].chunk as { chunkIndex: number; posts: Array<{ id: number }> };
  assert.equal(firstChunk.chunkIndex, 2);
  assert.ok(firstChunk.posts.some((p) => p.id === 43));

  // Replay packets into viewer WatchRoomManager and confirm monotonic reconstruction.
  let completedPosts = 0;
  let lastFsOpen = false;
  let lastFsPostId: string | number | null = null;
  let lastVideoTime = -1;

  const viewer = new WatchRoomManager({
    onPosts: (received, meta) => {
      if (meta.complete) completedPosts = received.length;
    },
    onFullscreen: (fs) => {
      lastFsOpen = fs.open;
      lastFsPostId = fs.postId;
    },
    onVideo: (payload) => {
      lastVideoTime = payload.videoTime;
    },
  });

  sentToLate.forEach((packet) => viewer.handleIncomingPacket({ ...packet, senderId: host.playerId }));

  assert.equal(completedPosts, 45);
  assert.equal(lastFsOpen, true);
  assert.equal(lastFsPostId, 43);

  // Stale video revision must be ignored; newer revision updates cleanly.
  viewer.handleIncomingPacket({
    type: 'WATCH_VIDEO',
    senderId: host.playerId,
    payload: { rev: 50, postId: 43, videoTime: 25, videoPaused: true, updatedAt: Date.now() },
  });
  assert.equal(lastVideoTime, 25);

  viewer.handleIncomingPacket({
    type: 'WATCH_VIDEO',
    senderId: host.playerId,
    payload: { rev: 10, postId: 43, videoTime: 2, videoPaused: false, updatedAt: Date.now() },
  });
  assert.equal(lastVideoTime, 25);
});

test('computePostsSignature updates when favorites stubs get enriched with media URLs', () => {
  const stubs: Post[] = [
    { id: 101, file_url: '' },
    { id: 102, file_url: '' },
  ];
  const enriched: Post[] = [
    { id: 101, file_url: 'https://cdn.example.com/101.jpg' },
    { id: 102, file_url: 'https://cdn.example.com/102.gif' },
  ];
  assert.notEqual(computePostsSignature(stubs), computePostsSignature(enriched));
});

test('WatchRoomManager propagates fullscreen exit scroll and grid/fullscreen WATCH_MEDIA with monotonic guards', () => {
  const host = new WatchRoomManager();
  host.isHost = true;
  host.active = true;
  host.roomId = 'WXYZ9';
  host.inSession = true;
  host.roomData = {
    gameType: 'watch',
    status: 'watching',
    mode: 'watch',
    maxPlayers: 12,
    players: {
      [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
      v1: { id: 'v1', name: 'Viewer', isHost: false },
    },
  };

  const sent: Array<Record<string, unknown>> = [];
  host.broadcast = (packet) => {
    sent.push(typeof packet === 'string' ? JSON.parse(packet) : { ...packet });
  };

  host.hostUpdateFullscreen({
    open: false,
    index: 12,
    postId: 999,
    infoOpen: false,
    videoTime: 0,
    videoPaused: true,
    updatedAt: Date.now(),
    scrollRatio: 0.42,
    scrollPostIndex: 12,
  });

  host.hostUpdateMedia({
    postId: 505,
    mediaType: 'gif',
    playing: true,
    currentTime: 0,
    isFullscreen: false,
  });

  host.hostUpdateMedia({
    postId: 777,
    mediaType: 'video',
    playing: true,
    currentTime: 8.5,
    isFullscreen: false,
  });

  let closedFsRatio = -1;
  let closedFsIdx = -1;
  const receivedMedia: Array<{ postId: string | number; mediaType: string; playing: boolean }> = [];
  const viewer = new WatchRoomManager({
    onFullscreen: (fs) => {
      closedFsRatio = fs.scrollRatio ?? -1;
      closedFsIdx = fs.scrollPostIndex ?? -1;
    },
    onMedia: (payload) => {
      receivedMedia.push({ postId: payload.postId, mediaType: payload.mediaType, playing: payload.playing });
    },
  });

  sent.forEach((pkt) => viewer.handleIncomingPacket({ ...pkt, senderId: host.playerId } as never));

  assert.equal(closedFsRatio, 0.42);
  assert.equal(closedFsIdx, 12);
  assert.equal(viewer.state.scrollPostIndex, 12);
  assert.equal(receivedMedia.length, 2);
  assert.deepEqual(receivedMedia[0], { postId: 505, mediaType: 'gif', playing: true });
  assert.deepEqual(receivedMedia[1], { postId: 777, mediaType: 'video', playing: true });

  // Stale media revision for post 505 must be ignored.
  viewer.handleIncomingPacket({
    type: 'WATCH_MEDIA',
    senderId: host.playerId,
    payload: { rev: 1, postId: 505, mediaType: 'gif', playing: false, currentTime: 0, isFullscreen: false, updatedAt: Date.now() },
  });
  assert.equal(receivedMedia.length, 2);
});

test('sanitizeWatchChatText collapses whitespace, drops blanks, and caps length', () => {
  assert.equal(sanitizeWatchChatText('   \n\t  '), '');
  assert.equal(sanitizeWatchChatText('  Привет   всем\nв   чате  '), 'Привет всем в чате');
  assert.equal(sanitizeWatchChatText('a'.repeat(400)).length, 300);
});

test('WatchRoomManager relays chat authoritatively, deduplicates msgId, rate-limits, and syncs history to late joiners', () => {
  const host = new WatchRoomManager();
  host.isHost = true;
  host.active = true;
  host.roomId = 'CHAT1';
  host.inSession = true;
  host.setPlayerName('HostUser');
  host.roomData = {
    gameType: 'watch',
    status: 'watching',
    mode: 'watch',
    maxPlayers: 12,
    players: {
      [host.playerId]: { id: host.playerId, name: 'HostUser', isHost: true },
      viewer_1: { id: 'viewer_1', name: 'Alice', isHost: false },
      viewer_2: { id: 'viewer_2', name: 'Bob', isHost: false },
    },
  };

  const broadcasts: Array<Record<string, unknown>> = [];
  const latePackets: Array<Record<string, unknown>> = [];
  host.broadcast = (packet) => {
    broadcasts.push(typeof packet === 'string' ? JSON.parse(packet) : { ...packet });
  };
  host.sendToPlayer = (targetId, packet) => {
    if (targetId === 'viewer_2') {
      latePackets.push(typeof packet === 'string' ? JSON.parse(packet) : { ...packet });
    }
  };

  const v1Received: Array<{ senderName: string; isHost: boolean; text: string }> = [];
  const viewer1 = new WatchRoomManager({
    onChatMessage: (msg) => {
      v1Received.push({ senderName: msg.senderName, isHost: msg.isHost, text: msg.text });
    },
  });
  viewer1.playerId = 'viewer_1';
  viewer1.active = true;
  viewer1.inSession = true;
  viewer1.setPlayerName('Alice');
  viewer1.sendToHost = (pkt) => {
    host.handleIncomingPacket({ ...pkt, senderId: 'viewer_1' } as never, 'viewer_1');
  };

  // Viewer sends a message -> gets local echo, host relays canonical WATCH_CHAT_MESSAGE (cannot spoof host/name).
  const optimistic = viewer1.sendChatMessage('  Привет  мир!  ');
  assert.ok(optimistic);
  assert.equal(v1Received.length, 1);
  assert.equal(v1Received[0]?.text, 'Привет мир!');
  assert.equal(broadcasts.length, 1);
  const relayed = broadcasts[0] as { type: string; chatMessage: { id: string; senderName: string; isHost: boolean; text: string } };
  assert.equal(relayed.type, 'WATCH_CHAT_MESSAGE');
  assert.equal(relayed.chatMessage.senderName, 'Alice');
  assert.equal(relayed.chatMessage.isHost, false);

  // Delivery of broadcast back to sender must deduplicate by msgId.
  viewer1.handleIncomingPacket({ type: relayed.type, senderId: host.playerId, chatMessage: relayed.chatMessage });
  assert.equal(v1Received.length, 1);

  // Rapid second message within 350ms from same sender should be dropped by host rate limit.
  host.handleIncomingPacket({
    type: 'WATCH_CHAT_SEND',
    senderId: 'viewer_1',
    msgId: 'spam_2',
    text: 'Too fast!',
  });
  assert.equal(broadcasts.length, 1);

  // Host sends a message -> broadcast arrives at viewer1.
  const hostMsg = host.sendChatMessage('Добро пожаловать!');
  assert.ok(hostMsg);
  const hostBroadcast = broadcasts[1] as { type: string; chatMessage: { id: string; senderName: string; isHost: boolean; text: string } };
  viewer1.handleIncomingPacket({ type: hostBroadcast.type, senderId: host.playerId, chatMessage: hostBroadcast.chatMessage });
  assert.equal(v1Received.length, 2);
  assert.deepEqual(v1Received[1], { senderName: 'HostUser', isHost: true, text: 'Добро пожаловать!' });

  // Late joiner receives full chat history inside WATCH_STATE.
  let lateHistoryCount = 0;
  const viewer2 = new WatchRoomManager({
    onChatHistory: (msgs) => {
      lateHistoryCount = msgs.length;
    },
  });
  viewer2.playerId = 'viewer_2';
  host.sendFullSyncTo('viewer_2');
  latePackets.forEach((pkt) => viewer2.handleIncomingPacket({ ...pkt, senderId: host.playerId } as never));
  assert.equal(lateHistoryCount, 2);
  assert.equal(viewer2.getChatMessages()[0]?.text, 'Привет мир!');
  assert.equal(viewer2.getChatMessages()[1]?.text, 'Добро пожаловать!');
});

test('sanitizeWatchSafeScreen and host safe screen broadcast open and close on viewers', () => {
  assert.equal(sanitizeWatchSafeScreen({ active: true, item: { filename: 'a.jpg', url: 'javascript:alert(1)', type: 'image' } })?.item?.url, '');
  assert.equal(sanitizeWatchSafeScreen({ active: true, item: { filename: 'a.jpg', url: '/safe_screen/a.jpg', type: 'image' } })?.item?.filename, 'a.jpg');

  const host = new WatchRoomManager();
  host.isHost = true;
  host.active = true;
  host.roomId = 'SAFE1';
  host.inSession = true;
  const sent: Array<Record<string, unknown>> = [];
  host.broadcast = (pkt) => {
    sent.push(typeof pkt === 'string' ? JSON.parse(pkt) : { ...pkt });
  };

  const received: Array<{ active: boolean; url?: string }> = [];
  const viewer = new WatchRoomManager({
    onSafeScreen: (payload) => {
      received.push({ active: payload.safeScreen.active, url: payload.safeScreen.item?.url });
    },
  });

  host.hostUpdateSafeScreen({
    active: true,
    item: { filename: 'cat.png', url: '/safe_screen/cat.png', type: 'image' },
  });
  host.hostUpdateSafeScreen({ active: false, item: null });
  assert.equal(sent.length, 2);
  sent.forEach((pkt) => viewer.handleIncomingPacket({ ...pkt, senderId: host.playerId } as never));
  assert.deepEqual(received, [
    { active: true, url: '/safe_screen/cat.png' },
    { active: false, url: undefined },
  ]);
});

test('WatchRoomManager broadcasts continuous scrollOffsetRatio without sticking to fixed card anchors', () => {
  const host = new WatchRoomManager();
  host.isHost = true;
  host.active = true;
  host.roomId = 'SCRL1';
  host.inSession = true;

  const sent: Array<Record<string, unknown>> = [];
  host.broadcast = (pkt) => {
    sent.push(typeof pkt === 'string' ? JSON.parse(pkt) : { ...pkt });
  };

  const receivedScroll: Array<{ ratio: number; postIndex: number; offsetRatio?: number }> = [];
  const viewer = new WatchRoomManager({
    onScroll: (ratio, postIndex, offsetRatio) => {
      receivedScroll.push({ ratio, postIndex, offsetRatio });
    },
  });

  // Host scrolls continuously through post 8: offsetRatio gradually shifts from 0.25 to 0.10.
  host.hostUpdateScroll(0.12, 8, 0.25);
  host.hostUpdateScroll(0.125, 8, 0.18);
  host.hostUpdateScroll(0.13, 8, 0.10);

  assert.equal(sent.length, 3);
  sent.forEach((pkt) => viewer.handleIncomingPacket({ ...pkt, senderId: host.playerId } as never));

  assert.equal(receivedScroll.length, 3);
  assert.deepEqual(receivedScroll[0], { ratio: 0.12, postIndex: 8, offsetRatio: 0.25 });
  assert.deepEqual(receivedScroll[1], { ratio: 0.125, postIndex: 8, offsetRatio: 0.18 });
  assert.deepEqual(receivedScroll[2], { ratio: 0.13, postIndex: 8, offsetRatio: 0.10 });
  assert.equal(viewer.state.scrollOffsetRatio, 0.10);
});

test('WatchRoomManager accepts equal-rev WATCH_STATE on explicit resync and resends missing post chunks', () => {
  const host = new WatchRoomManager();
  host.isHost = true;
  host.active = true;
  host.roomId = 'SYNC1';
  host.inSession = true;
  host.roomData = {
    gameType: 'watch',
    status: 'watching',
    mode: 'watch',
    maxPlayers: 12,
    players: {
      [host.playerId]: { id: host.playerId, name: 'Host', isHost: true },
      v1: { id: 'v1', name: 'Viewer', isHost: false },
    },
  };

  const sentToV1: Array<{ type: string; [key: string]: unknown }> = [];
  host.sendToPlayer = (targetId, packet) => {
    if (targetId === 'v1') {
      sentToV1.push(typeof packet === 'string' ? JSON.parse(packet) : packet);
    }
  };

  host.hostSetPosts(makePosts(45), { query: 'test', isFavorites: false, totalCount: 45 });
  sentToV1.length = 0;

  let stateUpdates = 0;
  let completedCount = 0;
  const viewer = new WatchRoomManager({
    onState: () => { stateUpdates += 1; },
    onPosts: (posts, meta) => { if (meta.complete) completedCount = posts.length; },
  });
  viewer.playerId = 'v1';
  viewer.active = true;
  viewer.sendToHost = (pkt) => {
    host.handleIncomingPacket({ ...pkt, senderId: 'v1' } as never, 'v1');
  };

  // Seed viewer with same rev as host (e.g. from a recent scroll packet).
  viewer.state.rev = host.state.rev;
  viewer.state.postsRev = host.state.postsRev;

  // Without explicit resync request, equal rev WATCH_STATE is ignored.
  host.sendFullSyncTo('v1');
  const firstBatch = [...sentToV1];
  sentToV1.length = 0;
  viewer.handleIncomingPacket({ ...firstBatch[0], senderId: host.playerId } as never);
  assert.equal(stateUpdates, 0);

  // After explicit requestSyncFromHost(), equal rev WATCH_STATE must be accepted.
  viewer.requestSyncFromHost();
  const resyncBatch = [...sentToV1];
  sentToV1.length = 0;
  viewer.handleIncomingPacket({ ...resyncBatch[0], senderId: host.playerId } as never);
  assert.equal(stateUpdates, 1);

  // Deliver WATCH_POSTS_START and only chunks 0 and 2 (simulate dropping chunk 1).
  viewer.handleIncomingPacket({ ...resyncBatch[1], senderId: host.playerId } as never);
  const chunks = resyncBatch.filter((p) => p.type === 'WATCH_POSTS_CHUNK');
  assert.equal(chunks.length, 3);
  chunks.forEach((pkt) => {
    const ch = pkt.chunk as { chunkIndex: number };
    if (ch.chunkIndex !== 1) {
      viewer.handleIncomingPacket({ ...pkt, senderId: host.playerId } as never);
    }
  });
  assert.equal(completedCount, 0);

  // Host receives WATCH_POSTS_MISSING for chunk 1 and sends only chunk 1.
  host.handleIncomingPacket(
    { type: 'WATCH_POSTS_MISSING', postsRev: host.state.postsRev, missingIndices: [1], senderId: 'v1' },
    'v1',
  );
  assert.equal(sentToV1.length, 1);
  assert.equal(sentToV1[0].type, 'WATCH_POSTS_CHUNK');
  assert.equal((sentToV1[0].chunk as { chunkIndex: number }).chunkIndex, 1);
  viewer.handleIncomingPacket({ ...sentToV1[0], senderId: host.playerId } as never);
  assert.equal(completedCount, 45);
  viewer.leaveRoom();
});


