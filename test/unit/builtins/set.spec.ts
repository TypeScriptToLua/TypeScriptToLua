import * as tstl from "../../../src";
import * as util from "../../util";

test("set constructor", () => {
    util.testFunction`
        let myset = new Set();
        return myset.size;
    `.expectToMatchJsResult();
});

test("set iterable constructor", () => {
    util.testFunction`
        let myset = new Set(["a", "b"]);
        return myset.has("a") || myset.has("b");
    `.expectToMatchJsResult();
});

test("set iterable constructor set", () => {
    util.testFunction`
        let myset = new Set(new Set(["a", "b"]));
        return myset.has("a") || myset.has("b");
    `.expectToMatchJsResult();
});

test("set add", () => {
    util.testFunction`
        let myset = new Set();
        myset.add("a");
        return myset.has("a");
    `.expectToMatchJsResult();
});

test("set clear", () => {
    util.testFunction`
        let myset = new Set(["a", "b"]);
        myset.clear();
        return { size: myset.size, has: !myset.has("a") && !myset.has("b") };
    `.expectToMatchJsResult();
});

test("set delete", () => {
    util.testFunction`
        let myset = new Set(["a", "b"]);
        myset.delete("a");
        return myset.has("b") && !myset.has("a");
    `.expectToMatchJsResult();
});

test("set entries", () => {
    util.testFunction`
        let myset = new Set([5, 6, 7]);
        let count = 0;
        for (const [key, value] of myset.entries()) { count += key + value; }
        return count;
    `.expectToMatchJsResult();
});

test("set foreach", () => {
    util.testFunction`
        let myset = new Set([2, 3, 4]);
        let count = 0;
        myset.forEach(i => { count += i; });
        return count;
    `.expectToMatchJsResult();
});

test("set foreach keys", () => {
    util.testFunction`
        let myset = new Set([2, 3, 4]);
        let count = 0;
        myset.forEach((value, key) => { count += key; });
        return count;
    `.expectToMatchJsResult();
});

test("set has", () => {
    util.testFunction`
        let myset = new Set(["a", "c"]);
        return myset.has("a");
    `.expectToMatchJsResult();
});

test("set has after deleting keys", () => {
    util.testFunction`
        let myset = new Set(["a", "c"]);
        const results = [myset.has("c")];
        myset.delete("c");
        results.push(myset.has("c"));
        myset.delete("a");
        results.push(myset.has("a"))
        return results;
    `.expectToMatchJsResult();
});

test("set has false", () => {
    util.testFunction`
        let myset = new Set();
        return myset.has("a");
    `.expectToMatchJsResult();
});

test("set has null", () => {
    util.testFunction`
        let myset = new Set<string | null>(["a", "c"]);
        return myset.has(null);
    `.expectToMatchJsResult();
});

test("set keys", () => {
    util.testFunction`
        let myset = new Set([5, 6, 7]);
        let count = 0;
        for (const key of myset.keys()) { count += key; }
        return count;
    `.expectToMatchJsResult();
});

test("set values", () => {
    util.testFunction`
        let myset = new Set([5, 6, 7]);
        let count = 0;
        for (const value of myset.values()) { count += value; }
        return count;
    `.expectToMatchJsResult();
});

test.each([
    "let m = new Set()",
    "let m = new Set(); m.add(1)",
    "let m = new Set([1, 2])",
    "let m = new Set([1, 2]); m.clear()",
    "let m = new Set([1, 2]); m.delete(2)",
])("set size (%p)", code => {
    util.testFunction`${code}; return m.size`.expectToMatchJsResult();
});

