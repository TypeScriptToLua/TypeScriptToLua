import * as ts from "typescript";
import * as lua from "../../../../LuaAST";
import { TransformationContext } from "../../../context";
import { createSelfIdentifier } from "../../../utils/lua-ast";
import { performHoisting, ScopeType } from "../../../utils/scope";
import { transformFunctionBodyHeader, transformParameters } from "../../function";
import { transformIdentifier } from "../../identifier";
import { transformClassInstanceFields } from "./fields";

export function createPrototypeName(className: lua.Identifier): lua.TableIndexExpression {
    return lua.createTableIndexExpression(lua.cloneIdentifier(className), lua.createStringLiteral("prototype"));
}

export function createConstructorName(className: lua.Identifier): lua.TableIndexExpression {
    return lua.createTableIndexExpression(createPrototypeName(className), lua.createStringLiteral("____constructor"));
}

function isSuperCallStatement(statement: ts.Statement): boolean {
    return (
        ts.isExpressionStatement(statement) &&
        ts.isCallExpression(statement.expression) &&
        statement.expression.expression.kind === ts.SyntaxKind.SuperKeyword
    );
}

export function transformConstructorDeclaration(
    context: TransformationContext,
    statement: ts.ConstructorDeclaration,
    className: lua.Identifier,
    instanceFields: ts.PropertyDeclaration[],
    classDeclaration: ts.ClassLikeDeclaration
): lua.Statement | undefined {
    // Don't transform methods without body (overload declarations)
    if (!statement.body) {
        return undefined;
    }

    // Transform body
    const scope = context.pushScope(ScopeType.Function, statement);

    // Fields are initialized right after the super call. Split the body there before transforming it, because one
    // TypeScript statement does not always result in exactly one Lua statement.
    const superIndex = statement.body.statements.findIndex(isSuperCallStatement);
    const bodyUntilSuper = context.transformStatements(statement.body.statements.slice(0, superIndex + 1));
    const bodyAfterSuper = context.transformStatements(statement.body.statements.slice(superIndex + 1));

    const [params, dotsLiteral, restParamName] = transformParameters(
        context,
        statement.parameters,
        createSelfIdentifier()
    );

    // Make sure default parameters are assigned before fields are initialized
    const header = transformFunctionBodyHeader(context, scope, statement.parameters, restParamName);

    // Check for field declarations in constructor
    const constructorFieldsDeclarations = statement.parameters.filter(p => p.modifiers !== undefined);

    // Add in instance field declarations
    const fieldInitializers: lua.Statement[] = [];
    for (const declaration of constructorFieldsDeclarations) {
        if (ts.isIdentifier(declaration.name)) {
            // self.declarationName = declarationName
            const assignment = lua.createAssignmentStatement(
                lua.createTableIndexExpression(createSelfIdentifier(), lua.createStringLiteral(declaration.name.text)),
                transformIdentifier(context, declaration.name)
            );
            fieldInitializers.push(assignment);
        }
        // else { TypeScript error: A parameter property may not be declared using a binding pattern }
    }

    fieldInitializers.push(...transformClassInstanceFields(context, instanceFields));

    const body = performHoisting(context, [...bodyUntilSuper, ...fieldInitializers, ...bodyAfterSuper]);

    const block = lua.createBlock([...header, ...body]);

    const constructorWasGenerated = statement.pos === -1;

    context.popScope();

    return lua.createAssignmentStatement(
        createConstructorName(className),
        lua.createFunctionExpression(block, params, dotsLiteral, lua.NodeFlags.Declaration),
        constructorWasGenerated ? classDeclaration : statement
    );
}
