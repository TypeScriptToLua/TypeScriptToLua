import * as ts from "typescript";
import { TransformationContext } from "../context";
import { LuaLibFeature, importLuaLibFeature } from "../utils/lualib";

export function usingTransformer(context: TransformationContext): ts.TransformerFactory<ts.SourceFile> {
    return ctx => sourceFile => {
        function visit(node: ts.Node): ts.Node {
            if (ts.isBlock(node) || ts.isSourceFile(node)) {
                const [hasUsings, newStatements] = transformBlockWithUsing(
                    context,
                    ctx,
                    node.statements,
                    ts.isFunctionLike(ts.getOriginalNode(node).parent)
                );
                if (hasUsings) {
                    // Recurse visitor into updated block to find further usings
                    const updatedBlock = ts.isBlock(node)
                        ? ts.factory.updateBlock(node, newStatements)
                        : ts.factory.updateSourceFile(node, newStatements);
                    const result = ts.visitEachChild(updatedBlock, visit, ctx);

                    // Set all the synthetic node parents to something that makes sense
                    const parent: ts.Node[] = [updatedBlock];
                    function setParent(node2: ts.Node): ts.Node {
                        // Original nodes keep their parent, the checker cannot resolve them through the unbound callback
                        if (node2.parent === undefined) {
                            ts.setParent(node2, parent[parent.length - 1]);
                        }
                        parent.push(node2);
                        ts.visitEachChild(node2, setParent, ctx);
                        parent.pop();
                        return node2;
                    }
                    ts.visitEachChild(updatedBlock, setParent, ctx);
                    ts.setParent(updatedBlock, node.parent);

                    return result;
                }
            }
            return ts.visitEachChild(node, visit, ctx);
        }
        const transformedSourceFile = ts.visitEachChild(sourceFile, visit, ctx);
        return visit(transformedSourceFile) as ts.SourceFile;
    };
}

function isUsingDeclarationList(node: ts.Node): node is ts.VariableStatement {
    return ts.isVariableStatement(node) && (node.declarationList.flags & ts.NodeFlags.Using) !== 0;
}

interface Jumps {
    break?: boolean;
    continue?: boolean;
    return?: boolean;
}

// The callback cannot jump out of the block it was taken from, so let it return the jump instead
function wrapJumps(ctx: ts.TransformationContext, statements: ts.Statement[]): [ts.Statement[], Jumps] {
    const jumps: Jumps = {};

    function createJump(type: keyof Jumps, value?: ts.Expression) {
        jumps[type] = true;
        const properties = [ts.factory.createPropertyAssignment("type", ts.factory.createStringLiteral(type))];
        if (value) {
            properties.push(ts.factory.createPropertyAssignment("value", value));
        }
        return ts.factory.createReturnStatement(ts.factory.createObjectLiteralExpression(properties));
    }

    const visit =
        (canBreak: boolean, canContinue: boolean) =>
        (node: ts.Node): ts.Node => {
            if (ts.isFunctionLike(node)) return node;
            if (ts.isReturnStatement(node)) return createJump("return", node.expression);
            if (ts.isBreakStatement(node)) return canBreak ? createJump("break") : node;
            if (ts.isContinueStatement(node)) return canContinue ? createJump("continue") : node;

            const isLoop = ts.isIterationStatement(node, false);
            return ts.visitEachChild(
                node,
                visit(canBreak && !isLoop && !ts.isSwitchStatement(node), canContinue && !isLoop),
                ctx
            );
        };

    return [statements.map(s => visit(true, true)(s) as ts.Statement), jumps];
}

