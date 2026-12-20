export interface LuaRequire {
    from: number;
    to: number;
    requirePath: string;
}

export function findLuaRequires(lua: string): LuaRequire[] {
    return findRequire(lua, 0);
}

function findRequire(lua: string, offset: number): LuaRequire[] {
    const result = [];

    while (offset < lua.length) {
        const c = lua[offset];
        if (
            c === "r" &&
            (offset === 0 ||
                isWhitespace(lua[offset - 1]) ||
                lua[offset - 1] === "]" ||
                lua[offset - 1] === "(" ||
                lua[offset - 1] === "[")
        ) {
            const m = matchRequire(lua, offset);
            if (m.matched) {
                offset = m.match.to + 1;
                result.push(m.match);
            } else {
                offset = m.end;
            }
        } else if (c === '"' || c === "'") {
            offset = readString(lua, offset, c).offset; // Skip string and surrounding quotes
        } else if (c === "[") {
            // Skip Lua long-bracket literals ([[...]], [=[...]=], …) so that
            // require() text inside them is not treated as a real dependency (#1508).
            offset = skipLongBracket(lua, offset) ?? offset + 1;
        } else if (c === "-" && offset + 1 < lua.length && lua[offset + 1] === "-") {
            offset = skipComment(lua, offset);
        } else {
            offset++;
        }
    }

    return result;
}

type MatchResult<T> = { matched: true; match: T } | { matched: false; end: number };

function matchRequire(lua: string, offset: number): MatchResult<LuaRequire> {
    const start = offset;
    for (const c of "require") {
        if (offset > lua.length) {
            return { matched: false, end: offset };
        }

        if (lua[offset] !== c) {
            return { matched: false, end: offset };
        }
        offset++;
    }

    offset = skipWhitespace(lua, offset);

    let hasParentheses = false;

    if (offset > lua.length) {
        return { matched: false, end: offset };
    } else {
        if (lua[offset] === "(") {
            hasParentheses = true;
            offset++;
            offset = skipWhitespace(lua, offset);
        } else if (lua[offset] === '"' || lua[offset] === "'") {
            // require without parentheses
        } else {
            // otherwise fail match
            return { matched: false, end: offset };
        }
    }

    if (offset > lua.length || (lua[offset] !== '"' && lua[offset] !== "'")) {
        return { matched: false, end: offset };
    }

    const { value: requireString, offset: offsetAfterString } = readString(lua, offset, lua[offset]);
    offset = offsetAfterString; // Skip string and surrounding quotes

    if (hasParentheses) {
        offset = skipWhitespace(lua, offset);

        if (offset > lua.length || lua[offset] !== ")") {
            return { matched: false, end: offset };
        }

        offset++;
    }

    return { matched: true, match: { from: start, to: offset - 1, requirePath: requireString } };
}

function readString(lua: string, offset: number, delimiter: string): { value: string; offset: number } {
    expect(lua, offset, delimiter);
    offset++;

    let start = offset;
    let result = "";

    let escaped = false;
    while (offset < lua.length && (lua[offset] !== delimiter || escaped)) {
        if (lua[offset] === "\\" && !escaped) {
            escaped = true;
        } else {
            if (lua[offset] === delimiter) {
                result += lua.slice(start, offset - 1);
                start = offset;
            }
            escaped = false;
        }

        offset++;
    }

    if (offset < lua.length) {
        expect(lua, offset, delimiter);
    }

    result += lua.slice(start, offset);
    return { value: result, offset: offset + 1 };
}

function skipWhitespace(lua: string, offset: number): number {
    while (offset < lua.length && isWhitespace(lua[offset])) {
        offset++;
    }
    return offset;
}

function isWhitespace(c: string): boolean {
    return c === " " || c === "\t" || c === "\r" || c === "\n";
}

function skipComment(lua: string, offset: number): number {
    expect(lua, offset, "-");
    expect(lua, offset + 1, "-");
    offset += 2;

    // Long comments use the same bracket form as long strings: --[[…]], --[=[…]=], …
    const longEnd = skipLongBracket(lua, offset);
    if (longEnd !== undefined) {
        return longEnd;
    }
    return skipSingleLineComment(lua, offset);
}

/**
 * If `lua` at `offset` starts a long bracket opener (`[=*[`), skip to just past
 * the matching closer and return that offset. Otherwise return undefined.
 */
function skipLongBracket(lua: string, offset: number): number | undefined {
    if (lua[offset] !== "[") {
        return undefined;
    }

    let i = offset + 1;
    while (i < lua.length && lua[i] === "=") {
        i++;
    }
    if (i >= lua.length || lua[i] !== "[") {
        return undefined;
    }

    const equals = i - (offset + 1);
    const closer = "]" + "=".repeat(equals) + "]";
    const closeAt = lua.indexOf(closer, i + 1);
    if (closeAt === -1) {
        return lua.length;
    }
    return closeAt + closer.length;
}

function skipSingleLineComment(lua: string, offset: number): number {
    while (offset < lua.length && lua[offset] !== "\n") {
        offset++;
    }
    return offset + 1;
}

function expect(lua: string, offset: number, char: string) {
    if (lua[offset] !== char) {
        throw new Error(`Expected ${char} at position ${offset} but found ${lua[offset]}`);
    }
}
