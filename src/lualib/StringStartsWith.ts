import { __TS__NormalizePosition } from "./NormalizePosition";

export function __TS__StringStartsWith(this: string, searchString: string, position?: number): boolean {
    position = position === undefined ? 0 : __TS__NormalizePosition(position, this.length);
    if (position < 0) position = 0;

    return string.sub(this, position + 1, searchString.length + position) === searchString;
}
