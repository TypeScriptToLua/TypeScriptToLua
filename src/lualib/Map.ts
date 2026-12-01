// Insertion-ordered Map using flat arrays with tombstone deletion and
// V8-style version chain compaction. Deleted entries become nil (tombstones);
// iterators skip them via idx++. Compaction creates new arrays and links
// old → new at index 0; iterators transition lazily by looking up their
// new index in the old array. A finished iterator parks idx at Infinity so
// later inserts can't revive it.
//
// An obsolete array is never read for data again (iterators transition
// before reading), so like V8 its slots are reused: slot i holds the new
// index of the position following i, or index 1 holds
// CLEARED_TABLE_SENTINEL after clear(). These stay in Lua's array part.
//
// Unlike V8, which lists removed hole positions and counts those before the
// iterator, this direct mapping makes each transition O(1).
//
// Using integer-indexed arrays (orderedKeys/orderedValues) for the insertion
// order leverages Lua's array part: sequential integer keys are stored in
// contiguous memory, making iteration a simple pointer offset (~2-3 cycles)
// rather than a hash table lookup (~15-50 cycles per step).
//
// Based on V8's OrderedHashTable (ordered-hash-table.cc: Rehash, Clear, Transition):
//   https://chromium.googlesource.com/v8/v8/+/main/src/objects/ordered-hash-table.cc

// Written by clear() at obsolete[1], where compact() stores a new index (>= 1).
// V8 kClearedTableSentinel: https://chromium.googlesource.com/v8/v8/+/c7c19254deff6b77a73c80e1b47f131b0162a13b/src/objects/ordered-hash-table.h#204
const CLEARED_TABLE_SENTINEL = -1;

// Lua tables reject NaN as an index, so keyIndex files a NaN key under this placeholder.
const NAN_KEY = {};

// V8 OrderedHashTableIterator::Transition (0-based there, 1-based here):
// https://chromium.googlesource.com/v8/v8/+/c7c19254deff6b77a73c80e1b47f131b0162a13b/src/objects/ordered-hash-table.cc#1448
function transitionIndex(this: void, obsolete: LuaTable<number, unknown>, idx: number): number {
    if (idx === Infinity) return idx; // exhausted iterators stay done
    if (idx === 1 || obsolete.get(1) === CLEARED_TABLE_SENTINEL) return 1;
    return obsolete.get(idx - 1) as number;
}

export class Map<K extends AnyNotNil, V> {
    public static [Symbol.species] = Map;
    public [Symbol.toStringTag] = "Map";

    public size = 0;

    // Flat array storage (1-based indices for Lua)
    private keyIndex = new LuaTable<AnyNotNil, number>();
    private orderedKeys = new LuaTable<number, K>();
    private orderedValues = new LuaTable<number, V>();
    private nextSlot = 1;
    private deletedCount = 0;

    constructor(entries?: Iterable<readonly [K, V]> | Array<readonly [K, V]>) {
        if (entries === undefined) return;

        const iterable = entries as Iterable<[K, V]>;
        if (iterable[Symbol.iterator]) {
            // Iterate manually because Map is compiled with ES5 which doesn't support Iterables in for...of
            const iterator = iterable[Symbol.iterator]();
            while (true) {
                const result = iterator.next();
                if (result.done) {
                    break;
                }

                const value: [K, V] = result.value; // Ensures index is offset when tuple is accessed
                this.set(value[0], value[1]);
            }
        } else {
            const array = entries as Array<[K, V]>;
            for (const kvp of array) {
                this.set(kvp[0], kvp[1]);
            }
        }
    }

    // O(1): mark the old arrays cleared rather than recording each slot as a hole.
    // V8 Clear: https://chromium.googlesource.com/v8/v8/+/c7c19254deff6b77a73c80e1b47f131b0162a13b/src/objects/ordered-hash-table.cc#122
    public clear(): void {
        const oldKeys = this.orderedKeys as LuaTable<number, unknown>;
        const oldValues = this.orderedValues as LuaTable<number, unknown>;
        this.keyIndex = new LuaTable();
        this.orderedKeys = new LuaTable();
        this.orderedValues = new LuaTable();
        oldKeys.set(1, CLEARED_TABLE_SENTINEL);
        oldKeys.set(0, this.orderedKeys);
        oldValues.set(0, this.orderedValues);
        this.nextSlot = 1;
        this.size = 0;
        this.deletedCount = 0;
    }

    public delete(key: K): boolean {
        const indexKey = key !== key ? NAN_KEY : key;
        const idx = this.keyIndex.get(indexKey);
        if (idx === undefined) return false;
        this.size--;
        this.deletedCount++;
        this.keyIndex.delete(indexKey);
        this.orderedKeys.delete(idx);
        this.orderedValues.delete(idx);

        if (this.deletedCount > this.size) {
            this.compact();
        }
        return true;
    }

