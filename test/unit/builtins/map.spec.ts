import * as tstl from "../../../src";
import * as util from "../../util";

test("map constructor", () => {
    util.testFunction`
        let mymap = new Map();
        return mymap.size;
    `.expectToMatchJsResult();
});

test("map iterable constructor", () => {
    util.testFunction`
        let mymap = new Map([["a", "c"],["b", "d"]]);
         return mymap.has("a") && mymap.has("b");
    `.expectToMatchJsResult();
});

test("map iterable constructor map", () => {
    util.testFunction`
        let mymap = new Map(new Map([["a", "c"],["b", "d"]]));
        return mymap.has("a") && mymap.has("b");
    `.expectToMatchJsResult();
});

test("map clear", () => {
    const mapTS = 'let mymap = new Map([["a", "c"],["b", "d"]]); mymap.clear();';
    util.testExpression("mymap.size").setTsHeader(mapTS).expectToMatchJsResult();

    util.testExpression('!mymap.has("a") && !mymap.has("b")').setTsHeader(mapTS).expectToMatchJsResult();
});

test("map delete", () => {
    util.testFunction`
        let mymap = new Map([["a", "c"],["b", "d"]]);
        mymap.delete("a");
        return mymap.has("b") && !mymap.has("a");
    `.expectToMatchJsResult();
});

test("map entries", () => {
    util.testFunction`
        let mymap = new Map([[5, 2],[6, 3],[7, 4]]);
        let count = 0;
        for (const [key, value] of mymap.entries()) { count += key + value; }
        return count;
    `.expectToMatchJsResult();
});

test("map foreach", () => {
    util.testFunction(
        `let mymap = new Map([["a", 2],["b", 3],["c", 4]]);
        let count = 0;
        mymap.forEach(i => count += i);
        return count;`
    ).expectToMatchJsResult();
});

test("map foreach keys", () => {
    util.testFunction`
        let mymap = new Map([[5, 2],[6, 3],[7, 4]]);
        let count = 0;
        mymap.forEach((value, key) => { count += key; });
        return count;
    `.expectToMatchJsResult();
});

test("map get", () => {
    util.testFunction`
        let mymap = new Map([["a", "c"],["b", "d"]]);
        return mymap.get("a");
    `.expectToMatchJsResult();
});

test("map get missing", () => {
    util.testFunction`
        let mymap = new Map([["a", "c"],["b", "d"]]);
        return mymap.get("c");
    `.expectToMatchJsResult();
});

test("map has", () => {
    util.testFunction`
        let mymap = new Map([["a", "c"]]);
        return mymap.has("a");
    `.expectToMatchJsResult();
});

test("map has false", () => {
    util.testFunction`
        let mymap = new Map();
        return mymap.has("a");
    `.expectToMatchJsResult();
});

test.each([
    '[["a", null]]',
    '[["b", "c"], ["a", null]]',
    '[["a", null], ["b", "c"]]',
    '[["b", "c"], ["a", null], ["x", "y"]]',
])("map (%p) has null", entries => {
    util.testFunction`
        let mymap = new Map(${entries});
        return mymap.has("a");
    `.expectToMatchJsResult();
});

test.each([
    '[["a", undefined]]',
    '[["b", "c"], ["a", undefined]]',
    '[["a", undefined], ["b", "c"]]',
    '[["b", "c"], ["a", undefined], ["x", "y"]]',
])("map (%p) has undefined", entries => {
    util.testFunction`
        let mymap = new Map(${entries});
        return mymap.has("a");
    `.expectToMatchJsResult();
});

test("map keys", () => {
    util.testFunction`
        let mymap = new Map([[5, 2],[6, 3],[7, 4]]);
        let count = 0;
        for (const key of mymap.keys()) { count += key; }
        return count;
    `.expectToMatchJsResult();
});

test("map set", () => {
    const mapTS = 'let mymap = new Map(); mymap.set("a", 5);';
    util.testFunction(mapTS + 'return mymap.has("a");').expectToMatchJsResult();

    util.testFunction(mapTS + 'return mymap.get("a")').expectToMatchJsResult();
});