const iterationMethods = ["entries", "keys", "values"];
describe.each(iterationMethods)("set.%s() preserves insertion order", iterationMethod => {
    test("basic", () => {
        util.testFunction`
            const myset = new Set();

            myset.add("x");
            myset.add("a");
            myset.add(4);
            myset.add("b");
            myset.add(1);
            myset.add("a");

            myset.delete("b");

            return [...myset.${iterationMethod}()];
        `.expectToMatchJsResult();
    });

    test("after removing last", () => {
        util.testFunction`
            const myset = new Set();

            myset.add("x");
            myset.add("a");
            myset.add(4);

            myset.delete(4);

            return [...myset.${iterationMethod}()];
        `.expectToMatchJsResult();
    });

    test("after removing first", () => {
        util.testFunction`
            const myset = new Set();

            myset.add("x");
            myset.add("a");
            myset.add(4);

            myset.delete("x");

            return [...myset.${iterationMethod}()];
        `.expectToMatchJsResult();
    });

    test("after removing all", () => {
        util.testFunction`
            const myset = new Set();

            myset.add("x");
            myset.add("a");

            myset.delete("a");
            myset.delete("x");

            return [...myset.${iterationMethod}()];
        `.expectToMatchJsResult();
    });
});

describe.each(iterationMethods)("set.%s() handles mutation", iterationMethod => {
    test("iterator persists after delete", () => {
        util.testFunction`
            const set1 = new Set<string | number>();
            set1.add(42);
            set1.add("forty two");

            const iterator1 = set1.${iterationMethod}();
            set1.delete(42);

            return iterator1.next().value;
        `.expectToMatchJsResult();
    });

    test("iterator with delete and add between iterations", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const iter = set.${iterationMethod}();
            iter.next(); // 1
            set.delete(2);
            set.add(4);
            const results: IteratorResult<any>[] = [];
            let r = iter.next();
            while (!r.done) { results.push({ done: r.done, value: r.value }); r = iter.next(); }
            return results;
        `.expectToMatchJsResult();
    });

    test("iterator does not restart after exhaustion", () => {
        util.testFunction`
            const set = new Set([1, 2]);
            const iter = set.${iterationMethod}();
            const results: boolean[] = [];
            results.push(iter.next().done!);
            results.push(iter.next().done!);
            results.push(iter.next().done!); // should be done
            results.push(iter.next().done!); // should still be done, not restart
            return results;
        `.expectToMatchJsResult();
    });

    // Per spec a finished iterator drops its set reference, so later add() must not revive it.
    test("exhausted iterator stays done after add()", () => {
        util.testFunction`
            const set = new Set([1]);
            const iter = set.${iterationMethod}();
            const r1 = iter.next();
            const r2 = iter.next();
            set.add(2);
            const r3 = iter.next();
            return [r1, r2, r3];
        `.expectToMatchJsResult();
    });

    test("exhausted iterator of empty set stays done after add()", () => {
        util.testFunction`
            const set = new Set<number>();
            const iter = set.${iterationMethod}();
            const r1 = iter.next();
            set.add(1);
            const r2 = iter.next();
            return [r1, r2];
        `.expectToMatchJsResult();
    });

    test("exhausted iterator stays done after compaction and add()", () => {
        util.testFunction`
            const set = new Set([1, 2, 3, 4]);
            const iter = set.${iterationMethod}();
            while (!iter.next().done) {}
            set.delete(1);
            set.delete(2);
            set.delete(3); // deleted > size: triggers compaction
            set.add(5);
            return iter.next();
        `.expectToMatchJsResult();
    });

    test("exhausted iterator stays done after clear() and add()", () => {
        util.testFunction`
            const set = new Set([1, 2]);
            const iter = set.${iterationMethod}();
            while (!iter.next().done) {}
            set.clear();
            set.add(3);
            set.add(4);
            return iter.next();
        `.expectToMatchJsResult();
    });

    test("for-of delete current entry continues to next", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                set.delete(value);
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current entry with only two entries", () => {
        util.testFunction`
            const set = new Set([1, 2]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                set.delete(value);
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete other entry during iteration", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                if (value === 1) { set.delete(2); }
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("forEach delete current entry continues to next", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            set.forEach(value => {
                visited.push(value);
                set.delete(value);
            });
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("forEach delete current and next entry", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            set.forEach(value => {
                visited.push(value);
                if (value === 1) { set.delete(1); set.delete(2); }
            });
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("forEach delete current then re-add", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            set.forEach(value => {
                visited.push(value);
                if (value === 1) { set.delete(1); set.delete(2); set.add(2); }
            });
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current and next entry", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                if (value === 1) { set.delete(1); set.delete(2); }
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current and all remaining entries", () => {
        util.testFunction`
            const set = new Set([1, 2, 3, 4]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                if (value === 1) { set.delete(1); set.delete(2); set.delete(3); }
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current and next then re-add next", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                if (value === 1) { set.delete(1); set.delete(2); set.add(2); }
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete then re-add same value", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: number[] = [];
            for (const value of set) {
                visited.push(value);
                if (value === 1) { set.delete(2); set.add(2); }
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });
});

// Per spec clear() empties entries in place, so live iterators go on to entries added afterwards.
describe.each(iterationMethods)("set.%s() handles clear during iteration", iterationMethod => {
    test("for-of clear then add visits only new entries", () => {
        util.testFunction`
            const set = new Set([1, 2]);
            const visited: unknown[] = [];
            for (const item of set.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) { set.clear(); set.add(10); set.add(11); set.add(12); }
            }
            return visited;
        `.expectToMatchJsResult();
    });

    test("for-of clear then add fewer entries than already visited", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: unknown[] = [];
            for (const item of set.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 2) { set.clear(); set.add(10); }
            }
            return visited;
        `.expectToMatchJsResult();
    });

    test("for-of clear without adding stops iteration", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: unknown[] = [];
            for (const item of set.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) set.clear();
            }
            return { visited, size: set.size };
        `.expectToMatchJsResult();
    });

    test("unstarted iterator visits only entries added after clear()", () => {
        util.testFunction`
            const set = new Set([1, 2]);
            const iter = set.${iterationMethod}();
            set.clear();
            set.add(3);
            return [...iter];
        `.expectToMatchJsResult();
    });

    test("two live iterators both move to entries added after clear()", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const iterA = set.${iterationMethod}();
            const iterB = set.${iterationMethod}();
            iterA.next();
            iterB.next();
            iterB.next();
            set.clear();
            set.add(10);
            set.add(11);
            return { a: [...iterA], b: [...iterB] };
        `.expectToMatchJsResult();
    });

    test("for-of clear twice then add", () => {
        util.testFunction`
            const set = new Set([1, 2, 3]);
            const visited: unknown[] = [];
            for (const item of set.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) {
                    set.clear();
                    set.add(10);
                    set.add(11);
                    set.clear();
                    set.add(20);
                }
            }
            return visited;
        `.expectToMatchJsResult();
    });

    test("iterator parked across compaction then clear()", () => {
        util.testFunction`
            const set = new Set([1, 2, 3, 4, 5, 6]);
            const iter = set.${iterationMethod}();
            iter.next();
            iter.next();
            for (let i = 1; i <= 4; i++) set.delete(i); // deleted > size: triggers compaction
            set.clear();
            set.add(7);
            set.add(8);
            return [...iter];
        `.expectToMatchJsResult();
    });

    test("for-of clear, add, then delete-triggered compaction", () => {
        util.testFunction`
            const set = new Set([1, 2, 3, 4]);
            const visited: unknown[] = [];
            for (const item of set.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) {
                    set.clear();
                    set.add(10);
                    set.add(11);
                    set.add(12);
                    set.delete(10);
                    set.delete(11); // deleted > size: triggers compaction
                }
            }
            return visited;
        `.expectToMatchJsResult();
    });
});

