import { ModuleKind, ScriptTarget } from "typescript";
import { LuaTarget } from "../../../src";
import {
    awaitMustBeInAsyncFunction,
    unsupportedAsyncGenerator,
    unsupportedForAwaitOf,
    unsupportedForTargetButOverrideAvailable,
} from "../../../src/transformation/utils/diagnostics";
import * as util from "../../util";

const promiseTestLib = `
// Some logging utility, useful for asserting orders of operations

const allLogs: any[] = [];
function log(...values: any[]) {
    allLogs.push(...values);
}

// Create a promise and store its resolve and reject functions, useful for creating pending promises

function defer<T>() {
    let resolve: (data: any) => void = () => {};
    let reject: (reason: string) => void = () => {};
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}`;

test("high amount of chained awaits doesn't cause stack overflow", () => {
    util.testFunction`
        let result = "not executed";

        async function delay() {
            return;
        }

        async function loop() {
            try {
                for (let i = 0; i < 500000; ++i) {
                    await delay();
                }
                result = "success";
            } catch (e: any) {
                result = e;
            }
        }

        loop();

        return result;
    `.expectToEqual("success");
});

test("can await already resolved promise", () => {
    util.testFunction`
        const result: unknown[] = [];
        async function abc() {
            return await Promise.resolve(30);
        }
        abc().then(value => result.push(value));

        return result;
    `.expectToEqual([30]);
});

test("can await already rejected promise", () => {
    util.testFunction`
        const result: unknown[] = [];
        async function abc() {
            return await Promise.reject("test rejection");
        }
        abc().catch(reason => result.push(reason));

        return result;
    `.expectToEqual(["test rejection"]);
});

test("can await pending promise", () => {
    util.testFunction`
        const { promise, resolve } = defer<string>();
        promise.then(data => log("resolving original promise", data));

        async function abc() {
            return await promise;
        }

        const awaitingPromise = abc();
        awaitingPromise.then(data => log("resolving awaiting promise", data));

        resolve("resolved data");

        return allLogs;

    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["resolving original promise", "resolved data", "resolving awaiting promise", "resolved data"]);
});

test("can await non-promise values", () => {
    util.testFunction`
        async function foo() {
            return await "foo";
        }

        async function bar() {
            return await { foo: await foo(), bar: "bar" };
        }

        async function baz() {
            return (await bar()).foo + (await bar()).bar;
        }

        const { state, value } = baz() as any;
        return { state, value };
    `.expectToEqual({
        state: 1, // __TS__PromiseState.Fulfilled
        value: "foobar",
    });
});

test.each(["async function abc() {", "const abc = async () => {"])(
    "can return non-promise from async function (%p)",
    functionHeader => {
        util.testFunction`
        const { promise, resolve } = defer<string>();
        promise.then(data => log("resolving original promise", data));

        ${functionHeader}
            await promise;
            return "abc return data"
        }

        const awaitingPromise = abc();
        awaitingPromise.then(data => log("resolving awaiting promise", data));

        resolve("resolved data");

        return allLogs;

    `
            .setTsHeader(promiseTestLib)
            .expectToEqual([
                "resolving original promise",
                "resolved data",
                "resolving awaiting promise",
                "abc return data",
            ]);
    }
);

test.each(["async function abc() {", "const abc = async () => {"])(
    "can have multiple awaits in async function (%p)",
    functionHeader => {
        util.testFunction`
        const { promise: promise1, resolve: resolve1 } = defer<string>();
        const { promise: promise2, resolve: resolve2 } = defer<string>();
        const { promise: promise3, resolve: resolve3 } = defer<string>();
        promise1.then(data => log("resolving promise1", data));
        promise2.then(data => log("resolving promise2", data));
        promise3.then(data => log("resolving promise3", data));

        ${functionHeader}
            const result1 = await promise1;
            const result2 = await promise2;
            const result3 = await promise3;
            return [result1, result2, result3];
        }

        const awaitingPromise = abc();
        awaitingPromise.then(data => log("resolving awaiting promise", data));

        resolve1("data1");
        resolve2("data2");
        resolve3("data3");

        return allLogs;

    `
            .setTsHeader(promiseTestLib)
            .expectToEqual([
                "resolving promise1",
                "data1",
                "resolving promise2",
                "data2",
                "resolving promise3",
                "data3",
                "resolving awaiting promise",
                ["data1", "data2", "data3"],
            ]);
    }
);

test("can make inline async functions", () => {
    util.testFunction`
        const foo = async function() { return "foo"; };
        const bar = async function() { return await foo(); };

        const { state, value } = bar() as any;
        return { state, value };
    `.expectToEqual({
        state: 1, // __TS__PromiseState.Fulfilled
        value: "foo",
    });
});

test("can make async lambdas with expression body", () => {
    util.testFunction`
        const foo = async () => "foo";
        const bar = async () => await foo();

        const { state, value } = bar() as any;
        return { state, value };
    `.expectToEqual({
        state: 1, // __TS__PromiseState.Fulfilled
        value: "foo",
    });
});

test("can await async function from async function", () => {
    util.testFunction`
        const { promise, resolve } = defer<string>();
        promise.then(data => log("resolving original promise", data));

        async function abc() {
            return await promise;
        }

        async function def() {
            return await abc();
        }

        const awaitingPromise = def();
        awaitingPromise.then(data => log("resolving awaiting promise", data));

        resolve("resolved data");

        return allLogs;

    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["resolving original promise", "resolved data", "resolving awaiting promise", "resolved data"]);
});

