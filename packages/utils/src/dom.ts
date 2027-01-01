import type {ClientRectObject} from './index';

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
  return isInstance(value, 'Node');
}

export function isElement(value: unknown): value is Element {
  return isInstance(value, 'Element');
}

export function isHTMLElement(value: unknown): value is HTMLElement {
  return isInstance(value, 'HTMLElement');
}

export function isShadowRoot(value: unknown): value is ShadowRoot {
  return !!getShadowHost(value);
}

function getShadowHost(node: any): Element | undefined | false {
  // 11 is DOCUMENT_FRAGMENT_NODE; only a shadow root has a `host`.
  return node?.nodeType === 11 && node.host;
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

export function getRectKey({left, top, width, height}: ClientRectObject) {
  return [left, top, width, height].join();
}

interface TrackElementsOptions {
  ancestorScroll?: boolean | undefined;
  ancestorResize?: boolean | undefined;
  elementResize?: boolean | undefined;
  layoutShift?: boolean | undefined;
  animationFrame?: boolean | undefined;
}

/**
 * Calls `update` whenever either element may have moved or resized. Shared by
 * `autoUpdate` and `trackPosition`.
 */
export function trackElements(
  reference: Element | null | undefined,
  floating: Element | null | undefined,
  ancestors: Set<EventTarget>,
  update: () => void,
  {
    ancestorScroll = true,
    ancestorResize = true,
    elementResize = typeof ResizeObserver === 'function',
    layoutShift = typeof IntersectionObserver === 'function',
    animationFrame,
  }: TrackElementsOptions = {},
): () => void {
  const moveWindow = reference && layoutShift && getWindow(reference);
  let resizeObserver: ResizeObserver | null = null;
  let io: IntersectionObserver | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let reobserveFrame = 0;
  let stopped = false;
  // Kept across resizes of the reference, so that a clipped reference doesn't
  // have to find its visible ratio again.
  let lastThreshold = 1;

  function run() {
    // Another instance's update can call the cleanup function while an event or
    // observer entry for this one is already queued.
    stopped || update();
  }

  function disconnectMove() {
    clearTimeout(timeoutId);
    io?.disconnect();
  }

  // https://samthor.au/2021/observing-dom/
  function observeMove(threshold = 1) {
    if (!reference || !layoutShift || stopped) {
      return;
    }

    const root = getDocumentElement(reference);
    const rect = reference.getBoundingClientRect();
    const {left, top, width, height} = rect;

    // Keep the current observer while the reference is empty. It can still detect
    // the reference getting a size in ways that don't resize its content box,
    // such as from padding.
    if (!width || !height) {
      return;
    }

    lastThreshold = threshold;
    disconnectMove();

    let isFirstUpdate = true;
    const options = {
      rootMargin: [
        top,
        root.clientWidth - left - width,
        root.clientHeight - top - height,
        left,
      ]
        .map((inset) => `${-Math.floor(inset)}px`)
        .join(' '),
      // Older Chrome versions can report a ratio slightly above 1, which the
      // constructor rejects.
      threshold: Math.min(threshold, 1),
    };
    const handleObserve = ([
      {intersectionRatio},
    ]: IntersectionObserverEntry[]) => {
      // The entry is a snapshot, so the reference may have moved since the
      // intersection was computed. The ratio can't be trusted in that case.
      // Any entry after the first means it was clipped or revealed in place.
      if (
        !isFirstUpdate ||
        getRectKey(rect) !== getRectKey(reference.getBoundingClientRect())
      ) {
        refresh();
      } else if (!intersectionRatio) {
        // If the reference is clipped in place, the ratio is 0. Throttle to
        // prevent an infinite loop.
        lastThreshold = 1e-7;
        timeoutId = setTimeout(() => refresh(lastThreshold), 1000);
      } else if (intersectionRatio !== threshold) {
        // The layout may have changed since the last update, even if the
        // reference didn't move, so finding the visible ratio also updates.
        refresh(intersectionRatio);
      }
      isFirstUpdate = false;
    };

    // Older browsers don't support a `document` as the root and will throw an
    // error.
    try {
      io = new IntersectionObserver(handleObserve, {
        ...options,
        // Handle <iframe>s
        root: root.ownerDocument,
      });
    } catch (_e) {
      io = new IntersectionObserver(handleObserve, options);
    }

    io.observe(reference);
  }

  // Observes the area the update starts from, so that movement caused by the
  // update itself is detected.
  function refresh(threshold?: number) {
    // `observeMove` keeps the pending retry if the reference is now empty.
    clearTimeout(timeoutId);
    observeMove(threshold);
    run();
  }

  // The window is one of the ancestors, so its other listener already updates
  // unless `ancestorResize` is disabled.
  function handleResize() {
    ancestorResize ? observeMove() : refresh();
  }

  ancestors.forEach((ancestor) => {
    ancestorScroll && ancestor.addEventListener('scroll', update);
    ancestorResize && ancestor.addEventListener('resize', update);
  });
  moveWindow && moveWindow.addEventListener('resize', handleResize);

  observeMove();

  if (elementResize) {
    let extraPass = false;
    let floatingSize: string | undefined;

    resizeObserver = new ResizeObserver((entries) => {
      let changed = false;
      let referenceResized = false;

      entries.forEach(({target, contentRect}) => {
        if (target !== floating) {
          changed = referenceResized = true;
          return;
        }

        // Observing the floating element again delivers its current size, which
        // only needs an update if it changed in the meantime. Read it only for
        // this entry: test mocks often omit `contentRect` on others.
        const size = `${contentRect.width},${contentRect.height}`;
        // Keep one extra pass after the reference resizes (including the
        // initial observation): styles applied after positioning, such as
        // placement-dependent padding or transitions, can depend on it.
        changed = changed || extraPass || size !== floatingSize;
        extraPass = false;
        floatingSize = size;
      });

      if (!changed) {
        return;
      }

      // Observe the reference's new area before the update can move it.
      referenceResized && observeMove(lastThreshold);
      extraPass = referenceResized;

      if (floating) {
        // The update can resize the floating element (e.g. via the `size`
        // middleware). A resize inside the delivery that caused it is reported
        // as a "ResizeObserver loop", so stop observing it until the next frame.
        // https://github.com/floating-ui/floating-ui/issues/1740
        resizeObserver?.unobserve(floating);
        cancelAnimationFrame(reobserveFrame);
        reobserveFrame = requestAnimationFrame(() => {
          resizeObserver?.observe(floating);
        });
      }

      run();
    });

    reference && !animationFrame && resizeObserver.observe(reference);
    floating && resizeObserver.observe(floating);
  }

  return () => {
    stopped = true;
    ancestors.forEach((ancestor) => {
      ancestorScroll && ancestor.removeEventListener('scroll', update);
      ancestorResize && ancestor.removeEventListener('resize', update);
    });
    moveWindow && moveWindow.removeEventListener('resize', handleResize);
    disconnectMove();
    resizeObserver?.disconnect();
    resizeObserver = null;
  };
}