test("set forEach clear then add visits new entries", () => {
    util.testFunction`
        const set = new Set([1, 2]);
        const visited: number[] = [];
        set.forEach(value => {
            visited.push(value);
            if (value === 1) { set.clear(); set.add(10); set.add(11); set.add(12); }
        });
        return visited;
    `.expectToMatchJsResult();
});

// Adapted from V8's collection-iterator.js (TestSetIteratorMutations2/3)
// https://chromium.googlesource.com/v8/v8/+/main/test/mjsunit/es6/collection-iterator.js
describe("set iterator stress (v8-style)", () => {
    test("iterator survives mass add+delete between next() calls", () => {
        util.testFunction`
            const s = new Set<number>();
            s.add(1);
            s.add(2);
            const iter = s.values();
            const r1 = iter.next();
            s.delete(2);
            s.delete(1);
            for (let x = 2; x < 500; ++x) s.add(x);
            for (let x = 2; x < 500; ++x) s.delete(x);
            for (let x = 2; x < 1000; ++x) s.add(x);
            const r2 = iter.next();
            for (let x = 1001; x < 2000; ++x) s.add(x);
            s.delete(3);
            for (let x = 6; x < 2000; ++x) s.delete(x);
            const r3 = iter.next();
            s.delete(5);
            const r4 = iter.next();
            return [r1.value, r2.value, r3.value, r4.done];
        `.expectToMatchJsResult();
    });

    test("delete all then re-add, iterator finds re-added", () => {
        util.testFunction`
            const s = new Set<number>();
            s.add(1);
            s.add(2);
            const iter = s.values();
            const r1 = iter.next();
            s.delete(2);
            s.delete(1);
            s.add(2);
            const r2 = iter.next();
            const r3 = iter.next();
            return [r1.value, r2.value, r3.done];
        `.expectToMatchJsResult();
    });

    test("mass delete during for-of", () => {
        util.testFunction`
            const s = new Set<number>();
            for (let i = 0; i < 100; i++) s.add(i);
            const visited: number[] = [];
            for (const v of s) {
                visited.push(v);
                s.delete(v);
            }
            return { count: visited.length, size: s.size, first: visited[0], last: visited[visited.length - 1] };
        `.expectToMatchJsResult();
    });

    test("mass delete every other during for-of", () => {
        util.testFunction`
            const s = new Set<number>();
            for (let i = 0; i < 100; i++) s.add(i);
            const visited: number[] = [];
            for (const v of s) {
                visited.push(v);
                s.delete(v);
                s.delete(v + 1);
            }
            return { count: visited.length, size: s.size };
        `.expectToMatchJsResult();
    });
});