test("async function returning value is same as non-async function returning promise", () => {
    util.testFunction`
        function f(): Promise<number> {
            return Promise.resolve(42);
        }

        async function fAsync(): Promise<number> {
            return 42;
        }

        const { state: state1, value: value1 } = f() as any;
        const { state: state2, value: value2 } = fAsync() as any;

        return {
            state1, value1,
            state2, value2
        };
    `.expectToEqual({
        state1: 1, // __TS__PromiseState.Fulfilled
        value1: 42,
        state2: 1, // __TS__PromiseState.Fulfilled
        value2: 42,
    });
});

test("correctly handles awaited functions rejecting", () => {
    util.testFunction`
        const { promise: promise1, reject } = defer<string>();
        const { promise: promise2 } = defer<string>();

        promise1.then(data => log("resolving promise1", data), reason => log("rejecting promise1", reason));
        promise2.then(data => log("resolving promise2", data));

        async function abc() {
            const result1 = await promise1;
            const result2 = await promise2;
            return [result1, result2];
        }

        const awaitingPromise = abc();
        awaitingPromise.catch(reason => log("awaiting promise was rejected because:", reason));

        reject("test reject");

        return allLogs;

    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["rejecting promise1", "test reject", "awaiting promise was rejected because:", "test reject"]);
});

test("can call async function at top-level", () => {
    util.testModule`
        export let aStarted = false;
        async function a() {
            aStarted = true;
            return 42;
        }

        a(); // Call async function (but cannot await)
    `
        .setOptions({ module: ModuleKind.ESNext, target: ScriptTarget.ES2017 })
        .expectToEqual({
            aStarted: true,
        });
});

test("async function throws error", () => {
    util.testFunction`
        async function a() {
            throw "test throw";
        }

        const { state, rejectionReason } = a() as any;
        return { state, rejectionReason };
    `.expectToEqual({
        state: 2, // __TS__PromiseState.Rejected
        rejectionReason: "test throw",
    });
});

test("async lambda throws error", () => {
    util.testFunction`
        const a = async () => {
            throw "test throw";
        }

        const { state, rejectionReason } = a() as any;
        return { state, rejectionReason };
    `.expectToEqual({
        state: 2, // __TS__PromiseState.Rejected
        rejectionReason: "test throw",
    });
});

test("async function throws object", () => {
    util.testFunction`
        async function a() {
            throw new Error("test throw");
        }

        const { state, rejectionReason } = a() as any;
        return { state, rejectionReason };
    `.expectToEqual({
        state: 2, // __TS__PromiseState.Rejected
        rejectionReason: {
            message: "test throw",
            name: "Error",
            stack: expect.stringContaining("stack traceback"),
        },
    });
});

test.each([
    "await a();",
    "const b = await a();",
    "export const b = await a();",
    "declare function foo(n: number): number; foo(await a());",
    "declare function foo(n: number): number; const b = foo(await a());",
    "const b = [await a()];",
    "const b = [4, await a()];",
    "const b = true ? 4 : await a();",
])("cannot await at top-level (%p)", awaitUsage => {
    util.testModule`
        async function a() {
            return 42;
        }

        ${awaitUsage}
        export {} // Required to make TS happy, cannot await without import/exports
    `
        .setOptions({ module: ModuleKind.ESNext, target: ScriptTarget.ES2017 })
        .expectToHaveDiagnostics([awaitMustBeInAsyncFunction.code]);
});

test("async function can access varargs", () => {
    util.testFunction`
        const { promise, resolve } = defer<string>();

        async function a(...args: string[]) {
            log(await promise);
            log(args[1]);
        }

        const awaitingPromise = a("A", "B", "C");
        resolve("resolved");

        return allLogs;
    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["resolved", "B"]);
});

