import * as util from "../util";
import * as tstl from "../../src";

test("throwString", () => {
    util.testFunction`
        throw "Some Error"
    `.expectToEqual(new util.ExecutionError("Some Error"));
});

test.each([
    { innerTry: false, innerFinally: false, outerFinally: false },
    { innerTry: false, innerFinally: false, outerFinally: true },
    { innerTry: false, innerFinally: true, outerFinally: false },
    { innerTry: false, innerFinally: true, outerFinally: true },
    { innerTry: true, innerFinally: false, outerFinally: false },
    { innerTry: true, innerFinally: false, outerFinally: true },
    { innerTry: true, innerFinally: true, outerFinally: false },
    { innerTry: true, innerFinally: true, outerFinally: true },
])("re-throw (%j)", o => {
    util.testFunction`
        const innerTry: boolean = ${o.innerTry};
        const innerFinally: boolean = ${o.innerFinally};
        const outerFinally: boolean = ${o.outerFinally};
        function foo() {
            try {
                try {
                    if (innerTry) { throw "inner.try"; }
                } catch (e) {
                    throw (e as string) + "->" + "inner.catch";
                } finally {
                    if (innerFinally) { throw "inner.finally"; }
                }
            } catch (e) {
                throw (e as string) + "->" + "outer.catch";
            } finally {
                if (outerFinally) { throw "outer.finally"; }
            }
        }
        let result: string = "x";
        try {
            foo();
        } catch (e) {
            result = e as string;
        }
        return result;
    `.expectToMatchJsResult();
});

test("re-throw (no catch var)", () => {
    util.testFunction`
        let result = "x";
        try {
            try {
                throw "y";
            } catch {
                throw "z";
            }
        } catch (e) {
            result = (e as string)[(e as string).length - 1];
        }
        return result;
    `.expectToMatchJsResult();
});

test.each([
    { binding: "{ x }", value: "{ x: 1 }" },
    { binding: "{ x: y, z = 3 }", value: "{ x: 1 }" },
    { binding: "{ message: x }", value: 'new Error("message")' },
    { binding: "[x, { y }]", value: "[1, { y: 2 }]" },
    { binding: "{ [(3).toString()]: x }", value: '{ "3": 1 }' },
])("destructuring in catch clause (%p)", ({ binding, value }) => {
    util.testFunction`
        let x: any, y: any, z: any;
        const result: any[] = [];
        for (const error of [${value}]) {
            try {
                throw error;
            } catch (${binding}: any) {
                result.push({ x, y, z }, () => x);
                x = "changed";
                result.push(x);
            }
        }
        return { x, y, z, inner: result[0], value: result[1](), changed: result[2] };
    `.expectToMatchJsResult();
});

test("destructuring in catch clause at the top level of a script", () => {
    util.testModule`
        let code = 1;
        try {
            throw { code: 5 };
        } catch ({ code }: any) {
            code = 6;
        }
    `
        .setLuaFactory(code => `${code}\nreturn code`)
        .expectToEqual(1);
});

test("return from try", () => {
    util.testFunction`
        function foobar() {
            try {
                return "foobar";
            } catch {
            }
        }
        return foobar();
    `.expectToMatchJsResult();
});

test("return nil from try", () => {
    util.testFunction`
        let x = "unset";
        function foobar() {
            try {
                return;
            } catch {
            }
            x = "set";
        }
        foobar();
        return x;
    `.expectToMatchJsResult();
});

test("multi return from try", () => {
    const testBuilder = util.testFunction`
        function foobar() {
            try {
                return $multi("foo", "bar");
            } catch {
            }
        }
        const [foo, bar] = foobar()!;
        return foo + bar;
    `.withLanguageExtensions();
    expect(testBuilder.getMainLuaCodeChunk()).not.toMatch("unpack(foobar");
    testBuilder.expectToMatchJsResult();
});

