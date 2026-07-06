/**
 * Checks if two values (including objects and arrays) are deeply equal.
 * Performs a recursive comparison of properties and elements.
 *
 * Special-cased built-ins (compared by value, not by enumerable keys, which they
 * don't expose): `Date` (by timestamp), `RegExp` (by source + flags), `Map` and
 * `Set` (by size and contents). `NaN` is treated as equal to itself.
 *
 * @param objA The first value to compare.
 * @param objB The second value to compare.
 * @returns true if the values are deeply equal, false otherwise.
 * @example
 * ```ts
 * deepEqual({ a: [1, 2], d: new Date(0) }, { a: [1, 2], d: new Date(0) }); // true
 * deepEqual(new Set([1, 2]), new Set([2, 1])); // true (order-insensitive)
 * deepEqual(NaN, NaN); // true
 * deepEqual({ a: 1 }, { a: 2 }); // false
 * ```
 */
const deepEqual = (objA: unknown, objB: unknown): boolean => {
  // 1. Strict equality check (reference and primitives).
  // Covers identical references and equal primitives in one shot.
  if (objA === objB) {
    return true;
  }

  // 2. NaN is the only value not equal to itself under ===; treat NaN === NaN as equal.
  if (typeof objA === 'number' && typeof objB === 'number') {
    return Number.isNaN(objA) && Number.isNaN(objB);
  }

  // 3. Beyond this point both must be non-null objects, otherwise (they failed ===)
  // they cannot be equal. This covers primitives, null and undefined.
  if (objA === null || typeof objA !== 'object' || objB === null || typeof objB !== 'object') {
    return false;
  }

  // 4. Date: compare by timestamp. Object.keys(new Date()) is [], so the generic
  // key comparison below would wrongly call two different Dates equal.
  if (objA instanceof Date || objB instanceof Date) {
    return objA instanceof Date && objB instanceof Date && objA.getTime() === objB.getTime();
  }

  // 5. RegExp: compare by source and flags (also key-less under Object.keys).
  if (objA instanceof RegExp || objB instanceof RegExp) {
    return (
      objA instanceof RegExp &&
      objB instanceof RegExp &&
      objA.source === objB.source &&
      objA.flags === objB.flags
    );
  }

  // 6. Map: same size and each key maps to a deeply-equal value. Primitive keys
  // use the O(1) has/get fast path; object keys (where SameValueZero only matches
  // by reference) fall back to a deep-equal search over B's remaining entries.
  if (objA instanceof Map || objB instanceof Map) {
    if (!(objA instanceof Map) || !(objB instanceof Map) || objA.size !== objB.size) {
      return false;
    }
    const usedKeysB = new Set<unknown>();
    for (const [keyA, valueA] of objA) {
      if (objB.has(keyA) && !usedKeysB.has(keyA)) {
        if (!deepEqual(valueA, objB.get(keyA))) {
          return false;
        }
        usedKeysB.add(keyA);
        continue;
      }
      let matched = false;
      for (const [keyB, valueB] of objB) {
        if (!usedKeysB.has(keyB) && deepEqual(keyA, keyB) && deepEqual(valueA, valueB)) {
          usedKeysB.add(keyB);
          matched = true;
          break;
        }
      }
      if (!matched) {
        return false;
      }
    }
    return true;
  }

  // 7. Set: same size and every member of A has a deep-equal match in B. Primitive
  // members use the O(1) has fast path; object members fall back to a deep-equal
  // search over B's unconsumed members.
  if (objA instanceof Set || objB instanceof Set) {
    if (!(objA instanceof Set) || !(objB instanceof Set) || objA.size !== objB.size) {
      return false;
    }
    const usedB = new Set<unknown>();
    for (const valueA of objA) {
      if (objB.has(valueA) && !usedB.has(valueA)) {
        usedB.add(valueA);
        continue;
      }
      let matched = false;
      for (const valueB of objB) {
        if (!usedB.has(valueB) && deepEqual(valueA, valueB)) {
          usedB.add(valueB);
          matched = true;
          break;
        }
      }
      if (!matched) {
        return false;
      }
    }
    return true;
  }

  // 8. Arrays: same length, elementwise deep-equal.
  const isArrayA = Array.isArray(objA);
  const isArrayB = Array.isArray(objB);

  if (isArrayA && isArrayB) {
    if (objA.length !== objB.length) {
      return false;
    }
    for (let i = 0; i < objA.length; i++) {
      if (!deepEqual(objA[i], objB[i])) {
        return false;
      }
    }
    return true;
  }

  // 9. One is an array and the other is a plain object: not equal.
  if (isArrayA !== isArrayB) {
    return false;
  }

  // 10. Plain objects: compare own enumerable keys.
  const recordA = objA as Record<string, unknown>;
  const recordB = objB as Record<string, unknown>;
  const keysA = Object.keys(recordA);
  const keysB = Object.keys(recordB);

  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    // Use Object.prototype.hasOwnProperty.call for safety against prototype pollution.
    if (!Object.prototype.hasOwnProperty.call(recordB, key)) {
      return false;
    }
    if (!deepEqual(recordA[key], recordB[key])) {
      return false;
    }
  }

  return true;
};

export default deepEqual;
