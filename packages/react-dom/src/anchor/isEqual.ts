/**
 * Compares options by value. Nodes and functions are compared by identity, and
 * a missing key equals an `undefined` one.
 */
export function isEqual(a: any, b: any): boolean {
  if (Object.is(a, b)) {
    return true;
  }

  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a.nodeType ||
    b.nodeType
  ) {
    return false;
  }

  // `for...in` includes the getters of a `DOMRect`, unlike `Object.keys`.
  for (const key in a) {
    if (!isEqual(a[key], b[key])) {
      return false;
    }
  }

  for (const key in b) {
    if (!(key in a) && b[key] !== undefined) {
      return false;
    }
  }

  return true;
}