test("map values", () => {
    util.testFunction`
        let mymap = new Map([[5, 2],[6, 3],[7, 4]]);
        let count = 0;
        for (const value of mymap.values()) { count += value; }
        return count;
    `.expectToMatchJsResult();
});

test("map size", () => {
    util.testFunction("let m = new Map(); return m.size;").expectToMatchJsResult();
    util.testFunction("let m = new Map(); m.set(1,3); return m.size;").expectToMatchJsResult();
    util.testFunction("let m = new Map([[1,2],[3,4]]); return m.size;").expectToMatchJsResult();
    util.testFunction("let m = new Map([[1,2],[3,4]]); m.clear(); return m.size;").expectToMatchJsResult();
    util.testFunction("let m = new Map([[1,2],[3,4]]); m.delete(3); return m.size;").expectToMatchJsResult();
});

const iterationMethods = ["entries", "keys", "values"];
describe.each(iterationMethods)("map.%s() preserves insertion order", iterationMethod => {
    test("basic", () => {
        util.testFunction`
            const mymap = new Map();

            mymap.set("x", 1);
            mymap.set("a", 2);
            mymap.set(4, 3);
            mymap.set("b", 6);
            mymap.set(1, 4);
            mymap.set("a", 5);

            mymap.delete("b");

            return [...mymap.${iterationMethod}()];
        `.expectToMatchJsResult();
    });

    test("after removing last", () => {
        util.testFunction`
            const mymap = new Map();

            mymap.set("x", 1);
            mymap.set("a", 2);
            mymap.set(4, 3);

            mymap.delete(4);

            return [...mymap.${iterationMethod}()];
        `.expectToMatchJsResult();
    });

    test("after removing first", () => {
        util.testFunction`
            const mymap = new Map();

            mymap.set("x", 1);
            mymap.set("a", 2);
            mymap.set(4, 3);

            mymap.delete("x");

            return [...mymap.${iterationMethod}()];
        `.expectToMatchJsResult();
    });

    test("after removing all", () => {
        util.testFunction`
            const mymap = new Map();

            mymap.set("x", 1);
            mymap.set("a", 2);

            mymap.delete("a");
            mymap.delete("x");

            return [...mymap.${iterationMethod}()];
        `.expectToMatchJsResult();
    });
});

