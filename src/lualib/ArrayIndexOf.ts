import { __TS__NormalizePosition } from "./NormalizePosition";

export function __TS__ArrayIndexOf<T>(this: T[], searchElement: T, fromIndex?: number): number {
    const len = this.length;
    let k = fromIndex === undefined ? 0 : __TS__NormalizePosition(fromIndex, len);
    if (k < 0) k += len;

    for (const i of $range(k + 1, len)) {
        if (this[i - 1] === searchElement) {
            return i - 1;
        }
    }

    return -1;
}
