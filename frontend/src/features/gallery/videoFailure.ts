export type VideoFailureKind = 'offline' | 'retry' | 'broken';

export interface VideoFailureInput {
    online: boolean;
    errorCode: number | null;
    attempts: number;
}

export function classifyVideoFailure({
    online,
    errorCode,
    attempts,
}: VideoFailureInput): VideoFailureKind {
    if (!online || errorCode === 1 || errorCode === 2) return 'offline';
    if ((errorCode === 3 || errorCode === 4) && attempts < 1) return 'retry';
    return 'broken';
}