describe.each(iterationMethods)("map.%s() handles mutation", iterationMethod => {
    test("iterator persists after delete", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"]]);
            const iter = map.${iterationMethod}();
            map.delete(1);
            return iter.next().value;
        `.expectToMatchJsResult();
    });

    test("iterator with delete and add between iterations", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"]]);
            const iter = map.${iterationMethod}();
            iter.next(); // 1
            map.delete(2);
            map.set(4, "d");
            const results: IteratorResult<any>[] = [];
            let r = iter.next();
            while (!r.done) { results.push({ done: r.done, value: r.value }); r = iter.next(); }
            return results;
        `.expectToMatchJsResult();
    });

    test("iterator does not restart after exhaustion", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"]]);
            const iter = map.${iterationMethod}();
            const results: boolean[] = [];
            results.push(iter.next().done!);
            results.push(iter.next().done!);
            results.push(iter.next().done!); // should be done
            results.push(iter.next().done!); // should still be done, not restart
            return results;
        `.expectToMatchJsResult();
    });

    // Per spec a finished iterator drops its map reference, so later set() must not revive it.
    test("exhausted iterator stays done after set()", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"]]);
            const iter = map.${iterationMethod}();
            const r1 = iter.next();
            const r2 = iter.next();
            map.set(2, "b");
            const r3 = iter.next();
            return [r1, r2, r3];
        `.expectToMatchJsResult();
    });

    test("exhausted iterator of empty map stays done after set()", () => {
        util.testFunction`
            const map = new Map<number, string>();
            const iter = map.${iterationMethod}();
            const r1 = iter.next();
            map.set(1, "a");
            const r2 = iter.next();
            return [r1, r2];
        `.expectToMatchJsResult();
    });

    test("exhausted iterator stays done after compaction and set()", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"], [4, "d"]]);
            const iter = map.${iterationMethod}();
            while (!iter.next().done) {}
            map.delete(1);
            map.delete(2);
            map.delete(3); // deleted > size: triggers compaction
            map.set(5, "e");
            return iter.next();
        `.expectToMatchJsResult();
    });

    test("exhausted iterator stays done after clear() and set()", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"]]);
            const iter = map.${iterationMethod}();
            while (!iter.next().done) {}
            map.clear();
            map.set(3, "c");
            map.set(4, "d");
            return iter.next();
        `.expectToMatchJsResult();
    });

    test("for-of delete current entry continues to next", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                map.delete(key);
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current entry with only two entries", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                map.delete(key);
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete other entry during iteration", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                if (key === "a") { map.delete("b"); }
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("forEach delete current entry continues to next", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            map.forEach((_, key) => {
                visited.push(key);
                map.delete(key);
            });
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("forEach delete current and next entry", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            map.forEach((_, key) => {
                visited.push(key);
                if (key === "a") { map.delete("a"); map.delete("b"); }
            });
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("forEach delete current then re-add", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            map.forEach((_, key) => {
                visited.push(key);
                if (key === "a") { map.delete("a"); map.delete("b"); map.set("b", 9); }
            });
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current then add new entry", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                map.delete(key);
                if (key === "a") { map.set("c", 3); }
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete then re-add same key", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                if (key === "a") { map.delete("b"); map.set("b", 9); }
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current and next entry", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                if (key === "a") { map.delete("a"); map.delete("b"); }
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current and all remaining entries", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3], ["d", 4]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                if (key === "a") { map.delete("a"); map.delete("b"); map.delete("c"); }
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("for-of delete current and next then re-add next", () => {
        util.testFunction`
            const map = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
            const visited: string[] = [];
            for (const [key] of map) {
                visited.push(key);
                if (key === "a") { map.delete("a"); map.delete("b"); map.set("b", 9); }
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });
});

// Per spec clear() empties entries in place, so live iterators go on to entries added afterwards.
describe.each(iterationMethods)("map.%s() handles clear during iteration", iterationMethod => {
    test("for-of clear then add visits only new entries", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"]]);
            const visited: unknown[] = [];
            for (const item of map.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) { map.clear(); map.set(10, "x"); map.set(11, "y"); map.set(12, "z"); }
            }
            return visited;
        `.expectToMatchJsResult();
    });

    test("for-of clear then add fewer entries than already visited", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"]]);
            const visited: unknown[] = [];
            for (const item of map.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 2) { map.clear(); map.set(10, "x"); }
            }
            return visited;
        `.expectToMatchJsResult();
    });

    test("for-of clear without adding stops iteration", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"]]);
            const visited: unknown[] = [];
            for (const item of map.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) map.clear();
            }
            return { visited, size: map.size };
        `.expectToMatchJsResult();
    });

    test("unstarted iterator visits only entries added after clear()", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"]]);
            const iter = map.${iterationMethod}();
            map.clear();
            map.set(3, "c");
            return [...iter];
        `.expectToMatchJsResult();
    });

    test("two live iterators both move to entries added after clear()", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"]]);
            const iterA = map.${iterationMethod}();
            const iterB = map.${iterationMethod}();
            iterA.next();
            iterB.next();
            iterB.next();
            map.clear();
            map.set(10, "x");
            map.set(11, "y");
            return { a: [...iterA], b: [...iterB] };
        `.expectToMatchJsResult();
    });

    test("for-of clear twice then add", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"]]);
            const visited: unknown[] = [];
            for (const item of map.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) {
                    map.clear();
                    map.set(10, "x");
                    map.set(11, "y");
                    map.clear();
                    map.set(20, "z");
                }
            }
            return visited;
        `.expectToMatchJsResult();
    });

    test("iterator parked across compaction then clear()", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"], [4, "d"], [5, "e"], [6, "f"]]);
            const iter = map.${iterationMethod}();
            iter.next();
            iter.next();
            for (let i = 1; i <= 4; i++) map.delete(i); // deleted > size: triggers compaction
            map.clear();
            map.set(7, "g");
            map.set(8, "h");
            return [...iter];
        `.expectToMatchJsResult();
    });

    test("for-of clear, add, then delete-triggered compaction", () => {
        util.testFunction`
            const map = new Map<number, string>([[1, "a"], [2, "b"], [3, "c"], [4, "d"]]);
            const visited: unknown[] = [];
            for (const item of map.${iterationMethod}()) {
                visited.push(item);
                if (visited.length === 1) {
                    map.clear();
                    map.set(10, "x");
                    map.set(11, "y");
                    map.set(12, "z");
                    map.delete(10);
                    map.delete(11); // deleted > size: triggers compaction
                }
            }
            return visited;
        `.expectToMatchJsResult();
    });
});

