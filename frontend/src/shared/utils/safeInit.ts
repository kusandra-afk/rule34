const failedInits = new Set<string>();

type CatchableThenable = PromiseLike<unknown> & {
    catch(onRejected: (reason: unknown) => unknown): unknown;
};

function isCatchableThenable(value: unknown): value is CatchableThenable {
    if ((typeof value !== 'object' || value === null) && typeof value !== 'function') {
        return false;
    }
    return (
        'then' in value &&
        typeof value.then === 'function' &&
        'catch' in value &&
        typeof value.catch === 'function'
    );
}

export function safeInit<T>(name: string, init: () => T, fallback: T): T {
    try {
        const value = init();
        if (isCatchableThenable(value)) {
            value.catch((error) => {
                failedInits.add(name);
                console.error('[R34] init failed: ' + name, error);
            });
        }
        return value;
    } catch (error) {
        failedInits.add(name);
        console.error('[R34] init failed: ' + name, error);
        return fallback;
    }
}

export function safeCall(name: string, fn: () => void): void {
    try {
        fn();
    } catch (error) {
        failedInits.add(name);
        console.error('[R34] cleanup failed: ' + name, error);
    }
}

export function getFailedInits(): readonly string[] {
    return [...failedInits];
}
