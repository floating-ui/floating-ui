export function getCurrentCSSZoom(element: Element): number {
  return (element as any).currentCSSZoom || 1;
}

// CSS zoom of `floating` relative to `offsetParent`. A `zoom` inherited from an
// ancestor (including the offset parent) leaves the ratio at 1; only a `zoom`
// applied to the floating element itself, below the offset parent, changes it.
export function getRelativeCSSZoom(
  floating: Element,
  offsetParent: Element,
): number {
  const ratio = getCurrentCSSZoom(floating) / getCurrentCSSZoom(offsetParent);
  return ratio && Number.isFinite(ratio) ? ratio : 1;
}
