import { LuaLibImportKind } from "../../src";
import * as util from "../util";

const usingTestLib = `
    export const logs: string[] = [];

    function loggedDisposable(id: string): Disposable {
        logs.push(\`Creating \${id}\`);

        return {
            [Symbol.dispose]() {
                logs.push(\`Disposing \${id}\`);
            }
        }
    }`;

test("using disposes object at end of function", () => {
    util.testModule`        
        function func() {
            using a = loggedDisposable("a");
            using b = loggedDisposable("b");

            logs.push("function content");
        }
        
        func();
    `
        .setTsHeader(usingTestLib)
        .expectToEqual({ logs: ["Creating a", "Creating b", "function content", "Disposing b", "Disposing a"] });
});

test("handles multi-variable declarations", () => {
    util.testModule`        
        function func() {
            using a = loggedDisposable("a"), b = loggedDisposable("b");

            logs.push("function content");
        }
        
        func();
    `
        .setTsHeader(usingTestLib)
        .expectToEqual({ logs: ["Creating a", "Creating b", "function content", "Disposing b", "Disposing a"] });
});

test("using disposes object at end of nested block", () => {
    util.testModule`        
        function func() {
            using a = loggedDisposable("a");

            {
                using b = loggedDisposable("b");
                logs.push("nested block");
            }

            logs.push("function content");
        }
        
        func();
    `
        .setTsHeader(usingTestLib)
        .expectToEqual({
            logs: ["Creating a", "Creating b", "nested block", "Disposing b", "function content", "Disposing a"],
        });
});

describe("using in nested blocks", () => {
    const testUsing = (code: string) => util.testFunction`
        const log: any[] = [];
        function disposable(id: any): Disposable {
            return { [Symbol.dispose]() { log.push("-" + id); } };
        }
        ${code}
    `;

    test.each([
        ["if", "if (log.length === 0) { using a = disposable('a'); log.push('body'); }", ["body", "-a"]],
        ["else", "if (log.length > 0) {} else { using a = disposable('a'); log.push('body'); }", ["body", "-a"]],
        ["for", "for (let i = 0; i < 2; i++) { using a = disposable(i); log.push(i); }", [0, "-0", 1, "-1"]],
        ["for of", "for (const i of [1, 2]) { using a = disposable(i); log.push(i); }", [1, "-1", 2, "-2"]],
        ["while", "let i = 0; while (i < 2) { using a = disposable(i); i++; }", ["-0", "-1"]],
        ["try", "try { using a = disposable('a'); log.push('body'); } catch {}", ["body", "-a"]],
        [
            "finally",
            "try { log.push('try'); } finally { using a = disposable('a'); log.push('body'); }",
            ["try", "body", "-a"],
        ],
    ])("continues after the block (%s)", (_, block, log) => {
        testUsing(`
            function f() {
                ${block}
                log.push("after");
                return "end";
            }
            return { result: f(), log };
        `).expectToEqual({ result: "end", log: [...log, "after"] });
    });

    test.each(["if (true)", ""])("return only leaves the function when it is reached (%s { })", prefix => {
        testUsing(`
            function f(x: number): any {
                ${prefix} {
                    using a = disposable("a"), b = disposable("b");
                    if (x === 1) return "one";
                    if (x === 2) return false;
                    if (x === 3) return;
                    using c = disposable("c");
                    if (x === 4) return "four";
                    [5].forEach(y => { return y; });
                }
                return "end";
            }
            return { one: f(1), two: f(2), three: f(3) === undefined, four: f(4), end: f(5), log };
        `).expectToEqual({
            one: "one",
            two: false,
            three: true,
            four: "four",
            end: "end",
            log: ["-b", "-a", "-b", "-a", "-b", "-a", "-c", "-b", "-a", "-c", "-b", "-a"],
        });
    });

    test("break and continue", () => {
        testUsing(`
            for (const i of [1, 2, 3, 4, 5]) {
                using a = disposable(i);
                if (i === 2) continue;
                if (i === 4) break;
                for (const j of [1, 2]) {
                    if (j === 1) continue;
                    break;
                }
                switch (i) {
                    case 3:
                        log.push("three");
                        break;
                }
                log.push(i);
            }
            log.push("after");
            return log;
        `).expectToEqual([1, "-1", "-2", "three", 3, "-3", "-4", "after"]);
    });

    test("break in a switch and continue in its loop", () => {
        testUsing(`
            for (const i of [1, 2, 3]) {
                switch (i) {
                    case 1: {
                        using a = disposable(i);
                        break;
                    }
                    case 2: {
                        using a = disposable(i);
                        continue;
                    }
                    default:
                        log.push("default");
                }
                log.push(i);
            }
            return log;
        `).expectToEqual(["-1", 1, "-2", "default", 3]);
    });

    test("nested using blocks", () => {
        testUsing(`
            function f(x: number) {
                for (const i of [1, 2, 3]) {
                    using a = disposable("a" + i);
                    if (i > 0) {
                        using b = disposable("b" + i);
                        if (i === 1) continue;
                        if (x === i) return "returned " + i;
                        if (i === 2) break;
                    }
                }
                return "end";
            }
            return { two: f(2), end: f(3), log };
        `).expectToEqual({
            two: "returned 2",
            end: "end",
            log: ["-b1", "-a1", "-b2", "-a2", "-b1", "-a1", "-b2", "-a2"],
        });
    });

    test("await using", () => {
        util.testFunction`
            const log: any[] = [];
            const disposable = (id: any): AsyncDisposable => ({
                [Symbol.asyncDispose]: async () => { log.push("-" + id); },
            });
            async function f() {
                for (const i of [1, 2, 3, 4]) {
                    await using a = disposable(i);
                    if (i === 1) continue;
                    if (i === 3) return "returned";
                    log.push(i);
                }
                return "end";
            }
            f().then(result => log.push(result));
            return log;
        `.expectToEqual(["-1", 2, "-2", "-3", "returned"]);
    });
});