// See map.spec.ts "map memory" describe block for why compaction replaces
// the internal tables rather than relying on Lua shrinking them.
describe("set memory", () => {
    util.testEachVersion(
        "deleting values should not leak memory",
        () =>
            util.testFunction`
            collectgarbage("collect");
            const baseline = collectgarbage("count");

            const set = new Set<number>();
            for (let i = 1; i <= 10000; i++) set.add(i);
            for (let i = 1; i <= 10000; i++) set.delete(i);

            collectgarbage("collect");
            const after = collectgarbage("count");

            return {
                size: set.size,
                retained: Math.floor(after - baseline),
            };
        `.setTsHeader("/** @noSelf */ declare function collectgarbage(opt?: string): number;"),
        {
            ...util.expectEachVersionExceptJit(builder => builder.expectToEqual({ size: 0, retained: 0 })),
            [tstl.LuaTarget.Lua50]: false, // no collectgarbage("count")
        }
    );
});

test("instanceof Set without creating set", () => {
    util.testFunction`
        const myset = 3 as any;
        return myset instanceof Set;
    `.expectToMatchJsResult();
});

describe("new ECMAScript Set methods", () => {
    test("union", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6]);
            const set2 = new Set([4,5,6,7,8,9]);

            const intersection = set1.union(set2);
            return [...intersection];
        `.expectToEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    });

    test("union with empty sets", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6]);
            const set2 = new Set([]);

            const intersection = set1.union(set2);
            return [...intersection];
        `.expectToEqual([1, 2, 3, 4, 5, 6]);

        util.testFunction`
            const set1 = new Set([]);
            const set2 = new Set([4,5,6,7,8,9]);

            const intersection = set1.union(set2);
            return [...intersection];
        `.expectToEqual([4, 5, 6, 7, 8, 9]);
    });

    test("intersection", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6]);
            const set2 = new Set([4,5,6,7,8,9]);

            const intersection = set1.intersection(set2);
            return [...intersection];
        `.expectToEqual([4, 5, 6]);
    });

    test("intersection with empty sets", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6]);
            const set2 = new Set([]);

            const intersection = set1.intersection(set2);
            return [...intersection];
        `.expectToEqual([]);

        util.testFunction`
            const set1 = new Set([]);
            const set2 = new Set([4,5,6,7,8,9]);

            const intersection = set1.intersection(set2);
            return [...intersection];
        `.expectToEqual([]);
    });

    test("difference", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6]);
            const set2 = new Set([4,5,6,7,8,9]);

            const intersection = set1.difference(set2);
            return [...intersection];
        `.expectToEqual([1, 2, 3]);
    });

    test("symmetricDifference", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6]);
            const set2 = new Set([4,5,6,7,8,9]);

            const intersection = set1.symmetricDifference(set2);
            return [...intersection];
        `.expectToEqual([1, 2, 3, 7, 8, 9]);
    });

    test("isSubsetOf", () => {
        util.testFunction`
            const set1 = new Set([3,4,5,6]);
            const set2 = new Set([1,2,3,4,5,6,7,8,9]);

            return {
                set1SubsetOfSet2: set1.isSubsetOf(set2),
                set2SubsetOfSet1: set2.isSubsetOf(set1),
            };
        `.expectToEqual({
            set1SubsetOfSet2: true,
            set2SubsetOfSet1: false,
        });
    });

    test("isSubsetOf equal", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6,7,8,9]);
            const set2 = new Set([1,2,3,4,5,6,7,8,9]);

            return {
                set1SubsetOfSet2: set1.isSubsetOf(set2),
                set2SubsetOfSet1: set2.isSubsetOf(set1),
            };
        `.expectToEqual({
            set1SubsetOfSet2: true,
            set2SubsetOfSet1: true,
        });
    });

    test("isSubsetOf empty", () => {
        util.testFunction`
            const set1 = new Set([]);
            const set2 = new Set([1,2,3]);

            return {
                set1SubsetOfSet2: set1.isSubsetOf(set2),
                set2SubsetOfSet1: set2.isSubsetOf(set1),
            };
        `.expectToEqual({
            set1SubsetOfSet2: true,
            set2SubsetOfSet1: false,
        });
    });

    test("isSupersetOf", () => {
        util.testFunction`
            const set1 = new Set([3,4,5,6]);
            const set2 = new Set([1,2,3,4,5,6,7,8,9]);

            return {
                set1SupersetOfSet2: set1.isSupersetOf(set2),
                set2SupersetOfSet1: set2.isSupersetOf(set1),
            };
        `.expectToEqual({
            set1SupersetOfSet2: false,
            set2SupersetOfSet1: true,
        });
    });

    test("isSupersetOf equal", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6,7,8,9]);
            const set2 = new Set([1,2,3,4,5,6,7,8,9]);

            return {
                set1SupersetOfSet2: set1.isSupersetOf(set2),
                set2SupersetOfSet1: set2.isSupersetOf(set1),
            };
        `.expectToEqual({
            set1SupersetOfSet2: true,
            set2SupersetOfSet1: true,
        });
    });

    test("isSupersetOf empty", () => {
        util.testFunction`
            const set1 = new Set([]);
            const set2 = new Set([1,2,3]);

            return {
                set1SupersetOfSet2: set1.isSupersetOf(set2),
                set2SupersetOfSet1: set2.isSupersetOf(set1),
            };
        `.expectToEqual({
            set1SupersetOfSet2: false,
            set2SupersetOfSet1: true,
        });
    });

    test("isDisjointFrom", () => {
        util.testFunction`
            const set1 = new Set([3,4,5,6]);
            const set2 = new Set([7,8,9]);
            const set3 = new Set([1,2,3,4]);

            return {
                set1DisjointFromSet2: set1.isDisjointFrom(set2),
                set2DisjointFromSet1: set2.isDisjointFrom(set1),
                set1DisjointFromSet3: set1.isDisjointFrom(set3),
                set3DisjointFromSet1: set3.isDisjointFrom(set1),
            };
        `.expectToEqual({
            set1DisjointFromSet2: true,
            set2DisjointFromSet1: true,
            set1DisjointFromSet3: false,
            set3DisjointFromSet1: false,
        });
    });

    test("isDisjointFrom equal", () => {
        util.testFunction`
            const set1 = new Set([1,2,3,4,5,6,7,8,9]);
            const set2 = new Set([1,2,3,4,5,6,7,8,9]);

            return {
                set1DisjointFromSet2: set1.isDisjointFrom(set2),
                set2DisjointFromSet1: set2.isDisjointFrom(set1),
            };
        `.expectToEqual({
            set1DisjointFromSet2: false,
            set2DisjointFromSet1: false,
        });
    });

    test("isDisjointFrom empty", () => {
        util.testFunction`
            const set1 = new Set([]);
            const set2 = new Set([1,2,3]);

            return {
                set1DisjointFromSet2: set1.isDisjointFrom(set2),
                set2DisjointFromSet1: set2.isDisjointFrom(set1),
            };
        `.expectToEqual({
            set1DisjointFromSet2: true,
            set2DisjointFromSet1: true,
        });
    });
});

