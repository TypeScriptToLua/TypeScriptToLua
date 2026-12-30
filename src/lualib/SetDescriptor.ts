import { __TS__CloneDescriptor } from "./CloneDescriptor";
import { __TS__DescriptorGet } from "./DescriptorGet";
import { __TS__DescriptorSet } from "./DescriptorSet";

const getmetatable = _G.getmetatable;

function descriptorIndex(this: any, key: string): void {
    return __TS__DescriptorGet.call(this, getmetatable(this), key);
}

function descriptorNewIndex(this: any, key: string, value: any): void {
    return __TS__DescriptorSet.call(this, getmetatable(this), key, value);
}

// It's also used directly in class transform to add descriptors to the prototype
export function __TS__SetDescriptor(
    this: void,
    target: any,
    key: any,
    desc: PropertyDescriptor,
    isPrototype = false
): void {
    let metatable = isPrototype ? target : getmetatable(target);
    if (!metatable) {
        metatable = {};
        setmetatable(target, metatable);
    }

    // When setting a descriptor on an instance (not a prototype), ensure it has
    // its own metatable so descriptors are not shared across instances.
    // See: https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1625
    if (!isPrototype && !rawget(metatable, "_isOwnDescriptorMetatable")) {
        const instanceMetatable: any = {};
        instanceMetatable._isOwnDescriptorMetatable = true;
        setmetatable(instanceMetatable, metatable);
        setmetatable(target, instanceMetatable);
        metatable = instanceMetatable;

        // Instances of a class index its prototype without calling metamethods on the prototype's own metatable,
        // so the prototype has to look up descriptors for them.
        // See: https://github.com/TypeScriptToLua/TypeScriptToLua/issues/1194
        if (rawget(target, "__index") === target) {
            target.__index = descriptorIndex;
            target.__newindex = descriptorNewIndex;
        }
    }

    const value = rawget(target, key);
    if (value !== undefined) rawset(target, key, undefined);

    if (!rawget(metatable, "_descriptors")) metatable._descriptors = {};
    metatable._descriptors[key] = __TS__CloneDescriptor(desc);
    metatable.__index = descriptorIndex;
    metatable.__newindex = descriptorNewIndex;
}
