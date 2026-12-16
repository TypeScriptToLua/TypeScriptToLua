import { __TS__StringTrimEnd } from "./StringTrimEnd";
import { __TS__StringTrimStart } from "./StringTrimStart";

export function __TS__StringTrim(this: string): string {
    return __TS__StringTrimEnd.call(__TS__StringTrimStart.call(this));
}