test("return from catch", () => {
    util.testFunction`
        function foobar() {
            try {
                throw "foobar";
            } catch (e) {
                return e + " catch";
            }
        }
        return foobar();
    `.expectToMatchJsResult();
});

test("return nil from catch", () => {
    util.testFunction`
        let x = "unset";
        function foobar() {
            try {
                throw "foobar";
            } catch (e) {
                return;
            }
            x = "set";
        }
        foobar();
        return x;
    `.expectToMatchJsResult();
});

test("multi return from catch", () => {
    const testBuilder = util.testFunction`
        function foobar(): LuaMultiReturn<[string, string]> {
            try {
                throw "foobar";
            } catch (e: any) {
                return $multi(e.toString(), " catch");
            }
        }
        const [foo, bar] = foobar();
        return foo + bar;
    `.withLanguageExtensions();
    expect(testBuilder.getMainLuaCodeChunk()).not.toMatch("unpack(foobar");
    testBuilder.expectToMatchJsResult();
});

test("return from nested try", () => {
    util.testFunction`
        function foobar() {
            try {
                try {
                    return "foobar";
                } catch {
                }
            } catch {
            }
        }
        return foobar();
    `.expectToMatchJsResult();
});

test("return from nested catch", () => {
    util.testFunction`
        function foobar() {
            try {
                throw "foobar";
            } catch (e) {
                try {
                    throw e + " catch1";
                } catch (f) {
                    return f + " catch2";
                }
            }
        }
        return foobar();
    `.expectToMatchJsResult();
});

test("return from try->finally", () => {
    util.testFunction`
        let x = "unevaluated";
        function evaluate(arg: unknown) {
            x = "evaluated";
            return arg;
        }
        function foobar() {
            try {
                return evaluate("foobar");
            } catch {
            } finally {
                return "finally";
            }
        }
        return foobar() + " " + x;
    `.expectToMatchJsResult();
});

test("return from catch->finally", () => {
    util.testFunction`
        let x = "unevaluated";
        function evaluate(arg: unknown) {
            x = "evaluated";
            return arg;
        }
        function foobar() {
            try {
                throw "foobar";
            } catch (e) {
                return evaluate(e);
            } finally {
                return "finally";
            }
        }
        return foobar() + " " + x;
    `.expectToMatchJsResult();
});

test("multi return from try->finally", () => {
    util.testFunction`
        let x = "unevaluated";
        function evaluate(arg: string) {
            x = "evaluated";
            return arg;
        }
        function foobar() {
            try {
                return $multi(evaluate("foo"), "bar");
            } catch {
            } finally {
                return $multi("final", "ly");
            }
        }
        const [foo, bar] = foobar();
        return foo + bar + " " + x;
    `
        .withLanguageExtensions()
        .expectToMatchJsResult();
});

test("multi return from catch->finally", () => {
    util.testFunction`
        let x = "unevaluated";
        function evaluate(arg: string) {
            x = "evaluated";
            return arg;
        }
        function foobar() {
            try {
                throw "foo";
            } catch (e: any) {
                return $multi(evaluate(e), "bar");
            } finally {
                return $multi("final", "ly");
            }
        }
        const [foo, bar] = foobar();
        return foo + bar + " " + x;
    `
        .withLanguageExtensions()
        .expectToMatchJsResult();
});

test("throw propagates through finally to outer catch", () => {
    util.testFunction`
        function thrower() {
            try {
                throw "Error";
            } finally {
            }
        }

        function caller() {
            try {
                thrower();
                return "NoCatch";
            } catch (e) {
                return e;
            }
        }

        return caller();
    `.expectToMatchJsResult();
});

test("return from nested finally", () => {
    util.testFunction`
        let x = "";
        function foobar() {
            try {
                try {
                } finally {
                    x += "A";
                    return "foobar";
                }
            } finally {
                x += "B";
                return "finally";
            }
        }
        return foobar() + " " + x;
    `.expectToMatchJsResult();
});

