import { __TS__MathTrunc } from "./MathTrunc";
import { __TS__Number } from "./Number";
import { __TS__NumberIsFinite } from "./NumberIsFinite";

// https://tc39.es/ecma262/multipage/abstract-operations.html#sec-toint32
export function __TS__ToInt32(this: void, value: unknown): number {
    const numberValue = __TS__Number(value);
    if (!__TS__NumberIsFinite(numberValue)) return 0;

    const uint32 = __TS__MathTrunc(numberValue) % 0x100000000;
    return uint32 >= 0x80000000 ? uint32 - 0x100000000 : uint32;
}
