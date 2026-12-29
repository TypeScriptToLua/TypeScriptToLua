import { __TS__MathTrunc } from "./MathTrunc";

// https://tc39.es/ecma262/multipage/indexed-collections.html#sec-array.prototype.fill
export function __TS__ArrayFill<T>(this: T[], value: T, start?: number, end?: number): T[] {
    const len = this.length;
    let relativeStart = __TS__MathTrunc(start ?? 0);
    let relativeEnd = __TS__MathTrunc(end ?? len);

    if (relativeStart !== relativeStart) {
        // NaN counts as 0
        relativeStart = 0;
    } else if (relativeStart < 0) {
        relativeStart = Math.max(len + relativeStart, 0);
    }

    if (relativeEnd < 0) {
        relativeEnd += len;
    } else if (relativeEnd === Infinity) {
        // A finite end past the length extends the array, an infinite one can only mean the full length
        relativeEnd = len;
    }

    for (let i = relativeStart; i < relativeEnd; i++) {
        this[i] = value;
    }

    return this;
}