test.each(['"error string"', "42", "3.141", "true", "false", '{ x: "error object" }', '() => "error function"'])(
    "throw and catch %s",
    error => {
        util.testFunction`
        try {
            throw ${error};
        } catch (error) {
            if (typeof error == 'function') {
                return error();
            } else {
                return error;
            }
        }
    `.expectToMatchJsResult();
    }
);

util.testEachVersion(
    "throw and catch undefined",
    () => util.testFunction`
        try {
            throw undefined;
        } catch (error) {
            if (typeof error == 'function') {
                return error();
            } else {
                return error;
            }
        }
    `,
    {
        [tstl.LuaTarget.Lua50]: b => b.expectToEqual(undefined),
        [tstl.LuaTarget.Lua51]: b => b.expectToEqual(undefined),
        [tstl.LuaTarget.Lua52]: b => b.expectToEqual(undefined),
        [tstl.LuaTarget.Lua53]: b => b.expectToEqual(undefined),
        [tstl.LuaTarget.Lua54]: b => b.expectToEqual(undefined),
        // Note: On 5.5 this behaves differently!
        [tstl.LuaTarget.Lua55]: b => b.expectToEqual("<no error object>"),
        [tstl.LuaTarget.Universal]: b => b.expectToEqual("<no error object>"),
        // These versions we cannot run in our test framework
        [tstl.LuaTarget.LuaJIT]: false,
        [tstl.LuaTarget.Luau]: false,
    }
);

const builtinErrors = ["Error", "RangeError", "ReferenceError", "SyntaxError", "TypeError", "URIError"];

test.each([...builtinErrors, ...builtinErrors.map(type => `new ${type}`)])("%s properties", errorType => {
    util.testFunction`
        const error = ${errorType}();
        return { name: error.name, message: error.message, string: error.toString() };
    `.expectToMatchJsResult();
});

test.each([...builtinErrors, "CustomError"])("get stack from %s", errorType => {
    const stack = util.testFunction`
        class CustomError extends Error {
            public name = "CustomError";
        }

        let stack: string | undefined;

        function innerFunction() { stack = new ${errorType}().stack; }
        function outerFunction() { innerFunction(); }
        outerFunction();

        return stack;
    `.getLuaExecutionResult();

    expect(stack).toMatch("innerFunction");
    expect(stack).toMatch("outerFunction");
});

