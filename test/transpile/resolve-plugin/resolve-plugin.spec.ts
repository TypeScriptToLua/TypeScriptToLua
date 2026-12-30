import * as path from "path";
import { couldNotResolveFrom } from "../../../src/transpilation/diagnostics";
import { resolvePlugin } from "../../../src/transpilation/utils";

test("resolve relative module paths", () => {
    const result = resolvePlugin("test", "test", __dirname, "./ts.ts");
    expect(result).toMatchObject({ result: true });
});

test("load .ts modules", () => {
    const result = resolvePlugin("test", "test", __dirname, path.join(__dirname, "ts.ts"));
    expect(result).toMatchObject({ result: true });
});

test("load CJS .js modules", () => {
    const result = resolvePlugin("test", "test", __dirname, path.join(__dirname, "cjs.js"));
    expect(result).toMatchObject({ result: true });
});

test("load transpiled ESM .js modules", () => {
    const result = resolvePlugin("test", "test", __dirname, path.join(__dirname, "transpiled-esm.js"));
    expect(result).toMatchObject({ result: true });
});

test('"import" option', () => {
    const result = resolvePlugin("test", "test", __dirname, path.join(__dirname, "import.ts"), "named");
    expect(result).toMatchObject({ result: true });
});

describe("package.json exports", () => {
    const basedir = path.join(__dirname, "package-exports");

    test.each(["plugin-package", "plugin-package/plugins", "plugin-package/conditional"])("resolve %p", query => {
        const result = resolvePlugin("test", "test", basedir, query);
        expect(result).toMatchObject({ result: query });
    });

    test("do not resolve subpaths that are not exported", () => {
        const result = resolvePlugin("test", "test", basedir, "plugin-package/missing");
        expect(result.result).toBeUndefined();
        expect(result.error).toMatchObject({ code: couldNotResolveFrom.code });
    });
});