test("map forEach clear then add visits new entries", () => {
    util.testFunction`
        const map = new Map<number, string>([[1, "a"], [2, "b"]]);
        const visited: Array<[number, string]> = [];
        map.forEach((value, key) => {
            visited.push([key, value]);
            if (key === 1) { map.clear(); map.set(10, "x"); map.set(11, "y"); map.set(12, "z"); }
        });
        return visited;
    `.expectToMatchJsResult();
});

// Adapted from V8's collection-iterator.js (TestSetIteratorMutations2/3)
// https://chromium.googlesource.com/v8/v8/+/main/test/mjsunit/es6/collection-iterator.js
describe("map iterator stress (v8-style)", () => {
    test("iterator survives mass add+delete between next() calls", () => {
        util.testFunction`
            const m = new Map<number, number>();
            m.set(1, 11);
            m.set(2, 22);
            const iter = m.entries();
            const r1 = iter.next();
            m.delete(2);
            m.delete(1);
            for (let x = 2; x < 500; ++x) m.set(x, x * 10);
            for (let x = 2; x < 500; ++x) m.delete(x);
            for (let x = 2; x < 1000; ++x) m.set(x, x * 10);
            const r2 = iter.next();
            for (let x = 1001; x < 2000; ++x) m.set(x, x * 10);
            m.delete(3);
            for (let x = 6; x < 2000; ++x) m.delete(x);
            const r3 = iter.next();
            m.delete(5);
            const r4 = iter.next();
            return [r1.value, r2.value, r3.value, r4.done];
        `.expectToMatchJsResult();
    });

    test("delete all then re-add, iterator finds re-added", () => {
        util.testFunction`
            const m = new Map<number, number>();
            m.set(1, 11);
            m.set(2, 22);
            const iter = m.entries();
            const r1 = iter.next();
            m.delete(2);
            m.delete(1);
            m.set(2, 99);
            const r2 = iter.next();
            const r3 = iter.next();
            return [r1.value, r2.value, r3.done];
        `.expectToMatchJsResult();
    });

    test("mass delete during for-of", () => {
        util.testFunction`
            const m = new Map<number, number>();
            for (let i = 0; i < 100; i++) m.set(i, i);
            const visited: number[] = [];
            for (const [k] of m) {
                visited.push(k);
                m.delete(k);
            }
            return { count: visited.length, size: m.size, first: visited[0], last: visited[visited.length - 1] };
        `.expectToMatchJsResult();
    });

    test("mass delete every other during for-of", () => {
        util.testFunction`
            const m = new Map<number, number>();
            for (let i = 0; i < 100; i++) m.set(i, i);
            const visited: number[] = [];
            for (const [k] of m) {
                visited.push(k);
                m.delete(k);
                m.delete(k + 1);
            }
            return { count: visited.length, size: m.size };
        `.expectToMatchJsResult();
    });
});

// Lua tables don't shrink when entries are set to nil, and whether a later
// rehash shrinks them depends on the Lua version (5.5 keeps the array part
// unless a new array index is inserted). Compaction during deletion replaces
// keyIndex/orderedKeys/orderedValues with fresh tables instead, so nothing
// relies on Lua shrinking a table in place.
describe("map memory", () => {
    util.testEachVersion(
        "deleting keys should not leak memory",
        () =>
            util.testFunction`
            collectgarbage("collect");
            const baseline = collectgarbage("count");

            const map = new Map<number, number>();
            for (let i = 1; i <= 10000; i++) map.set(i, i);
            for (let i = 1; i <= 10000; i++) map.delete(i);

            collectgarbage("collect");
            const after = collectgarbage("count");

            return {
                size: map.size,
                retained: Math.floor(after - baseline),
            };
        `.setTsHeader("/** @noSelf */ declare function collectgarbage(opt?: string): number;"),
        {
            ...util.expectEachVersionExceptJit(builder => builder.expectToEqual({ size: 0, retained: 0 })),
            [tstl.LuaTarget.Lua50]: false, // no collectgarbage("count")
        }
    );
});