function createJumpStatements(call: ts.Expression, jumps: Jumps): ts.Statement[] {
    if (!jumps.break && !jumps.continue && !jumps.return) {
        return [ts.factory.createExpressionStatement(call)];
    }

    const jump = ts.factory.createIdentifier("____jump");
    const createIf = (type: keyof Jumps, statement: ts.Statement) =>
        ts.factory.createIfStatement(
            ts.factory.createStrictEquality(
                ts.factory.createPropertyAccessChain(
                    jump,
                    ts.factory.createToken(ts.SyntaxKind.QuestionDotToken),
                    "type"
                ),
                ts.factory.createStringLiteral(type)
            ),
            ts.factory.createBlock([statement])
        );

    const statements: ts.Statement[] = [
        ts.factory.createVariableStatement(
            undefined,
            ts.factory.createVariableDeclarationList(
                [ts.factory.createVariableDeclaration(jump, undefined, undefined, call)],
                ts.NodeFlags.Const
            )
        ),
    ];
    if (jumps.break) statements.push(createIf("break", ts.factory.createBreakStatement()));
    if (jumps.continue) statements.push(createIf("continue", ts.factory.createContinueStatement()));
    if (jumps.return) {
        const value = ts.factory.createPropertyAccessExpression(jump, "value");
        statements.push(createIf("return", ts.factory.createReturnStatement(value)));
    }
    return statements;
}

function transformBlockWithUsing(
    context: TransformationContext,
    ctx: ts.TransformationContext,
    statements: readonly ts.Statement[],
    isFunctionBody: boolean
): [true, ts.Statement[]] | [false] {
    const newStatements: ts.Statement[] = [];

    for (let i = 0; i < statements.length; i++) {
        const statement = statements[i];
        if (isUsingDeclarationList(statement)) {
            const isAwaitUsing = (statement.declarationList.flags & ts.NodeFlags.AwaitContext) !== 0;

            if (isAwaitUsing) {
                importLuaLibFeature(context, LuaLibFeature.UsingAsync);
            } else {
                importLuaLibFeature(context, LuaLibFeature.Using);
            }

            // Make declared using variables callback function parameters
            const variableNames = statement.declarationList.declarations.map(d =>
                ts.factory.createParameterDeclaration(undefined, undefined, d.name)
            );
            // Add this: void as first parameter
            variableNames.unshift(createThisVoidParameter(context.checker));

            // Put all following statements in the callback body
            const [followingStatements, jumps] = isFunctionBody
                ? [statements.slice(i + 1), {}]
                : wrapJumps(ctx, statements.slice(i + 1));
            const [followingHasUsings, replacedFollowingStatements] = transformBlockWithUsing(
                context,
                ctx,
                followingStatements,
                true
            );
            const callbackBody = ts.factory.createBlock(
                followingHasUsings ? replacedFollowingStatements : followingStatements
            );

            const callback = ts.factory.createFunctionExpression(
                // Put async keyword in front of callback when we are in an async using
                isAwaitUsing ? [ts.factory.createModifier(ts.SyntaxKind.AsyncKeyword)] : undefined,
                undefined,
                undefined,
                undefined,
                variableNames,
                ts.factory.createKeywordTypeNode(ts.SyntaxKind.AnyKeyword), // Required for TS to not freak out trying to infer the type of synthetic nodes
                callbackBody
            );

            // Replace using variable list with call to lualib function with callback and followed by all variable initializers
            const functionIdentifier = ts.factory.createIdentifier(isAwaitUsing ? "__TS__UsingAsync" : "__TS__Using");
            let call: ts.Expression = ts.factory.createCallExpression(
                functionIdentifier,
                [],
                [
                    callback,
                    ...statement.declarationList.declarations.map(
                        d => d.initializer ?? ts.factory.createIdentifier("unidentified")
                    ),
                ]
            );

            // If this is an 'await using ...', add an await statement here
            if (isAwaitUsing) {
                call = ts.factory.createAwaitExpression(call);
            }

            if (isFunctionBody) {
                newStatements.push(ts.factory.createReturnStatement(call));
            } else {
                newStatements.push(...createJumpStatements(call, jumps));
            }

            return [true, newStatements];
        } else {
            newStatements.push(statement);
        }
    }
    return [false];
}

function createThisVoidParameter(checker: ts.TypeChecker) {
    const voidType = checker.typeToTypeNode(checker.getVoidType(), undefined, undefined);
    return ts.factory.createParameterDeclaration(
        undefined,
        undefined,
        ts.factory.createIdentifier("this"),
        undefined,
        voidType
    );
}
