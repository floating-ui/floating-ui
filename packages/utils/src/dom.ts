type OverflowAncestors = Array<Element | Window | VisualViewport>;

// Checks both realms: an <iframe>'s nodes are instances of its own globals,
// except for nodes moved into it from the parent document.
function isInstance(value: any, name: 'Node' | 'Element' | 'HTMLElement') {
  return (
    typeof window !== 'undefined' &&
    (value instanceof window[name] || value instanceof getWindow(value)[name])
  );
}

export function getNodeName(node: Node | Window): string {
  // Mocked nodes in testing environments may not be instances of Node. By
  // returning `#document` an infinite loop won't occur.
  // https://github.com/floating-ui/floating-ui/issues/2317
  return isNode(node) ? (node.nodeName || '').toLowerCase() : '#document';
}

export function getWindow(node: any): typeof window {
  return node?.ownerDocument?.defaultView || window;
}

export function getDocumentElement(node: Node | Window): HTMLElement {
  // An element with `id="ownerDocument"` is exposed as a property of its window,
  // so check which one it is first.
  return (
    (isNode(node) ? node.ownerDocument : node.document) || window.document
  )?.documentElement;
}

export function isNode(value: unknown): value is Node {
  if (isInstance(value, 'Node')) {
    return true;
  }

  // An adopted node can retain a prototype from a third window. Use a
  // native Node method to distinguish it from a node-like mock.
  if (
    typeof window !== 'undefined' &&
    typeof (value as Node | null)?.nodeType === 'number'
  ) {
    try {
      return window.Node.prototype.isSameNode.call(value, value as Node);
    } catch (_e) {
      // Not a native Node.
    }
  }

  return false;
}

export function isElement(value: unknown): value is Element {
  return (
    isInstance(value, 'Element') || (isNode(value) && value.nodeType === 1)
  );
}

export function isHTMLElement(value: unknown): value is HTMLElement {
  return (
    isInstance(value, 'HTMLElement') ||
    (isElement(value) && value.namespaceURI === 'http://www.w3.org/1999/xhtml')
  );
}

export function isShadowRoot(value: unknown): value is ShadowRoot {
  return !!getShadowHost(value);
}

function getShadowHost(node: any): Element | undefined | false {
  if (
    node?.nodeType !== 11 ||
    typeof window === 'undefined' ||
    !window.ShadowRoot ||
    !node.host
  ) {
    return false;
  }

  if (node instanceof window.ShadowRoot) {
    return node.host;
  }

  // A DocumentFragment can have a custom host property. Check the native
  // getter for shadow roots from other windows.
  try {
    return Object.getOwnPropertyDescriptor(
      window.ShadowRoot.prototype,
      'host',
    )?.get?.call(node);
  } catch (_e) {
    return false;
  }
}

export function isOverflowElement(element: Element): boolean {
  return isOverflowStyle(getComputedStyle(element));
}

/** `isOverflowElement`, for when the styles have already been computed. */
export function isOverflowStyle({
  overflow,
  overflowX,
  overflowY,
  display,
}: CSSStyleDeclaration): boolean {
  return (
    /auto|scroll|overlay|hidden|clip/.test(overflow + overflowY + overflowX) &&
    !/^(inline|contents)$/.test(display)
  );
}

export function isTableElement(element: Element): boolean {
  return /^(table|td|th)$/.test(getNodeName(element));
}

let supportsTopLayerSelector = true;

export function isTopLayer(element: Element): boolean {
  // `:is()` takes a forgiving selector list, so a selector the browser doesn't
  // support is ignored rather than discarding the other one.
  try {
    return (
      supportsTopLayerSelector && element.matches(':is(:popover-open,:modal)')
    );
  } catch (error: any) {
    // Don't throw again for every ancestor where `:is()` itself is unsupported.
    // The error is a different one when a form control named `matches` shadows
    // the method on its <form>.
    supportsTopLayerSelector = error.name !== 'SyntaxError';
    return false;
  }
}

const willChangeRe = /transform|translate|scale|rotate|perspective|filter/;
const containRe = /paint|layout|strict|content/;
const isNotNone = (value: string) => !!value && value !== 'none';
let isWebKitValue: boolean | undefined;

