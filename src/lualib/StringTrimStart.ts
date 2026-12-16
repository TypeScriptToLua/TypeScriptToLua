export function __TS__StringTrimStart(this: string): string {
    // Walk bytes from the start: Lua patterns match bytes, so NBSP and BOM must be matched as whole
    // UTF-8 sequences, and a `^`-anchored gsub per character would make long padding quadratic
    const length = this.length;
    let i = 1;
    while (i <= length) {
        const b = string.byte(this, i);
        if (b === 32 || (b >= 9 && b <= 13)) {
            i += 1;
        } else if (string.sub(this, i, i + 1) === "\xA0") {
            i += 2;
        } else if (string.sub(this, i, i + 2) === "﻿") {
            i += 3;
        } else {
            break;
        }
    }
    return string.sub(this, i);
}
