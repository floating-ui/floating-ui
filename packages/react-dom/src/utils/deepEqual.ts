// Middleware dependencies can contain arbitrary data, including objects with a
// `nodeType` or an `ownerDocument`, so don't look up the DOM realm.
function isElement(value: any) {
  return value.nodeType === 1 && !!value.getBoundingClientRect;
}

// A `DOMRect` (e.g. a `boundary` from `getBoundingClientRect()`) exposes its
// geometry through prototype getters, so it has no own enumerable keys for
// the comparison below to see.
function isRect(value: any) {
  return (
    typeof value.x === 'number' &&
    typeof value.y === 'number' &&
    typeof value.width === 'number' &&
    typeof value.height === 'number'
  );
}

// Fork of `fast-deep-equal` that only does the comparisons we need, compares
// functions by source, and compares elements by identity: React stores cyclic
// fibers on them, so they can't be traversed.
export function deepEqual(a: any, b: any): boolean {
  if (a === b || (a !== a && b !== b)) {
    return true;
  }

  if (!a || !b || typeof a !== typeof b) {
    return false;
  }

  if (typeof a === 'function') {
    return a.toString() === b.toString();
  }

  if (typeof a !== 'object' || isElement(a) || isElement(b)) {
    return false;
  }

  // An empty array and an empty object have the same keys.
  if ((Array.isArray(a) || Array.isArray(b)) && a.length !== b.length) {
    return false;
  }

  if (
    isRect(a) &&
    isRect(b) &&
    (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height)
  ) {
    return false;
  }

  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(b, key) &&
        ((key === '_owner' && a.$$typeof) || deepEqual(a[key], b[key])),
    )
  );
}