test("async function can forward varargs", () => {
    util.testFunction`
        const { promise, resolve } = defer<string>();

        async function a(...args: string[]) {
            log(await promise);
            log(...args);
        }

        const awaitingPromise = a("A", "B", "C");
        resolve("resolved");

        return allLogs;
    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["resolved", "A", "B", "C"]);
});

test("async function adopts pending promise", () => {
    util.testFunction`
        let resolve: (v: string) => void = () => {};
        async function receive(): Promise<string> {
            return new Promise(res => {
                resolve = res;
            });
        }

        receive().then(v => {
            log(v);
        });

        resolve("delayed resolve");

        return allLogs;
    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["delayed resolve"]);
});

test("async function adopts resolved promise", () => {
    util.testFunction`
        async function receive(): Promise<string> {
            return new Promise(resolve => {
                resolve("resolved!");
            });
        }

        receive().then(v => {
            log(v);
        });

        return allLogs;
    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["resolved!"]);
});

test("async function adopts rejected promise", () => {
    util.testFunction`
        async function receive(): Promise<string> {
            return new Promise((_, reject) => {
                reject("rejected");
            });
        }

        receive().catch(err => {
            log(err);
        });

        return allLogs;
    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["rejected"]);
});

test("return in catch aborts async method", () => {
    util.testFunction`
        async function asyncFunc() {
            try {
                await Promise.reject("rejection");
                log("Should not be seen");
            } catch {
                log("C");
                return "result";
            }
            log("Should also not be seen");
        }

        asyncFunc().then(v => log("resolved", v));

        return allLogs;
    `
        .setTsHeader(promiseTestLib)
        .expectToEqual(["C", "resolved", "result"]);
});

test.each(["async function abc() {", "const abc = async () => {"])(
    "can throw error after await in async function (%p)",
    functionHeader => {
        util.testFunction`
        const { promise, resolve } = defer<string>();
        promise.then(data => log("resolving first promise", data));

        ${functionHeader}
            await promise;
            log("run abc");
            throw "test throw";
        }

        const awaitingPromise = abc();
        awaitingPromise.catch(error => log("caught error", error));

        resolve("resolved data");
        return allLogs;
    `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["resolving first promise", "resolved data", "run abc", "caught error", "test throw"]);
    }
);

