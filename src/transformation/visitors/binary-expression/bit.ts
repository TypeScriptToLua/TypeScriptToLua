import * as ts from "typescript";
import { LuaTarget } from "../../../CompilerOptions";
import * as lua from "../../../LuaAST";
import { assertNever } from "../../../utils";
import { TransformationContext } from "../../context";
import { unsupportedForTarget, unsupportedRightShiftOperator } from "../../utils/diagnostics";
import { LuaLibFeature, transformLuaLibFunction } from "../../utils/lualib";

export type BitOperator = ts.ShiftOperator | ts.BitwiseOperator;
export const isBitOperator = (operator: ts.BinaryOperator): operator is BitOperator =>
    operator in bitOperatorToLibOperation;

const bitOperatorToLibOperation: Record<BitOperator, string> = {
    [ts.SyntaxKind.AmpersandToken]: "band",
    [ts.SyntaxKind.BarToken]: "bor",
    [ts.SyntaxKind.CaretToken]: "bxor",
    [ts.SyntaxKind.LessThanLessThanToken]: "lshift",
    [ts.SyntaxKind.GreaterThanGreaterThanToken]: "arshift",
    [ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken]: "rshift",
};

function transformBinaryBitLibOperation(
    node: ts.Node,
    left: lua.Expression,
    right: lua.Expression,
    operator: BitOperator,
    lib: string
): lua.Expression {
    const functionName = bitOperatorToLibOperation[operator];
    return lua.createCallExpression(
        lua.createTableIndexExpression(lua.createIdentifier(lib), lua.createStringLiteral(functionName)),
        [left, right],
        node
    );
}

function transformBitOperatorToLuaOperator(
    context: TransformationContext,
    node: ts.Node,
    operator: BitOperator
): lua.BinaryOperator {
    switch (operator) {
        case ts.SyntaxKind.BarToken:
            return lua.SyntaxKind.BitwiseOrOperator;
        case ts.SyntaxKind.CaretToken:
            return lua.SyntaxKind.BitwiseExclusiveOrOperator;
        case ts.SyntaxKind.AmpersandToken:
            return lua.SyntaxKind.BitwiseAndOperator;
        case ts.SyntaxKind.LessThanLessThanToken:
            return lua.SyntaxKind.BitwiseLeftShiftOperator;
        case ts.SyntaxKind.GreaterThanGreaterThanToken:
            context.diagnostics.push(unsupportedRightShiftOperator(node));
            return lua.SyntaxKind.BitwiseRightShiftOperator;
        case ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken:
            return lua.SyntaxKind.BitwiseRightShiftOperator;
    }
}

// Expressions already known to evaluate to a signed 32-bit integer
const int32Expressions = new WeakSet<lua.Expression>();

function isInt32Literal(expression: lua.Expression): boolean {
    if (lua.isUnaryExpression(expression) && expression.operator === lua.SyntaxKind.NegationOperator) {
        const { operand } = expression;
        return lua.isNumericLiteral(operand) && -operand.value === (-operand.value | 0);
    }

    return lua.isNumericLiteral(expression) && expression.value === (expression.value | 0);
}

// Lua 5.3+ bitwise operators work on 64-bit integers, while JS converts the operands to signed 32-bit integers first.
function transformToInt32(context: TransformationContext, node: ts.Node, expression: lua.Expression): lua.Expression {
    if (int32Expressions.has(expression) || isInt32Literal(expression)) {
        return expression;
    }

    return transformLuaLibFunction(context, LuaLibFeature.ToInt32, node, expression);
}

export function transformBinaryBitOperation(
    context: TransformationContext,
    node: ts.Node,
    left: lua.Expression,
    right: lua.Expression,
    operator: BitOperator
): lua.Expression {
    switch (context.luaTarget) {
        case LuaTarget.Universal:
        case LuaTarget.Lua50:
        case LuaTarget.Lua51:
            context.diagnostics.push(unsupportedForTarget(node, "Bitwise operations", context.luaTarget));
            return transformBinaryBitLibOperation(node, left, right, operator, "bit");

        case LuaTarget.LuaJIT:
            return transformBinaryBitLibOperation(node, left, right, operator, "bit");

        case LuaTarget.Lua52:
            return transformBinaryBitLibOperation(node, left, right, operator, "bit32");
        default:
            // Lua 5.3+ `>>` is arithmetic (sign-extending), but TS `>>>` is logical (zero-fill).
            // Emit `(left & 0xFFFFFFFF) >> right` to convert to unsigned 32-bit first.
            if (operator === ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken) {
                const mask = lua.createBinaryExpression(
                    left,
                    lua.createNumericLiteral(0xffffffff, node),
                    lua.SyntaxKind.BitwiseAndOperator,
                    node
                );
                return lua.createBinaryExpression(
                    lua.createParenthesizedExpression(mask, node),
                    right,
                    lua.SyntaxKind.BitwiseRightShiftOperator,
                    node
                );
            }
            const luaOperator = transformBitOperatorToLuaOperator(context, node, operator);
            if (
                operator === ts.SyntaxKind.AmpersandToken ||
                operator === ts.SyntaxKind.BarToken ||
                operator === ts.SyntaxKind.CaretToken
            ) {
                left = transformToInt32(context, node, left);
                right = transformToInt32(context, node, right);
                const result = lua.createBinaryExpression(left, right, luaOperator, node);
                int32Expressions.add(result);
                return result;
            }
            return lua.createBinaryExpression(left, right, luaOperator, node);
    }
}

function transformUnaryBitLibOperation(
    node: ts.Node,
    expression: lua.Expression,
    operator: lua.UnaryBitwiseOperator,
    lib: string
): lua.Expression {
    let bitFunction: string;
    switch (operator) {
        case lua.SyntaxKind.BitwiseNotOperator:
            bitFunction = "bnot";
            break;
        default:
            assertNever(operator);
    }

    return lua.createCallExpression(
        lua.createTableIndexExpression(lua.createIdentifier(lib), lua.createStringLiteral(bitFunction)),
        [expression],
        node
    );
}

export function transformUnaryBitOperation(
    context: TransformationContext,
    node: ts.Node,
    expression: lua.Expression,
    operator: lua.UnaryBitwiseOperator
): lua.Expression {
    switch (context.luaTarget) {
        case LuaTarget.Universal:
        case LuaTarget.Lua50:
        case LuaTarget.Lua51:
            context.diagnostics.push(unsupportedForTarget(node, "Bitwise operations", context.luaTarget));
            return transformUnaryBitLibOperation(node, expression, operator, "bit");

        case LuaTarget.LuaJIT:
            return transformUnaryBitLibOperation(node, expression, operator, "bit");

        case LuaTarget.Lua52:
            return transformUnaryBitLibOperation(node, expression, operator, "bit32");

        default: {
            const operand = transformToInt32(context, node, expression);
            const result = lua.createUnaryExpression(operand, operator, node);
            int32Expressions.add(result);
            return result;
        }
    }
}
