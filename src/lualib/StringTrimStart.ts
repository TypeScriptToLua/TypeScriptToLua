export function __TS__StringTrimStart(this: string): string {
    // Lua patterns match bytes, so NBSP and BOM must be matched as whole UTF-8 sequences, not inside a [] set
    let [result] = string.gsub(this, "^%s+", "");
    [result] = string.gsub(result, "^\xA0", "");
    [result] = string.gsub(result, "^\uFEFF", "");
    if (result === this) return result;
    // Tail call, so many NBSPs or BOMs in a row do not grow the stack
    return __TS__StringTrimStart.call(result);
}
