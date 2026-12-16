class MemoryCache {
    store = new Map();
    hits = 0;
    misses = 0;

    get(key) {
        const entry = this.store.get(key);
        if (!entry) {
            this.misses += 1;
            return undefined;
        }
        if (Date.now() > entry.expiresAt) {
            this.store.delete(key);
            this.misses += 1;
            return undefined;
        }
        this.hits += 1;
        return entry.value;
    }

    set(key, value, ttlMs = 30_000) {
        this.store.set(key, {
            value,
            expiresAt: Date.now() + ttlMs,
        });
    }

    async getOrSet(key, fetcher, ttlMs = 30_000) {
        const cached = this.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const fresh = await fetcher();
        this.set(key, fresh, ttlMs);
        return fresh;
    }

    invalidatePrefix(prefix) {
        let removed = 0;
        for (const key of this.store.keys()) {
            if (key.startsWith(prefix)) {
                this.store.delete(key);
                removed += 1;
            }
        }
        return removed;
    }

    clear() {
        this.store.clear();
    }

    stats() {
        const now = Date.now();
        for (const [key, entry] of this.store.entries()) {
            if (now > entry.expiresAt) {
                this.store.delete(key);
            }
        }
        return {
            entries: this.store.size,
            hits: this.hits,
            misses: this.misses,
        };
    }
}

export const cache = new MemoryCache();