export function isContainingBlock(
  elementOrCss: Element | CSSStyleDeclaration,
): boolean {
  const css = isElement(elementOrCss)
    ? getComputedStyle(elementOrCss)
    : elementOrCss;

  // https://developer.mozilla.org/en-US/docs/Web/CSS/Containing_block#identifying_the_containing_block
  // https://drafts.csswg.org/css-transforms-2/#individual-transforms
  return (
    [css.transform, css.translate, css.scale, css.rotate, css.perspective].some(
      isNotNone,
    ) ||
    // Safari < 26 doesn't create a containing block for `filter`. `anchor-name`
    // shipped in the same version as the fix.
    ([css.backdropFilter, css.filter].some(isNotNone) &&
      (!isWebKit() || CSS.supports('anchor-name', '--a'))) ||
    willChangeRe.test(css.willChange) ||
    containRe.test(css.contain)
  );
}

export function getContainingBlock(element: Element): HTMLElement | null {
  let currentNode = getParentNode(element);

  // Stop at `<html>`, not `<body>`: a `<body>` with e.g. `transform` is the
  // containing block of its fixed descendants.
  while (isHTMLElement(currentNode) && getNodeName(currentNode) !== 'html') {
    if (isContainingBlock(currentNode)) {
      return currentNode;
    } else if (isTopLayer(currentNode)) {
      return null;
    }

    currentNode = getParentNode(currentNode);
  }

  return null;
}

export function isWebKit(): boolean {
  if (isWebKitValue == null) {
    isWebKitValue =
      typeof CSS !== 'undefined' &&
      CSS.supports &&
      CSS.supports('-webkit-backdrop-filter', 'none');
  }

  return isWebKitValue;
}

export function isLastTraversableNode(node: Node): boolean {
  return /^(html|body|#document)$/.test(getNodeName(node));
}

export function getComputedStyle(element: Element): CSSStyleDeclaration {
  return getWindow(element).getComputedStyle(element);
}

export function getNodeScroll(element: Element | Window): {
  scrollLeft: number;
  scrollTop: number;
} {
  return isElement(element)
    ? {scrollLeft: element.scrollLeft, scrollTop: element.scrollTop}
    : {scrollLeft: element.scrollX, scrollTop: element.scrollY};
}

export function getParentNode(node: Node): Node {
  const name = getNodeName(node);
  if (name === 'html') {
    return node;
  }

  // Form controls shadow the properties of their <form> that match their names.
  const get = (key: 'assignedSlot' | 'parentNode') =>
    name === 'form' && isElement(node)
      ? Reflect.get(Element.prototype, key, node)
      : (node as any)[key];

  const result =
    // Step into the shadow DOM of the parent of a slotted node.
    get('assignedSlot') ||
    // DOM Element detected.
    get('parentNode') ||
    // ShadowRoot detected.
    getShadowHost(node) ||
    // Fallback.
    getDocumentElement(node);

  return getShadowHost(result) || result;
}

export function getNearestOverflowAncestor(node: Node): HTMLElement {
  const parentNode = getParentNode(node);

  if (isLastTraversableNode(parentNode)) {
    return (
      (node.ownerDocument || (node as Document)).body ||
      getDocumentElement(node)
    );
  }

  return isHTMLElement(parentNode) && isOverflowElement(parentNode)
    ? parentNode
    : getNearestOverflowAncestor(parentNode);
}

export function getOverflowAncestors(
  node: Node,
  list: OverflowAncestors = [],
  traverseIframes = true,
): OverflowAncestors {
  // A form control named `ownerDocument` can shadow the document, which
  // would lose the iframe window and its outer scroll listeners.
  let doc = node.ownerDocument || (node as Document);
  if (doc.nodeType !== 9) {
    doc = node.parentNode?.ownerDocument || doc;
  }
  const body = doc.body || doc.documentElement;
  // A document has no `ownerDocument`, so its window comes from its body.
  const win = getWindow(body);
  const frameElement = traverseIframes && getFrameElement(win);
  const result = [...list];
  let current = getParentNode(node);
  while (!isLastTraversableNode(current)) {
    if (isHTMLElement(current) && isOverflowElement(current)) {
      result.push(current);
    }
    current = getParentNode(current);
  }
  return result.concat(
    win,
    win.visualViewport || [],
    body && isOverflowElement(body) ? body : [],
    frameElement ? getOverflowAncestors(frameElement) : [],
  );
}

export function getFrameElement(win: Window): Element | null {
  return win.parent && Object.getPrototypeOf(win.parent)
    ? win.frameElement
    : null;
}