    // Compaction is needed because nextSlot grows monotonically — deleted
    // entries leave nil tombstones but Lua tables don't shrink on nil
    // assignment. Lua only resizes a table during rehash, and rehash only
    // triggers when a hash-part insert exhausts free nodes (ltable.c:
    // luaH_newkey → getfreepos → rehash). Since orderedKeys uses sequential
    // integer indices (array part), normal inserts rarely touch the hash
    // part, so rehash won't trigger naturally to reclaim the space.
    //
    // V8-style: copy live entries to new arrays, link old[0] → new. Active
    // iterators hold old arrays and transition lazily on next() by reading
    // their new index from old[idx - 1].
    //
    // keyIndex is rebuilt as well, like V8's Rehash allocating fresh hash
    // buckets: a table that once held many keys keeps its capacity, and Lua
    // 5.5 no longer shrinks the array part on an unrelated rehash.
    //
    // Index 0 goes to Lua's hash part, so it doesn't conflict with the
    // 1-based entries.
    private compact(): void {
        const oldKeys = this.orderedKeys;
        const oldValues = this.orderedValues;
        const oldNextSlot = this.nextSlot;
        const newKeys = new LuaTable<number, K>();
        const newValues = new LuaTable<number, V>();
        const newKeyIndex = new LuaTable<AnyNotNil, number>();
        const transitions = oldKeys as LuaTable<number, unknown>;
        let newSlot = 1;

        for (let i = 1; i < oldNextSlot; i++) {
            const k = oldKeys.get(i);
            if (k !== undefined) {
                newKeys.set(newSlot, k);
                newValues.set(newSlot, oldValues.get(i));
                newKeyIndex.set(k !== k ? NAN_KEY : k, newSlot);
                newSlot++;
            }
            // Slot i was just read, so it can now hold the new index of position i + 1
            transitions.set(i, newSlot);
        }

        oldKeys.set(0, newKeys as any);
        oldValues.set(0, newValues as any);

        this.keyIndex = newKeyIndex;
        this.orderedKeys = newKeys;
        this.orderedValues = newValues;
        this.nextSlot = newSlot;
        this.deletedCount = 0;
    }

    public forEach(callback: (value: V, key: K, map: Map<K, V>) => any): void {
        for (const key of this.keys()) {
            callback(this.orderedValues.get(this.keyIndex.get(key !== key ? NAN_KEY : key)), key, this);
        }
    }

    public get(key: K): V | undefined {
        const idx = this.keyIndex.get(key !== key ? NAN_KEY : key);
        if (idx === undefined) return undefined;
        return this.orderedValues.get(idx);
    }

    public has(key: K): boolean {
        return this.keyIndex.get(key !== key ? NAN_KEY : key) !== undefined;
    }

    public set(key: K, value: V): this {
        const indexKey = key !== key ? NAN_KEY : key;
        const existingIdx = this.keyIndex.get(indexKey);
        if (existingIdx !== undefined) {
            this.orderedValues.set(existingIdx, value);
        } else {
            this.size++;
            const idx = this.nextSlot;
            this.nextSlot = idx + 1;
            this.keyIndex.set(indexKey, idx);
            // JS stores -0 as +0
            this.orderedKeys.set(idx, indexKey === 0 ? (0 as unknown as K) : key);
            this.orderedValues.set(idx, value);
        }
        return this;
    }

    public [Symbol.iterator](): IterableIterator<[K, V]> {
        return this.entries();
    }

    // entries/keys/values are intentionally kept inline (not refactored into
    // a shared helper) to avoid per-step function call overhead on this hot path.
    public entries(): IterableIterator<[K, V]> {
        let keys = this.orderedKeys;
        let vals = this.orderedValues;
        const map = this; // eslint-disable-line @typescript-eslint/no-this-alias
        let idx = 1;
        return {
            [Symbol.iterator](): IterableIterator<[K, V]> {
                return this;
            },
            next(): IteratorResult<[K, V]> {
                while (keys.get(0) !== undefined) {
                    idx = transitionIndex(keys as LuaTable<number, unknown>, idx);
                    vals = vals.get(0) as any;
                    keys = keys.get(0) as any;
                }
                while (idx < map.nextSlot && keys.get(idx) === undefined) {
                    idx++;
                }
                if (idx >= map.nextSlot) {
                    idx = Infinity;
                    return { done: true, value: undefined! };
                }
                const i = idx;
                idx++;
                return { done: false, value: [keys.get(i), vals.get(i)] as [K, V] };
            },
        };
    }

    public keys(): IterableIterator<K> {
        let keys = this.orderedKeys;
        const map = this; // eslint-disable-line @typescript-eslint/no-this-alias
        let idx = 1;
        return {
            [Symbol.iterator](): IterableIterator<K> {
                return this;
            },
            next(): IteratorResult<K> {
                while (keys.get(0) !== undefined) {
                    idx = transitionIndex(keys as LuaTable<number, unknown>, idx);
                    keys = keys.get(0) as any;
                }
                while (idx < map.nextSlot && keys.get(idx) === undefined) {
                    idx++;
                }
                if (idx >= map.nextSlot) {
                    idx = Infinity;
                    return { done: true, value: undefined! };
                }
                const i = idx;
                idx++;
                return { done: false, value: keys.get(i) };
            },
        };
    }

    public values(): IterableIterator<V> {
        let keys = this.orderedKeys;
        let vals = this.orderedValues;
        const map = this; // eslint-disable-line @typescript-eslint/no-this-alias
        let idx = 1;
        return {
            [Symbol.iterator](): IterableIterator<V> {
                return this;
            },
            next(): IteratorResult<V> {
                while (keys.get(0) !== undefined) {
                    idx = transitionIndex(keys as LuaTable<number, unknown>, idx);
                    vals = vals.get(0) as any;
                    keys = keys.get(0) as any;
                }
                while (idx < map.nextSlot && keys.get(idx) === undefined) {
                    idx++;
                }
                if (idx >= map.nextSlot) {
                    idx = Infinity;
                    return { done: true, value: undefined! };
                }
                const i = idx;
                idx++;
                return { done: false, value: vals.get(i) };
            },
        };
    }
}
