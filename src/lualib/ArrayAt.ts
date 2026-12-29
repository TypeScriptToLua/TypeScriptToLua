import { __TS__StringPosition } from "./StringPosition";

// https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.at
// Technically the specs also allow non-numeric types to be passed as index.
// However, TypeScript types the `Array.at` index param as number so we also expect only numbers
// This behaviour also matches the implementation of other Array functions in lualib.
export function __TS__ArrayAt<T>(this: T[], relativeIndex: number): T | undefined {
    const len = this.length;
    // Clamp to one past the length, so an out-of-range index stays out of range
    let index = __TS__StringPosition(relativeIndex, len + 1);
    if (index < 0) index += len;

    if (index >= 0 && index < len) {
        return this[index];
    }

    return undefined;
}