test.each(["async function abc() {", "const abc = async () => {"])(
    "can throw object after await in async function (%p)",
    functionHeader => {
        util.testFunction`
        const { promise, resolve } = defer<string>();
        promise.then(data => log("resolving first promise", data));

        ${functionHeader}
            await promise;
            log("run abc");
            throw new Error("test throw");
        }

        const awaitingPromise = abc();
        awaitingPromise.catch(error => log("caught error", error));

        resolve("resolved data");
        return allLogs;
    `
            .setTsHeader(promiseTestLib)
            .expectToEqual([
                "resolving first promise",
                "resolved data",
                "run abc",
                "caught error",
                {
                    message: "test throw",
                    name: "Error",
                    stack: expect.stringContaining("stack traceback"),
                },
            ]);
    }
);

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1105
describe("try/catch in async function", () => {
    util.testEachVersion(
        "await inside try/catch returns inside async function",
        () => util.testModule`
            export let result = 0;
            async function foo(): Promise<number> {
                try {
                    return await new Promise(resolve => resolve(4));
                } catch {
                    throw "an error occurred in the async function"
                }
            }
            foo().then(value => {
                result = value;
            });
        `,
        // Cannot execute LuaJIT with test runner
        {
            ...util.expectEachVersionExceptJit(builder => builder.expectToEqual({ result: 4 })),
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
        }
    );

    util.testEachVersion(
        "await inside try/catch throws inside async function",
        () => util.testModule`
            export let reason = "";
            async function foo(): Promise<number> {
                try {
                    return await new Promise((resolve, reject) => reject("test error"));
                } catch (e) {
                    throw "an error occurred in the async function: " + e;
                }
            }
            foo().catch(e => {
                reason = e;
            });
        `,
        {
            ...util.expectEachVersionExceptJit(builder =>
                builder.expectToEqual({ reason: "an error occurred in the async function: test error" })
            ),
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
        }
    );

    util.testEachVersion(
        "await inside try/catch deferred rejection uses catch clause",
        () =>
            util.testModule`
            export let reason = "";
            let reject: (reason: string) => void = () => { throw "should be overridden!"; }

            async function foo(): Promise<number> {
                try {
                    return await new Promise((res, rej) => { reject = rej; });
                } catch (e) {
                    throw "an error occurred in the async function: " + e;
                }
            }
            foo().catch(e => {
                reason = e;
            });
            reject("test error");
        `,
        {
            ...util.expectEachVersionExceptJit(builder =>
                builder.expectToEqual({ reason: "an error occurred in the async function: test error" })
            ),
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
        }
    );

    test("try/finally in async function", () => {
        util.testModule`
            const foo = async () => {
                throw "foo error";
            };

            let finallyCalled = false;

            const run = async () => {
                try {
                    await foo();
                } finally {
                    finallyCalled = true;
                }
                return 10;
            };

            let succeeded: any = false;
            let rejected: any = false;

            run()
                .then(_ => { succeeded = true })
                .catch(e => { rejected = e });

            export const result = { finallyCalled, succeeded, rejected };
        `.expectToEqual({
            result: {
                finallyCalled: true,
                succeeded: false,
                rejected: "foo error",
            },
        });
    });

    test("async function adopts pending promise in try", () => {
        util.testFunction`
            let resolve: (v: string) => void = () => {};
            async function receive(): Promise<string> {
                try
                {
                    return new Promise(res => {
                        resolve = res;
                    });
                }
                catch
                {
                    return "catch";
                }
            }

            receive().then(v => {
                log(v);
            });

            resolve("delayed resolve");

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["delayed resolve"]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1272
    test("Awaiting a rejected promise should halt function execution (#1272)", () => {
        util.testModule`
            const foo = async () => {
                throw new Error('foo error');
            };

            let halted = true;
            let caught = "";

            const run = async () => {
                try {
                    await foo();
                    halted = false;
                } catch (err) {
                    caught = 'catch err: ' + err;
                }
            };

            let succeeded: any = false;
            let rejected: any = false;

            run()
                .then(_ => { succeeded = true },
                      e => { rejected = e });

            export const result = { halted, caught, succeeded, rejected };
        `.expectToEqual({
            result: {
                halted: true,
                caught: "catch err: Error: foo error",
                succeeded: true,
                rejected: false,
            },
        });
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1272
    test("Awaiting a rejecting promise should halt function execution (#1272)", () => {
        util.testModule`
            let rej: (error: any) => void = () => {};
            const foo = () => new Promise((_, reject) => {
                rej = reject;
            });

            let halted = true;
            let caught = "";

            const run = async () => {
                try {
                    await foo();
                    halted = false;
                } catch (err) {
                    caught = 'catch err: ' + err;
                }
            };

            let succeeded: any = false;
            let rejected: any = false;

            run()
                .then(_ => { succeeded = true },
                      e => { rejected = e });

            rej("rejection message");

            export const result = { halted, caught, succeeded, rejected };
        `.expectToEqual({
            result: {
                halted: true,
                caught: "catch err: rejection message",
                succeeded: true,
                rejected: false,
            },
        });
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1272
    test("Async try/catch complicated case (#1272)", () => {
        util.testModule`
            const foo = async () => {
                throw new Error('foo error');
            };

            let halted = true;
            let caught = "";

            const run = async () => {
                try {
                    await foo(); // This throws
                } catch (err) {
                    caught = 'catch err: ' + err; // This catches the async thrown error, function continues
                }
                try {
                    throw "throw 2"; // Another throw
                } catch (err) {
                    try {
                        await foo();
                    } catch (err2) {
                        return \`caught: \${err}, then: \${err2}\`; // Async function should exit here
                    }
                }
                halted = false; // This code should not be called
                return 10;
            };

            let succeeded: any = false;
            let rejected: any = false;
            let value: any = undefined;

            run()
                .then(v => { succeeded = true; value = v },
                      e => { rejected = e });

            export const result = { halted, caught, succeeded, rejected, value };
        `.expectToEqual({
            result: {
                halted: true,
                caught: "catch err: Error: foo error",
                succeeded: true,
                rejected: false,
                value: "caught: throw 2, then: Error: foo error",
            },
        });
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1659
    test("await inside catch handler resolves correctly (#1659)", () => {
        util.testFunction`
            let reject: (reason: string) => void = () => {};

            async function failing() {
                return new Promise((_, rej) => { reject = rej; });
            }

            async function run() {
                try {
                    await failing();
                } catch (e) {
                    log("catch");
                    const a = await Promise.resolve(true);
                    log("a", a);
                }
            }

            run();
            reject("error");

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["catch", "a", true]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1659
    test("await inside finally handler resolves correctly (#1659)", () => {
        util.testFunction`
            let reject: (reason: string) => void = () => {};

            async function failing() {
                return new Promise((_, rej) => { reject = rej; });
            }

            async function run() {
                try {
                    await failing();
                } finally {
                    log("finally");
                    const a = await Promise.resolve(true);
                    log("a", a);
                }
            }

            run().catch(() => {});
            reject("error");

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["finally", "a", true]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1659
    test("await inside both catch and finally handlers (#1659)", () => {
        util.testFunction`
            let reject: (reason: string) => void = () => {};

            async function failing() {
                return new Promise((_, rej) => { reject = rej; });
            }

            async function run() {
                try {
                    await failing();
                } catch (e) {
                    log("catch");
                    const a = await Promise.resolve("caught");
                    log("a", a);
                } finally {
                    log("finally");
                    const b = await Promise.resolve("done");
                    log("b", b);
                }
            }

            run();
            reject("error");

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["catch", "a", "caught", "finally", "b", "done"]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1659
    test("awaited value in catch is returned from async function (#1659)", () => {
        util.testFunction`
            const failing = defer<string>();
            const recovery = defer<string>();

            async function run() {
                try {
                    await failing.promise;
                    return "succeeded";
                } catch (e) {
                    return await recovery.promise;
                }
            }

            run().then(value => log("result", value));

            failing.reject("error");
            recovery.resolve("recovered");

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["result", "recovered"]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    test("return inside try with deferred promise (#1706)", () => {
        util.testFunction`
            let resolveLater!: (value: string) => void;

            function deferredPromise(): Promise<string> {
                return new Promise(resolve => {
                    resolveLater = (v) => resolve(v);
                });
            }

            async function fn(): Promise<string> {
                try {
                    return await deferredPromise();
                } catch {
                    return 'caught';
                }
                log('unreachable!');
            }

            const promise = fn();
            resolveLater('ok');
            promise.then(v => log(v));

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["ok"]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    test("return inside try in loop with deferred promise (#1706)", () => {
        util.testFunction`
            let resolveLater!: (value: string) => void;

            function deferredPromise(): Promise<string> {
                return new Promise(resolve => {
                    resolveLater = (v) => resolve(v);
                });
            }

            async function fn(): Promise<string> {
                while (true) {
                    try {
                        return await deferredPromise();
                    } catch {
                        return 'caught';
                    }
                    log('unreachable!');
                }
            }

            const promise = fn();
            resolveLater('ok');
            promise.then(v => log(v));

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["ok"]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    test("return from catch with deferred promise (#1706)", () => {
        util.testFunction`
            let rejectLater!: (reason: string) => void;

            function deferredPromise(): Promise<string> {
                return new Promise((_, reject) => {
                    rejectLater = (r) => reject(r);
                });
            }

            async function fn(): Promise<string> {
                try {
                    return await deferredPromise();
                } catch (e) {
                    return 'caught: ' + e;
                }
                log('unreachable!');
            }

            const promise = fn();
            rejectLater('oops');
            promise.then(v => log(v));

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["caught: oops"]);
    });

    test("rejected return await inside try falls through when catch does not return", () => {
        util.testFunction`
            let rejectLater!: (reason: string) => void;

            function deferredPromise(): Promise<string> {
                return new Promise((_, reject) => {
                    rejectLater = (r) => reject(r);
                });
            }

            async function fn(): Promise<string> {
                try {
                    return await deferredPromise();
                } catch (e) {
                    log('caught: ' + e);
                }
                log('after try');
                return 'fallthrough';
            }

            const promise = fn();
            rejectLater('oops');
            promise.then(v => log(v));

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["caught: oops", "after try", "fallthrough"]);
    });

    test("retry loop with return await inside try retries after rejection", () => {
        util.testFunction`
            let attempts = 0;
            const pending: Array<ReturnType<typeof defer<string>>> = [];

            function send(): Promise<string> {
                attempts++;
                const deferred = defer<string>();
                pending.push(deferred);
                return deferred.promise;
            }

            async function sendWithRetry(): Promise<string> {
                while (true) {
                    try {
                        return await send();
                    } catch (e) {
                        log('retry after: ' + e);
                    }
                }
            }

            const promise = sendWithRetry();
            pending[0].reject('first failed');
            if (pending[1]) {
                pending[1].resolve('second ok');
            }
            promise.then(v => log(v));

            return [...allLogs, attempts];
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["retry after: first failed", "second ok", 2]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    util.testEachVersion(
        "break inside try in async loop (#1706)",
        () => util.testModule`
            export let result = "not set";
            async function fn(): Promise<void> {
                while (true) {
                    try {
                        await Promise.resolve();
                        break;
                    } catch {}
                }
                result = "done";
            }
            fn();
        `,
        {
            ...util.expectEachVersionExceptJit(builder => builder.expectToEqual({ result: "done" })),
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
        }
    );

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    util.testEachVersion(
        "continue inside try in async loop (#1706)",
        () => util.testModule`
            export const results: number[] = [];
            async function fn(): Promise<void> {
                for (let i = 0; i < 3; i++) {
                    try {
                        await Promise.resolve();
                        if (i === 1) continue;
                    } catch {}
                    results.push(i);
                }
            }
            fn();
        `,
        {
            ...util.expectEachVersionExceptJit(builder => builder.expectToEqual({ results: [0, 2] })),
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
        }
    );

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1598
    util.testEachVersion(
        "break inside switch inside try in async loop only leaves the switch",
        () => util.testModule`
            export const results: string[] = [];
            async function fn(): Promise<void> {
                for (let i = 0; i < 3; i++) {
                    try {
                        await Promise.resolve();
                        switch (i) {
                            case 1:
                                results.push("one");
                                break;
                            default:
                                results.push("other");
                        }
                        results.push("end " + i);
                    } catch {}
                }
            }
            fn();
        `,
        {
            ...util.expectEachVersionExceptJit(builder =>
                builder.expectToEqual({ results: ["other", "end 0", "one", "end 1", "other", "end 2"] })
            ),
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([unsupportedForTargetButOverrideAvailable.code]),
        }
    );

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1598
    util.testEachVersion(
        "break and continue inside nested try in async loop",
        () => util.testModule`
            export const results: string[] = [];
            async function fn(): Promise<void> {
                for (let i = 0; i < 5; i++) {
                    try {
                        try {
                            await Promise.resolve();
                            if (i === 1) continue;
                            if (i === 3) break;
                        } catch {}
                        results.push("inner done " + i);
                    } catch {}
                    results.push("end " + i);
                }
                results.push("after loop");
            }
            fn();
        `,
        {
            ...util.expectEachVersionExceptJit(builder =>
                builder.expectToEqual({
                    results: ["inner done 0", "end 0", "inner done 2", "end 2", "after loop"],
                })
            ),
            // One diagnostic for each try statement
            [LuaTarget.Lua50]: builder =>
                builder.expectToHaveDiagnostics([
                    unsupportedForTargetButOverrideAvailable.code,
                    unsupportedForTargetButOverrideAvailable.code,
                ]),
            [LuaTarget.Lua51]: builder =>
                builder.expectToHaveDiagnostics([
                    unsupportedForTargetButOverrideAvailable.code,
                    unsupportedForTargetButOverrideAvailable.code,
                ]),
        }
    );

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    test("multi return from try in async function (#1706)", () => {
        util.testFunction`
            async function fn(): Promise<LuaMultiReturn<[string, string]>> {
                try {
                    await Promise.resolve();
                    return $multi("foo", "bar");
                } catch {
                    return $multi("err", "err");
                }
            }

            let result: string[] = [];
            fn().then(v => { const [a, b] = v; result = [a, b]; });

            return result;
        `
            .withLanguageExtensions()
            .expectToEqual(["foo", "bar"]);
    });

    // https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1706
    test("return inside try with finally (#1706)", () => {
        util.testFunction`
            let resolveLater!: (value: string) => void;

            function deferredPromise(): Promise<string> {
                return new Promise(resolve => {
                    resolveLater = (v) => resolve(v);
                });
            }

            async function fn(): Promise<string> {
                try {
                    return await deferredPromise();
                } finally {
                    log('finally');
                }
            }

            const promise = fn();
            resolveLater('ok');
            promise.then(v => log(v));

            return allLogs;
        `
            .setTsHeader(promiseTestLib)
            .expectToEqual(["finally", "ok"]);
    });

    test.each([0, 1, 2])("async re-throw (%p)", i => {
        util.testModule`
            const i: number = ${i};
            async function foo() {
                try {
                    try {
                        if (i === 0) { throw "z"; }
                    } catch (e) {
                        throw "a";
                    } finally {
                        if (i === 1) { throw "b"; }
                    }
                } catch (e) {
                    throw (e as string).toUpperCase();
                } finally {
                    throw "C";
                }
            }
            export let result: string = "x";
            async function run() {
                try {
                    await foo();
                } catch (e) {
                    result = (e as string)[(e as string).length - 1];
                }
            }
            run();
        `.expectToEqual({ result: "C" });
    });

    test("async: catch re-throws, finally still runs", () => {
        util.testModule`
            const foo = async () => {
                throw "original";
            };

            let finallyCalled = false;
            let caughtError: any = false;

            const run = async () => {
                try {
                    await foo();
                } catch (e) {
                    throw "re-thrown: " + e;
                } finally {
                    finallyCalled = true;
                }
            };

            run().catch(e => { caughtError = e; });

            export const result = { finallyCalled, caughtError };
        `.expectToEqual({
            result: {
                finallyCalled: true,
                caughtError: "re-thrown: original",
            },
        });
    });

    test("async: finally throw overrides catch throw", () => {
        util.testModule`
            const run = async () => {
                try {
                    throw "try-error";
                } catch (e) {
                    throw "catch-error";
                } finally {
                    throw "finally-error";
                }
            };

            let caughtError: any = false;
            run().catch(e => { caughtError = e; });

            export const result = caughtError;
        `.expectToEqual({ result: "finally-error" });
    });

    test("async: finally return overrides catch throw", () => {
        util.testFunction`
            async function run() {
                try {
                    throw "try-error";
                } catch (e) {
                    throw "catch-error";
                } finally {
                    return "finally-return";
                }
            }

            let result: any;
            run().then(v => { result = v; }).catch(e => { result = "rejected: " + e; });

            return result;
        `.expectToEqual("finally-return");
    });
});

describe("async generators are unsupported", () => {
    test.each([
        "async function* gen() { yield 1; }",
        "const gen = async function*() { yield 1; };",
        "const gen = { async *m() { yield 1; } };",
        "class C { async *m() { yield 1; } }",
    ])("diagnoses %p", source => {
        util.testModule`
            ${source}
            export {}
        `.expectToHaveDiagnostics([unsupportedAsyncGenerator.code]);
    });
});

test("for-await-of is unsupported", () => {
    util.testModule`
        async function run(items: AsyncIterable<number>) {
            for await (const x of items) {
                void x;
            }
        }
        export {}
    `.expectToHaveDiagnostics([unsupportedForAwaitOf.code]);
});
