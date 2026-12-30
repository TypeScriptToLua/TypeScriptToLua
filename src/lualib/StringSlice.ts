import { __TS__NormalizePosition } from "./NormalizePosition";

export function __TS__StringSlice(this: string, start?: number, end?: number): string {
    start = start === undefined ? 0 : __TS__NormalizePosition(start, this.length);
    if (end !== undefined) end = __TS__NormalizePosition(end, this.length);

    if (start >= 0) start += 1;
    if (end !== undefined && end < 0) end -= 1;

    return string.sub(this, start, end);
}
