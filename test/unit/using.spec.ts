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
