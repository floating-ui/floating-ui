export function getCurrentCSSZoom(element: Element | undefined): number {
  return (element as any)?.currentCSSZoom || 1;
}