describe("Map.groupBy", () => {
    test("empty", () => {
        util.testFunction`
            const array: number[] = [];

            const map = Map.groupBy(array, (num, index) => {
                return num % 2 === 0 ? "even": "odd";
            });

            return Object.fromEntries(map.entries());
        `.expectToEqual([]);
    });

    test("groupBy", () => {
        util.testFunction`
            const array = [0, 1, 2, 3, 4, 5];

            const map = Map.groupBy(array, (num, index) => {
                return num % 2 === 0 ? "even": "odd";
            });

            return Object.fromEntries(map.entries());
        `.expectToEqual({
            even: [0, 2, 4],
            odd: [1, 3, 5],
        });
    });

    test("groupBy index", () => {
        util.testFunction`
            const array = [0, 1, 2, 3, 4, 5];

            const map = Map.groupBy(array, (num, index) => {
                return index < 3 ? "low": "high";
            });

            return Object.fromEntries(map.entries());
        `.expectToEqual({
            low: [0, 1, 2],
            high: [3, 4, 5],
        });
    });
});

// Keys that collide with internals: -1 marks an old array as cleared, 1 is the smallest new index stored in it,
// index 0 links it to its replacement, Infinity marks a finished iterator, and NaN cannot index a Lua table.
// false and "" are falsy but must not be taken for an empty slot. JS stores -0 as +0; the literal -0 is
// an integer zero in Lua 5.3+, so -(0 / 1) covers a float -0 there.
for (const first of ["-1", "0", "1", "Infinity", "-Infinity", "NaN", "false", '""', "-0", "-(0 / 1)"]) {
    util.testEachVersion(
        `for-of keeps iterating after delete-triggered compaction when the first key is ${first}`,
        () => util.testFunction`
            const first: number | boolean | string = ${first};
            const same = (a: unknown, b: unknown) => a === b || (Number.isNaN(a) && Number.isNaN(b));
            const map = new Map<number | boolean | string, string>([[first, "a"], [10, "b"], [20, "c"], [30, "d"], [40, "e"]]);
            const seen: Array<number | boolean | string> = [];
            for (const [key] of map) {
                seen.push(key);
                if (same(key, first)) {
                    map.delete(10);
                    map.delete(20);
                    map.delete(30);
                    map.set(50, "f");
                }
            }
            map.set(first, "g");
            const firstSeen = seen[0];
            return {
                firstSeen: same(firstSeen, first),
                firstSeenPositive: typeof firstSeen === "number" && 1 / firstSeen > 0,
                firstSeenText: firstSeen === 0 ? String(firstSeen) : undefined,
                restSeen: seen.slice(1),
                size: map.size,
                value: map.get(first),
                deleted: map.delete(first),
                has: map.has(first),
            };
        `,
        util.expectEachVersionExceptJit(builder => builder.expectToMatchJsResult())
    );
}

test("NaN works as a key", () => {
    util.testFunction`
        const map = new Map<number, string>([[1, "a"], [NaN, "b"], [2, "c"]]);
        map.set(NaN, "d");
        const keys = [...map.keys()].map(key => (Number.isNaN(key) ? "NaN" : key));
        const forEachSeen: string[] = [];
        map.forEach((value, key) => forEachSeen.push(value + (Number.isNaN(key) ? "NaN" : key)));
        const before = { size: map.size, value: map.get(NaN), has: map.has(NaN), keys, forEachSeen };
        const deleted = map.delete(NaN);
        return { before, deleted, has: map.has(NaN), size: map.size, deletedAgain: map.delete(NaN) };
    `.expectToMatchJsResult();
});

// The literal -0 is an integer zero in Lua 5.3+, so build a float -0 at runtime.
test("-0 and 0 are the same key", () => {
    util.testFunction`
        const negativeZero = -(0 / 1);
        const map = new Map<number, string>([[negativeZero, "a"]]);
        map.set(0, "b");
        return { size: map.size, value: map.get(negativeZero), zeroValue: map.get(0) };
    `.expectToMatchJsResult();
});
