import * as util from "../../util";
import {
    invalidMultiFunctionUse,
    invalidMultiReturnAccess,
    invalidMultiFunctionReturnType,
} from "../../../src/transformation/utils/diagnostics";

test("multi example use case", () => {
    util.testModule`
        function multiReturn(): LuaMultiReturn<[string, number]> {
            return $multi("foo", 5);
        }

        const [a, b] = multiReturn();
        export { a, b };
    `
        .withLanguageExtensions()
        .expectToEqual({ a: "foo", b: 5 });
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/995
test("Destructuring assignment of LuaMultiReturn", () => {
    util.testModule`
        function multiReturn(): LuaMultiReturn<[number, number, number]> {
            return $multi(1, 2, 3);
        }

        const [a, ...b] = multiReturn();
        export {a, b};
    `
        .withLanguageExtensions()
        .expectToEqual({ a: 1, b: [2, 3] });
});

test("Destructuring assignment of LuaMultiReturn returning nil", () => {
    util.testModule`
        function multiReturn(): LuaMultiReturn<[number, number, number]> {
            return;
        }

        const [a, ...b] = multiReturn();
        export {a, b};
    `
        .withLanguageExtensions()
        .setOptions({ strict: false })
        .expectToEqual({ a: undefined, b: [] });
});

test.each<[string, any]>([
    ["$multi()", undefined],
    ["$multi(true)", true],
    ["$multi(1, 2)", 1],
])("$multi call on return statement (%s)", (expression, result) => {
    util.testFunction`
        return ${expression};
    `
        .withLanguageExtensions()
        .expectToEqual(result);
});

const multiFunction = `
function multi(...args: unknown[]) {
    return $multi(...args);
}
`;

const createCasesThatCall = (name: string): Array<[string, any]> => [
    [`let a; [a] = ${name}()`, undefined],
    [`const [a] = ${name}()`, undefined],
    [`const [a] = ${name}(1)`, 1],
    [`const [a = 1] = ${name}()`, 1],
    [`const [a = 1] = ${name}(2)`, 2],
    [`const ar = [1]; const [a] = ${name}(...ar)`, 1],
    [`const _ = null, [a] = ${name}(1)`, 1],
    [`let a: any; for (const [a] = ${name}(1, 2); false; 1) {}`, undefined],
    [`let a: any; for ([a] = ${name}(1, 2); false; 1) {}`, 1],
    [`let a: any; if ([a] = ${name}(1)) { ++a; }`, 2],
];

test.each<[string, any]>(createCasesThatCall("$multi"))("invalid direct $multi function use (%s)", statement => {
    util.testModule`
        ${multiFunction}
        ${statement}
        export { a };
    `
        .withLanguageExtensions()
        .setReturnExport("a")
        .expectDiagnosticsToMatchSnapshot([invalidMultiFunctionUse.code]);
});

test.each<[string, any]>(createCasesThatCall("multi"))(
    "valid indirect $multi function use (%s)",
    (statement, result) => {
        util.testModule`
            ${multiFunction}
            ${statement}
            export { a };
        `
            .withLanguageExtensions()
            .setReturnExport("a")
            .expectToEqual(result);
    }
);

test.each<[string, number[]]>([
    ["$multi", [invalidMultiFunctionUse.code]],
    ["$multi()", [invalidMultiFunctionUse.code]],
    ["({ $multi });", [invalidMultiFunctionUse.code]],
    ["const a = $multi();", [invalidMultiFunctionUse.code]],
    ["const {} = $multi();", [invalidMultiFunctionUse.code]],
    ["([a] = $multi(1)) => {}", [invalidMultiFunctionUse.code]],
    ["const [a = 0] = $multi()", [invalidMultiFunctionUse.code]],
])("invalid $multi call (%s)", (statement, diagnostics) => {
    util.testModule`
        ${statement}
    `
        .withLanguageExtensions()
        .expectDiagnosticsToMatchSnapshot(diagnostics);
});

test("function to spread multi type result from multi type function", () => {
    util.testFunction`
        ${multiFunction}
        function m() {
            return $multi(...multi(true));
        }
        return m();
    `
        .withLanguageExtensions()
        .expectToEqual(true);
});

test("$multi call with destructuring assignment side effects", () => {
    util.testModule`
        ${multiFunction}
        let a;
        export { a };
        [a] = multi(1);
    `
        .withLanguageExtensions()
        .setReturnExport("a")
        .expectToEqual(1);
});

test("allow $multi call in ArrowFunction body", () => {
    util.testFunction`
        const call = () => $multi(1);
        const [result] = call();
        return result;
    `
        .withLanguageExtensions()
        .expectToEqual(1);
});

test("forward $multi call", () => {
    util.testFunction`
        function foo() { return $multi(1, 2); }
        function call() { return foo(); }
        const [resultA, resultB] = call();
        return [resultA, resultB];
    `
        .withLanguageExtensions()
        .expectToEqual([1, 2]);
});

test("forward $multi call indirect", () => {
    util.testFunction`
        function foo() { return $multi(1, 2); }
        function call() { const m = foo(); return m; }
        const [resultA, resultB] = call();
        return [resultA, resultB];
    `
        .withLanguageExtensions()
        .expectToEqual([1, 2]);
});

test("forward $multi call in ArrowFunction body", () => {
    util.testFunction`
        const foo = () => $multi(1, 2);
        const call = () => foo();
        const [resultA, resultB] = call();
        return [resultA, resultB];
    `
        .withLanguageExtensions()
        .expectToEqual([1, 2]);
});

test("$multi call in function typed as any", () => {
    util.testFunction`
        function foo(): any { return $multi(1, 2); }
        return foo()
    `
        .withLanguageExtensions()
        .expectToHaveNoDiagnostics()
        .expectToEqual(1);
});

test("$multi call cast to any", () => {
    util.testFunction`
        function foo() { return $multi(1, 2) as any; }
        return foo()
    `
        .withLanguageExtensions()
        .expectToHaveNoDiagnostics()
        .expectToEqual(1);
});

test("$multi call cast to MultiReturn type", () => {
    util.testFunction`
        function foo() { return $multi(1, 2) as unknown as LuaMultiReturn<number[]>; }
        return foo()
    `
        .withLanguageExtensions()
        .expectToHaveNoDiagnostics()
        .expectToEqual(1);
});

test.each(["0", "i"])("allow LuaMultiReturn numeric access (%s)", expression => {
    util.testFunction`
        ${multiFunction}
        const i = 0;
        return multi(1)[${expression}];
    `
        .withLanguageExtensions()
        .expectToEqual(1);
});

test.each(["multi()['forEach']", "multi().forEach"])("disallow LuaMultiReturn non-numeric access", expression => {
    util.testFunction`
        ${multiFunction}
        return ${expression};
    `
        .withLanguageExtensions()
        .expectDiagnosticsToMatchSnapshot([invalidMultiReturnAccess.code]);
});

test("invalid $multi implicit cast", () => {
    util.testModule`
        function badMulti(): [string, number] {
            return $multi("foo", 42);
        }
    `
        .withLanguageExtensions()
        .expectDiagnosticsToMatchSnapshot([invalidMultiFunctionReturnType.code]);
});

test.each([
    { flag: true, result: 4 },
    { flag: false, result: 7 },
])("overloaded $multi/non-$multi return", ({ flag, result }) => {
    util.testFunction`
        function multiOverload(flag: true): LuaMultiReturn<[string, number]>;
        function multiOverload(flag: false): [string, number];
        function multiOverload(flag: boolean) {
            if (flag) {
                return $multi("foo", 4);
            } else {
                return ["bar", 7];
            }
        }
        const [x, y] = multiOverload(${flag});
        return y;
    `
        .withLanguageExtensions()
        .expectToEqual(result);
});

test("return $multi from try", () => {
    util.testFunction`
        function multiTest() {
            try {
                return $multi(1, 2);
            } catch {
            }
        }
        const [_, a] = multiTest()!;
        return a;
    `
        .withLanguageExtensions()
        .expectToEqual(2);
});

test("return $multi from catch", () => {
    util.testFunction`
        function multiTest() {
            try {
                throw "error";
            } catch {
                return $multi(1, 2);
            }
        }
        const [_, a] = multiTest();
        return a;
    `
        .withLanguageExtensions()
        .expectToEqual(2);
});

test("return LuaMultiReturn from try", () => {
    util.testFunction`
        ${multiFunction}
        function multiTest() {
            try {
                return multi(1, 2);
            } catch {
            }
        }
        const [_, a] = multiTest()!;
        return a;
    `
        .withLanguageExtensions()
        .expectToEqual(2);
});

test("return LuaMultiReturn from catch", () => {
    util.testFunction`
        ${multiFunction}
        function multiTest() {
            try {
                throw "error";
            } catch {
                return multi(1, 2);
            }
        }
        const [_, a] = multiTest();
        return a;
    `
        .withLanguageExtensions()
        .expectToEqual(2);
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1404
test("LuaMultiReturn applies after casting a function (#1404)", () => {
    util.testFunction`
        let swap: any = (a: number, b: number) => $multi(b, a);
        let [a, b] = (swap as (...args: any) => LuaMultiReturn<[number, number]>)(4, 3);
        return [a, b];
    `
        .withLanguageExtensions()
        .expectToEqual([3, 4]);
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1411
describe("LuaMultiReturn returns all values even when indexed with [0] #1411", () => {
    const sharedCode = `
        declare function select<T>(this:void, index: '#', ...args: T[]): number;

        function foo(this: void): LuaMultiReturn<[number, number]> {
            return $multi(123, 456);
        }

        function bar(this: void): number {
            return foo()[0];
        }
    `;
    test("Returns the correct value", () => {
        util.testFunction`
            return bar();
        `
            .setTsHeader(sharedCode)
            .withLanguageExtensions()
            .expectToEqual(123);
    });

    // We require an extra test since the test above would succeed even if bar() returned more than one value.
    // This is because our test helper always returns just the first lua value returned from the testFunction.
    // Here we need to test explicitly that only one value is returned.
    test("Does not return multiple values", () => {
        util.testFunction`
            return select("#", bar());
        `
            .setTsHeader(sharedCode)
            .withLanguageExtensions()
            .expectToEqual(1);
    });
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1591
test("LuaMultiReturn in LuaIterable (#1591)", () => {
    const lua = util.testModule`
        type IterableAlias = LuaIterable<LuaMultiReturn<[number, number]>>;

        declare const iterable: IterableAlias;

        for (const [a, b] of iterable) {}
    `
        .withLanguageExtensions()
        .getMainLuaCodeChunk();

    expect(lua).toContain("a, b");
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1591
test("LuaMultiReturn in LuaIterable intersection (#1591)", () => {
    const lua = util.testModule`
        declare function iterator(): { a: string } & LuaIterable<LuaMultiReturn<[string, string]>>;

        for (const [a, b] of iterator()) {}
    `
        .withLanguageExtensions()
        .getMainLuaCodeChunk();

    expect(lua).toContain("a, b");
});

// https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1542
describe("LuaMultiReturn getter (#1542)", () => {
    const getterClass = `
        function multi(this: void) {
            return $multi(1, 2);
        }

        class Test {
            get direct(): LuaMultiReturn<[number, number]> {
                return $multi(1, 2);
            }

            get inferred() {
                return $multi(1, 2);
            }

            static get static() {
                return $multi(1, 2);
            }

            get forwardedCall() {
                return multi();
            }

            get forwardedGetter() {
                return this.direct;
            }

            get fromTry() {
                try {
                    return $multi(1, 2);
                } finally {
                }
            }

            get forwardedCallFromTry() {
                try {
                    return multi();
                } finally {
                }
            }

            method() {
                return this.direct;
            }
        }

        const test = new Test();
    `;

    test.each([
        "test.direct",
        "test.inferred",
        "Test.static",
        "test.forwardedCall",
        "test.forwardedGetter",
        "test.fromTry",
        "test.forwardedCallFromTry",
        "test.method()",
    ])("destructuring (%s)", expression => {
        util.testFunction`
            ${getterClass}
            const [a, b] = ${expression};
            return [a, b];
        `
            .withLanguageExtensions()
            .expectToEqual([1, 2]);
    });

    test("destructuring assignment", () => {
        util.testFunction`
            ${getterClass}
            let a: number, b: number;
            [a, b] = test.direct;
            return [a, b];
        `
            .withLanguageExtensions()
            .expectToEqual([1, 2]);
    });

    test("element access", () => {
        util.testFunction`
            ${getterClass}
            return test.direct[1];
        `
            .withLanguageExtensions()
            .expectToEqual(2);
    });

    test("spread", () => {
        util.testFunction`
            ${getterClass}
            return [0, ...test.direct];
        `
            .withLanguageExtensions()
            .expectToEqual([0, 1, 2]);
    });

    test("function inside of a getter still returns multiple values", () => {
        util.testFunction`
            class Test {
                get value() {
                    const inner = () => $multi(1, 2);
                    const [a, b] = inner();
                    return a + b;
                }
            }
            return new Test().value;
        `
            .withLanguageExtensions()
            .expectToEqual(3);
    });
});
