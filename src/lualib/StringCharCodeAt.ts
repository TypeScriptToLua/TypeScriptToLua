import { __TS__NormalizePosition } from "./NormalizePosition";

export function __TS__StringCharCodeAt(this: string, index: number): number {
    index = __TS__NormalizePosition(index, this.length);
    if (index < 0) return NaN;
    return string.byte(this, index + 1) ?? NaN;
}