// Values that collide with internals: -1 marks an old array as cleared, 1 is the smallest new index stored in it,
// index 0 links it to its replacement, Infinity marks a finished iterator, and NaN cannot index a Lua table.
// false and "" are falsy but must not be taken for an empty slot. JS stores -0 as +0; the literal -0 is
// an integer zero in Lua 5.3+, so -(0 / 1) covers a float -0 there.
for (const first of ["-1", "0", "1", "Infinity", "-Infinity", "NaN", "false", '""', "-0", "-(0 / 1)"]) {
    util.testEachVersion(
        `for-of keeps iterating after delete-triggered compaction when the first value is ${first}`,
        () => util.testFunction`
            const first: number | boolean | string = ${first};
            const same = (a: unknown, b: unknown) => a === b || (Number.isNaN(a) && Number.isNaN(b));
            const set = new Set<number | boolean | string>([first, 10, 20, 30, 40]);
            const seen: Array<number | boolean | string> = [];
            for (const value of set) {
                seen.push(value);
                if (same(value, first)) {
                    set.delete(10);
                    set.delete(20);
                    set.delete(30);
                    set.add(50);
                }
            }
            set.add(first);
            const firstSeen = seen[0];
            return {
                firstSeen: same(firstSeen, first),
                firstSeenPositive: typeof firstSeen === "number" && 1 / firstSeen > 0,
                firstSeenText: firstSeen === 0 ? String(firstSeen) : undefined,
                restSeen: seen.slice(1),
                size: set.size,
                deleted: set.delete(first),
                has: set.has(first),
            };
        `,
        util.expectEachVersionExceptJit(builder => builder.expectToMatchJsResult())
    );
}

test("NaN works as a value", () => {
    util.testFunction`
        const set = new Set<number>([1, NaN, 2]);
        set.add(NaN);
        const values = [...set.values()].map(value => (Number.isNaN(value) ? "NaN" : value));
        const forEachSeen: Array<number | string> = [];
        set.forEach(value => forEachSeen.push(Number.isNaN(value) ? "NaN" : value));
        const before = { size: set.size, has: set.has(NaN), values, forEachSeen };
        const deleted = set.delete(NaN);
        return { before, deleted, has: set.has(NaN), size: set.size, deletedAgain: set.delete(NaN) };
    `.expectToMatchJsResult();
});

// The literal -0 is an integer zero in Lua 5.3+, so build a float -0 at runtime.
test("-0 and 0 are the same value", () => {
    util.testFunction`
        const negativeZero = -(0 / 1);
        const set = new Set<number>([negativeZero]);
        set.add(0);
        return { size: set.size, has: set.has(negativeZero), hasZero: set.has(0) };
    `.expectToMatchJsResult();
});