test("still works without debug module", () => {
    util.testFunction`
        try
        {
            throw new Error("hello, world");
        }
        catch (e)
        {
            return e;
        }
    `
        .setLuaHeader("debug = nil")
        .expectToEqual({
            message: "hello, world",
            name: "Error",
            stack: undefined,
        });
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1665
test("sourceMapTraceback maps anonymous function locations in .lua files (#1665)", () => {
    // Nested IIFEs produce <file.lua:N> anonymous function notation in traceback.
    // Old pattern (%S+)%.lua:(%d+) captures "<main" from "<main.lua:4>",
    // failing the sourcemap lookup. Fix: ([^%s<]+) excludes "<".

    // mapping is copied from the emitted Lua, not invented.
    const mapping = `{["5"] = 1,["6"] = 2,["7"] = 3,["8"] = 4,["9"] = 3,["10"] = 2,["11"] = 1}`;

    // Test harness executes via luaL_dostring (chunk names are [string "..."]), so we mock a file-based traceback.
    const fakeTraceback = [
        "stack traceback:",
        "\tmain.lua:8: in function <main.lua:7>",
        "\tmain.lua:7: in function <main.lua:6>",
        "\t[C]: in ?",
    ].join("\n");

    // Inject sourcemap for "main.lua" and mock debug.traceback to return file-based frames.
    const header = `
        __TS__sourcemap = { ["main.lua"] = ${mapping} };
        local __real_tb = debug.traceback
        debug.traceback = function() return ${JSON.stringify(fakeTraceback)} end
    `;

    const builder = util.testFunction`
        return (() => {
            return (() => {
                return (debug.traceback as (this: void) => string)();
            })();
        })();
    `
        .setLuaHeader(header)
        .setOptions({ sourceMapTraceback: true });

    const lua = builder.getMainLuaCodeChunk();
    // Sanity check: emitted code registers the same mapping literal we inject above.
    expect(lua).toContain(`__TS__SourceMapTraceBack(debug.getinfo(1).short_src, ${mapping});`);

    const result = builder.getLuaExecutionResult();
    expect(result).toEqual(expect.any(String));
    // Both `main.lua:N` and `<main.lua:N>` frames should be rewritten using the sourcemap.
    expect(result).not.toContain("main.lua");
    // Regular line references
    expect(result).toContain("\tmain.ts:4:");
    expect(result).toContain("\tmain.ts:3:");
    // Anonymous function references must keep <> format
    expect(result).toContain("<main.ts:3>");
    expect(result).toContain("<main.ts:2>");
});

test("try/finally rethrow preserves error value", () => {
    util.testFunction`
        function foo() {
            try {
                throw "oops";
            } finally {
            }
        }
        try { foo(); return "no error"; } catch(e) { return e; }
    `.expectToMatchJsResult();
});

test("try/finally with return and throw paths", () => {
    util.testFunction`
        function foo(shouldReturn: boolean) {
            try {
                if (shouldReturn) return "returned";
                throw "thrown";
            } finally {
            }
        }
        const results: any[] = [];
        results.push(foo(true));
        try { foo(false); } catch(e) { results.push(e); }
        return results;
    `.expectToMatchJsResult();
});

test("try/finally runs finally side effect before rethrow", () => {
    util.testFunction`
        let sideEffect = false;
        function foo() {
            try {
                throw "err";
            } finally {
                sideEffect = true;
            }
        }
        try { foo(); } catch(e) {}
        return sideEffect;
    `.expectToMatchJsResult();
});

test("try/finally with return and throw paths and non-empty finally body", () => {
    util.testFunction`
        let sideEffect = false;
        function foo(shouldReturn: boolean) {
            try {
                if (shouldReturn) return "ok";
                throw "err";
            } finally {
                sideEffect = true;
            }
        }
        const results: any[] = [];
        results.push(foo(true));
        results.push(sideEffect);
        sideEffect = false;
        try { foo(false); } catch(e) { results.push(e); }
        results.push(sideEffect);
        return results;
    `.expectToMatchJsResult();
});

test("try/finally rethrow with non-string error", () => {
    util.testFunction`
        function foo() {
            try {
                throw 42;
            } finally {
            }
        }
        try { foo(); return "no error"; } catch(e) { return e; }
    `.expectToMatchJsResult();
});

util.testEachVersion(
    "error stacktrace omits constructor and __TS_New",
    () => util.testFunction`
        const e = new Error();
        return e.stack;
    `,
    {
        ...util.expectEachVersionExceptJit(builder => {
            builder.expectToHaveNoDiagnostics();
            const luaResult = builder.getLuaExecutionResult();
            // eslint-disable-next-line jest/no-standalone-expect
            expect(luaResult.split("\n")).toHaveLength(4);
        }),

        // 5.0 debug.traceback doesn't support levels
        [tstl.LuaTarget.Lua50](builder) {
            builder.expectToHaveNoDiagnostics();
            const luaResult = builder.getLuaExecutionResult();
            // eslint-disable-next-line jest/no-standalone-expect
            expect(luaResult).toContain("Level 4");
        },
    }
);

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1598
describe("break and continue inside try/catch in a loop (#1598)", () => {
    const targets = [tstl.LuaTarget.Universal, tstl.LuaTarget.Lua50, tstl.LuaTarget.Lua51, tstl.LuaTarget.Lua54];
    // The test Lua VM cannot run Luau's continue statement, so Luau only runs the break-only tests
    const breakTargets = [...targets, tstl.LuaTarget.Luau];

    test.each(breakTargets)("break from catch in for...of [%s]", luaTarget => {
        util.testFunction`
            const result: number[] = [];
            for (const x of [1, 2, 3, 4]) {
                try {
                    if (x === 3) throw "stop";
                    result.push(x);
                } catch {
                    break;
                }
            }
            return result;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(breakTargets)("break from try in while [%s]", luaTarget => {
        util.testFunction`
            let i = 0;
            while (true) {
                try {
                    i++;
                    if (i === 5) break;
                } catch {
                }
            }
            return i;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(breakTargets)("break from catch with error variable in do...while [%s]", luaTarget => {
        util.testFunction`
            const log: string[] = [];
            let i = 0;
            do {
                try {
                    i++;
                    if (i === 2) throw "two";
                    log.push("try " + i);
                } catch (e) {
                    log.push("catch " + e);
                    break;
                }
            } while (i < 10);
            return log;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(targets)("continue from try and catch in for [%s]", luaTarget => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 6; i++) {
                try {
                    if (i % 3 === 0) continue;
                    if (i % 3 === 1) throw "odd";
                } catch {
                    log.push("catch " + i);
                    continue;
                }
                log.push("end " + i);
            }
            return log;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(targets)("break and continue run finally first [%s]", luaTarget => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 5; i++) {
                try {
                    if (i === 1) continue;
                    if (i === 3) throw "three";
                    log.push("try " + i);
                } catch {
                    log.push("catch " + i);
                    break;
                } finally {
                    log.push("finally " + i);
                }
                log.push("end " + i);
            }
            return log;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(breakTargets)("break from try with finally and no catch [%s]", luaTarget => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 5; i++) {
                try {
                    if (i === 2) break;
                    log.push("try " + i);
                } finally {
                    log.push("finally " + i);
                }
            }
            return log;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(targets)("break and continue from nested try [%s]", luaTarget => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 6; i++) {
                try {
                    try {
                        if (i === 1) continue;
                        if (i === 4) throw "four";
                        log.push("inner " + i);
                    } catch {
                        try {
                            break;
                        } finally {
                            log.push("inner finally " + i);
                        }
                    }
                    log.push("outer " + i);
                } finally {
                    log.push("outer finally " + i);
                }
            }
            return log;
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test.each(targets)("try with return still returns inside loop [%s]", luaTarget => {
        util.testFunction`
            function find(values: number[]): string {
                for (const v of values) {
                    try {
                        if (v < 0) throw "negative";
                        if (v === 0) continue;
                        if (v > 10) return "big " + v;
                    } catch (e) {
                        if (v === -2) break;
                        continue;
                    }
                }
                return "none";
            }
            return [find([1, 0, 20]), find([-1, -2, 30]), find([0, 1])];
        `
            .setOptions({ luaTarget })
            .expectToMatchJsResult();
    });

    test("break inside switch inside try only leaves the switch", () => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 3; i++) {
                try {
                    switch (i) {
                        case 1:
                            log.push("one");
                            break;
                        default:
                            log.push("other " + i);
                    }
                    log.push("after switch " + i);
                } catch {
                }
            }
            return log;
        `.expectToMatchJsResult();
    });

    test("break inside try inside switch leaves the switch", () => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 3; i++) {
                switch (i) {
                    case 1:
                        try {
                            log.push("one");
                            break;
                        } catch {
                        }
                        log.push("unreachable");
                    default:
                        log.push("other " + i);
                }
                log.push("after switch " + i);
            }
            return log;
        `.expectToMatchJsResult();
    });

    test("break inside loop inside try leaves only the inner loop", () => {
        util.testFunction`
            const log: string[] = [];
            for (let i = 0; i < 2; i++) {
                try {
                    for (let j = 0; j < 5; j++) {
                        if (j === 2) break;
                        log.push(i + ":" + j);
                    }
                } catch {
                }
            }
            return log;
        `.expectToMatchJsResult();
    });
});
