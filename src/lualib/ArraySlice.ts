import { __TS__NormalizePosition } from "./NormalizePosition";

// https://www.ecma-international.org/ecma-262/9.0/index.html#sec-array.prototype.slice
export function __TS__ArraySlice<T>(this: T[], first?: number, last?: number): T[] {
    const len = this.length;

    first = first === undefined ? 0 : __TS__NormalizePosition(first, len);
    if (first < 0) first += len;

    last = last === undefined ? len : __TS__NormalizePosition(last, len);
    if (last < 0) last += len;

    const out = [];

    first++;
    last++;
    let n = 1;
    while (first < last) {
        out[n - 1] = this[first - 1];
        first++;
        n++;
    }
    return out;
}
