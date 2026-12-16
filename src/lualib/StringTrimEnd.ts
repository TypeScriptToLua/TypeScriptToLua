export function __TS__StringTrimEnd(this: string): string {
    // Walk bytes from the end: Lua patterns match bytes, so NBSP and BOM must be matched as whole
    // UTF-8 sequences, and a `$`-anchored gsub per character would make long padding quadratic
    let i = this.length;
    while (i > 0) {
        const b = string.byte(this, i);
        if (b === 32 || (b >= 9 && b <= 13)) {
            i -= 1;
        } else if (i >= 2 && string.sub(this, i - 1, i) === "\xA0") {
            i -= 2;
        } else if (i >= 3 && string.sub(this, i - 2, i) === "﻿") {
            i -= 3;
        } else {
            break;
        }
    }
    return string.sub(this, 1, i);
}