test("using does not affect function return value", () => {
    util.testModule`        
        function func() {
            using a = loggedDisposable("a");
            using b = loggedDisposable("b");

            logs.push("function content");

            return "success";
        }
        
        export const result = func();
    `
        .setTsHeader(usingTestLib)
        .expectToEqual({
            result: "success",
            logs: ["Creating a", "Creating b", "function content", "Disposing b", "Disposing a"],
        });
});

test("using disposes even when error happens", () => {
    util.testModule` 
        function func() {
            using a = loggedDisposable("a");
            using b = loggedDisposable("b");

            throw "test-induced exception";
        }

        try 
        {
            func();
        }
        catch (e)
        {
            logs.push(\`caught exception: \${e}\`);
        }
    `
        .setTsHeader(usingTestLib)
        .expectToEqual({
            logs: [
                "Creating a",
                "Creating b",
                "Disposing b",
                "Disposing a",
                "caught exception: test-induced exception",
            ],
        });
});

test("await using disposes object with await at end of function", () => {
    util.testModule`
        let disposeAsync: (() => void) | undefined;

        function loggedAsyncDisposable(id: string): AsyncDisposable {
            logs.push(\`Creating \${id}\`);

            return {
                [Symbol.asyncDispose]() {
                    logs.push(\`Disposing async \${id}\`);
                    return new Promise(resolve => {
                        disposeAsync = () => {
                            logs.push(\`Disposed \${id}\`);
                            resolve();
                        };
                    });
                }
            }
        }

        async function func() {
            await using a = loggedAsyncDisposable("a");

            logs.push("function content");
            return "function result";
        }
        
        const p = func().then(r => logs.push("promise resolved", r));

        logs.push("function returned");

        disposeAsync!();
    `
        .setTsHeader(usingTestLib)
        .setOptions({ luaLibImport: LuaLibImportKind.Inline })
        .expectToEqual({
            logs: [
                "Creating a",
                "function content",
                "Disposing async a",
                "function returned",
                "Disposed a",
                "promise resolved",
                "function result",
            ],
        });
});

test("await using can handle non-async disposables", () => {
    util.testModule`        
        async function func() {
            await using a = loggedDisposable("a");

            logs.push("function content");
        }
        
        func();
    `
        .setTsHeader(usingTestLib)
        .expectToEqual({ logs: ["Creating a", "function content", "Disposing a"] });
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1571
test("await using no extra diagnostics (#1571)", () => {
    util.testModule`
        async function getResource(): Promise<AsyncDisposable> {
            return {
                [Symbol.asyncDispose]: async () => {}
            };
        }

        async function someOtherAsync() {}

        async function main() {
            await using resource = await getResource();
            await someOtherAsync();
        }
    `.expectToHaveNoDiagnostics();
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1622
test("await-using with nested async arrow that also has await-using (runtime divergence)", () => {
    util.testFunction`
        const logs: any[] = [];
        async function getA(): Promise<AsyncDisposable> {
            return { [Symbol.asyncDispose]: async () => {} };
        }
        async function outer(): Promise<number> {
            await using a = await getA();
            const inner = async (): Promise<number> => {
                await using b = await getA();
                return 42;
            };
            return inner();
        }
        outer().then(v => logs.push(v));
        return logs;
    `.expectToEqual([42]);
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1584
test("works with disposable classes (#1584)", () => {
    util.testFunction`
        const log: string[] = [];
        
        class Scoped {
            action(): void {
                log.push("action")
            }
            [Symbol.dispose]() {
                log.push("cleanup")
            }
        }

        function TestScoped(): void {
            using s = new Scoped();
            s.action();
        }

        TestScoped();
        return log;
    `.expectToEqual(["action", "cleanup"]);
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1632
test("works on root level (#1632)", () => {
    util.testModule`
        export let disposed = false;

        class A {
            [Symbol.dispose] = function (this: A) {
                disposed = true;
            }
        }
        using a = new A();        
    `.expectToEqual({
        disposed: true,
    });
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1730
test("using inside async scope works (#1730)", () => {
    util.testModule`
        export let result: Thing | undefined;

        class Thing implements Disposable {
            x: number = 5;
            constructor() {}
            [Symbol.dispose]() {
                ///disposed = true;
            }
        }

        (async () => {
            using thing = new Thing();
            thing.x = 10;
            result = thing;
        })();
    `.expectToEqual({
        result: { x: 10 },
    });
});

test("using with an object literal", () => {
    util.testFunction`
        const log: string[] = [];
        {
            using a = { name: "a", greet() { return "hi " + this.name; }, [Symbol.dispose]() { log.push("cleanup"); } };
            log.push(a.greet());
        }
        return log;
    `.expectToEqual(["hi a", "cleanup"]);
});

test("using with this in the following statements", () => {
    util.testFunction`
        class Counter {
            count = 1;
            next() {
                using a = { [Symbol.dispose]: () => { this.count++; } };
                return this.count;
            }
        }
        const counter = new Counter();
        return [counter.next(), counter.next()];
    `.expectToEqual([1, 2]);
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1712
test.each(["return await", "return"])(
    "await using in an async arrow called from an await using scope (%s)",
    keyword => {
        util.testFunction`
        const logs: any[] = [];
        async function getA(): Promise<AsyncDisposable> {
            return { [Symbol.asyncDispose]: async () => {} };
        }
        async function outer() {
            await using a = await getA();
            ${keyword} (async () => {
                await using b = await getA();
                return 11;
            })();
        }
        outer().then(v => logs.push(v));
        return logs;
    `.expectToEqual([11]);
    }
);
