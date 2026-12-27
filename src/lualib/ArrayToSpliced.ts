export function __TS__ArrayToSpliced<T>(this: T[], ...args: [start: number, deleteCount: number, ...items: T[]]): T[] {
    const copy = [...this];
    // splice depends on how many arguments it gets, so pass them on unchanged
    copy.splice(...args);
    return copy;
}
