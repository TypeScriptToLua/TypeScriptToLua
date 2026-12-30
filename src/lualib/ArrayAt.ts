import { __TS__NormalizePosition } from "./NormalizePosition";

// https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.at
// Technically the specs also allow non-numeric types to be passed as index.
// However, TypeScript types the `Array.at` index param as number so we also expect only numbers
// This behaviour also matches the implementation of other Array functions in lualib.
export function __TS__ArrayAt<T>(this: T[], relativeIndex: number): T | undefined {
    const len = this.length;
    // Unlike slice, an out-of-range index is not clamped into the array: it gives undefined.
    // So clamp to one past the length, to keep it out of range.
    let index = __TS__NormalizePosition(relativeIndex, len + 1);
    if (index < 0) index += len;

    if (index >= 0 && index < len) {
        return this[index];
    }

    return undefined;
}
