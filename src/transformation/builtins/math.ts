import * as ts from "typescript";
import { LuaTarget } from "../../CompilerOptions";
import * as lua from "../../LuaAST";
import { TransformationContext } from "../context";
import { unsupportedProperty } from "../utils/diagnostics";
import { LuaLibFeature, transformLuaLibFunction } from "../utils/lualib";
import { transformArguments } from "../visitors/call";

export function transformMathProperty(
    context: TransformationContext,
    node: ts.PropertyAccessExpression
): lua.Expression | undefined {
    const name = node.name.text;
    switch (name) {
        case "PI":
            const property = lua.createStringLiteral("pi", node.name);
            const math = lua.createIdentifier("math", node.expression);
            return lua.createTableIndexExpression(math, property, node);

        case "E":
        case "LN10":
        case "LN2":
        case "LOG10E":
        case "LOG2E":
        case "SQRT1_2":
        case "SQRT2":
            return lua.createNumericLiteral(Math[name], node);

        default:
            context.diagnostics.push(unsupportedProperty(node.name, "Math", name));
    }
}

export function transformMathCall(
    context: TransformationContext,
    node: ts.CallExpression,
    calledMethod: ts.PropertyAccessExpression
): lua.Expression | undefined {
    const signature = context.checker.getResolvedSignature(node);
    const params = transformArguments(context, node.arguments, signature);
    const math = lua.createIdentifier("math");

    const expressionName = calledMethod.name.text;
    switch (expressionName) {
        // Lua 5.3+: math.atan(y, x)
        // Otherwise: math.atan2(y, x)
        case "atan2": {
            if (context.luaTarget === LuaTarget.Universal) {
                return transformLuaLibFunction(context, LuaLibFeature.MathAtan2, node, ...params);
            }

            const useAtan2 =
                context.luaTarget === LuaTarget.Lua50 ||
                context.luaTarget === LuaTarget.Lua51 ||
                context.luaTarget === LuaTarget.Lua52 ||
                context.luaTarget === LuaTarget.LuaJIT ||
                context.luaTarget === LuaTarget.Luau;
            const method = lua.createStringLiteral(useAtan2 ? "atan2" : "atan");
            return lua.createCallExpression(lua.createTableIndexExpression(math, method), params, node);
        }

        // Lua 5.2+: math.log(x, 10) and math.log(x, 2), which use C log10 and log2
        // Lua 5.0, 5.1, LuaJIT and Luau: math.log10(x)
        // Otherwise: (math.log(x) / Math.LNe), which can be off by one ulp (2.9999999999999996 for 1000)
        case "log10":
        case "log2": {
            const takesBase =
                context.luaTarget === LuaTarget.Lua52 ||
                context.luaTarget === LuaTarget.Lua53 ||
                context.luaTarget === LuaTarget.Lua54 ||
                context.luaTarget === LuaTarget.Lua55;
            if (takesBase) {
                const base = lua.createNumericLiteral(expressionName === "log10" ? 10 : 2);
                const log = lua.createTableIndexExpression(math, lua.createStringLiteral("log"));
                return lua.createCallExpression(log, [params[0] ?? lua.createNilLiteral(), base], node);
            }

            const hasLog10 =
                context.luaTarget === LuaTarget.Lua50 ||
                context.luaTarget === LuaTarget.Lua51 ||
                context.luaTarget === LuaTarget.LuaJIT ||
                context.luaTarget === LuaTarget.Luau;
            if (expressionName === "log10" && hasLog10) {
                const log10 = lua.createTableIndexExpression(math, lua.createStringLiteral("log10"));
                return lua.createCallExpression(log10, params, node);
            }

            const log1 = lua.createTableIndexExpression(math, lua.createStringLiteral("log"));
            const logCall1 = lua.createCallExpression(log1, params);
            const e = lua.createNumericLiteral(expressionName === "log10" ? Math.LN10 : Math.LN2);
            return lua.createBinaryExpression(logCall1, e, lua.SyntaxKind.DivisionOperator, node);
        }

        // math.log(1 + x)
        case "log1p": {
            const log = lua.createStringLiteral("log");
            const one = lua.createNumericLiteral(1);
            const add = lua.createBinaryExpression(
                one,
                params[0] ?? lua.createNilLiteral(),
                lua.SyntaxKind.AdditionOperator
            );
            return lua.createCallExpression(lua.createTableIndexExpression(math, log), [add], node);
        }

        case "pow": {
            // Translate to base ^ power
            return lua.createBinaryExpression(
                params[0] ?? lua.createNilLiteral(),
                params[1] ?? lua.createNilLiteral(),
                lua.SyntaxKind.PowerOperator,
                node
            );
        }

        // math.floor(x + 0.5)
        case "round": {
            const floor = lua.createStringLiteral("floor");
            const half = lua.createNumericLiteral(0.5);
            const add = lua.createBinaryExpression(
                params[0] ?? lua.createNilLiteral(),
                half,
                lua.SyntaxKind.AdditionOperator
            );
            return lua.createCallExpression(lua.createTableIndexExpression(math, floor), [add], node);
        }

        case "sign": {
            return transformLuaLibFunction(context, LuaLibFeature.MathSign, node, ...params);
        }

        case "trunc": {
            return transformLuaLibFunction(context, LuaLibFeature.MathTrunc, node, ...params);
        }

        case "abs":
        case "acos":
        case "asin":
        case "atan":
        case "ceil":
        case "cos":
        case "exp":
        case "floor":
        case "log":
        case "max":
        case "min":
        case "random":
        case "sin":
        case "sqrt":
        case "tan": {
            const method = lua.createStringLiteral(expressionName);
            return lua.createCallExpression(lua.createTableIndexExpression(math, method), params, node);
        }

        default:
            context.diagnostics.push(unsupportedProperty(calledMethod.name, "Math", expressionName));
    }
}
