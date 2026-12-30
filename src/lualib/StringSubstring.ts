import { __TS__NormalizePosition } from "./NormalizePosition";

export function __TS__StringSubstring(this: string, start: number, end?: number): string {
    start = __TS__NormalizePosition(start, this.length);
    if (end !== undefined) end = __TS__NormalizePosition(end, this.length);

    if (end !== undefined && start > end) {
        [start, end] = [end, start];
    }

    if (start >= 0) {
        start += 1;
    } else {
        start = 1;
    }

    if (end !== undefined && end < 0) end = 0;

    return string.sub(this, start, end);
}
