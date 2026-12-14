import { __TS__CountVarargs } from "./CountVarargs";

// https://tc39.github.io/ecma262/#sec-object.assign
export function __TS__ObjectAssign<T extends object>(this: void, target: T, ...sources: T[]): T {
    // # is unreliable on {...} when it has nils (undefined/null sources), so count with select("#", ...)
    const n = __TS__CountVarargs(...sources);
    for (const i of $range(1, n)) {
        const source = sources[i - 1];
        if (type(source) === "table") {
            for (const key in source) {
                target[key] = source[key];
            }
        }
    }

    return target;
}
