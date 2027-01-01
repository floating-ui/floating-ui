import {act, cleanup, render, renderHook} from '@testing-library/react';
import * as React from 'react';
import * as ReactDOM from 'react-dom';
import {hydrateRoot} from 'react-dom/client';
import {renderToString} from 'react-dom/server';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';

import {
  useAnchor,
  type PositionResult,
  type UseAnchorOptions,
  type UseAnchorReturn,
  type VirtualElement,
} from '../src/anchor';

const inBrowser = typeof IntersectionObserver === 'function';
const actEnvironment = globalThis as {IS_REACT_ACT_ENVIRONMENT?: boolean};

// The test setup calls the callback immediately.
beforeEach(() => {
  vi.mocked(requestAnimationFrame).mockRestore?.();
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function $(id: string) {
  return document.getElementById(id)!;
}

/** Resolves in the next frame, after its scroll events and before it paints. */
function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

async function nextFrames(count: number) {
  for (let i = 0; i < count; i++) {
    await nextFrame();
  }
}

/**
 * Scrolls, and resolves in the frame that dispatches the scroll event. Starts
 * outside of a frame, as observers would report the scroll at its end.
 */
async function scrollTo(top: number) {
  await new Promise((resolve) => setTimeout(resolve));
  $('scroller').scrollTop = top;
  await nextFrame();
}

test('uses the latest applyPosition without recomputing', async () => {
  const reference = {getBoundingClientRect: vi.fn(() => new DOMRect())};
  const floating = document.body.appendChild(document.createElement('div'));
  const first = vi.fn();
  const second = vi.fn();
  const {rerender, result} = renderHook(
    ({applyPosition}) => useAnchor(reference, floating, {applyPosition}),
    {initialProps: {applyPosition: first}},
  );
  expect(first).toHaveBeenCalled();
  expect(floating.hasAttribute('data-side')).toBe(false);
  reference.getBoundingClientRect.mockClear();

  rerender({applyPosition: second});
  expect(reference.getBoundingClientRect).not.toHaveBeenCalled();

  first.mockClear();
  await act(async () => result.current.update());
  expect(second).toHaveBeenCalled();
  expect(first).not.toHaveBeenCalled();
});

test('repositions when applyPosition is added or removed', async () => {
  const reference = {
    getBoundingClientRect: () => new DOMRect(200, 100, 80, 20),
  };
  const floating = document.body.appendChild(document.createElement('div'));
  const applyPosition = vi.fn();
  const {rerender, result} = renderHook(
    (options: UseAnchorOptions) => useAnchor(reference, floating, options),
    {initialProps: {}},
  );
  expect(floating.dataset.side).toBeDefined();
  rerender({applyPosition});
  expect(applyPosition).toHaveBeenCalledTimes(1);
  expect(floating.dataset.side).toBeUndefined();
  rerender({});
  await act(async () => result.current.update());
  expect(floating.dataset.side).toBeDefined();
  expect(applyPosition).toHaveBeenCalledTimes(1);
});

test('hands off default placement even when tracking restarts', () => {
  const first = {getBoundingClientRect: () => new DOMRect(200, 100, 80, 20)};
  const second = {getBoundingClientRect: () => new DOMRect(100, 50, 80, 20)};
  const floating = document.body.appendChild(document.createElement('div'));
  const arrow = floating.appendChild(document.createElement('div'));
  const {rerender} = renderHook(
    (reference) =>
      useAnchor(reference, floating, {
        arrow,
        applyPosition:
          reference === first
            ? undefined
            : ({x, y}) => {
                floating.style.left = x + 'px';
                floating.style.top = y + 'px';
              },
      }),
    {initialProps: first},
  );
  expect(floating.dataset.side).toBeDefined();
  rerender(second);
  expect(floating.style.translate).toBe('');
  expect(floating.dataset.side).toBeUndefined();
  expect(arrow.style.left).toBe('');
});

test.runIf(inBrowser)(
  'manual updates use the latest equal boundary',
  async () => {
    const reference = {
      getBoundingClientRect: () => new DOMRect(200, 100, 80, 20),
    };
    const floating = document.body.appendChild(document.createElement('div'));
    floating.style.height = '40px';
    const {rerender, result} = renderHook(
      (collisionBoundary) =>
        useAnchor(reference, floating, {collisionBoundary, trackAnchor: false}),
      {initialProps: new DOMRect(0, 0, 320, 300)},
    );
    const replacement = new DOMRect(0, 0, 320, 300);
    rerender(replacement);
    expect(result.current.side).toBe('bottom');
    replacement.height = 140;
    await act(async () => result.current.update());
    expect(result.current.side).toBe('top');
  },
);

test('compares collision padding defined by prototype getters', () => {
  const reference = {
    getBoundingClientRect: () => new DOMRect(200, 100, 80, 20),
  };
  const floating = document.body.appendChild(document.createElement('div'));
  const applyPosition = vi.fn();
  let value = 5;
  class Padding {
    get left() {
      return value;
    }
  }
  const {rerender} = renderHook(
    (collisionPadding) =>
      useAnchor(reference, floating, {collisionPadding, applyPosition}),
    {initialProps: new Padding()},
  );
  applyPosition.mockClear();
  value = 10;
  rerender(new Padding());
  expect(applyPosition).toHaveBeenCalledTimes(1);
});

test('compares the coordinates of mutable rects and class getters', () => {
  const reference = {
    getBoundingClientRect: () => new DOMRect(200, 100, 80, 20),
  };
  const floating = document.body.appendChild(document.createElement('div'));
  const applyPosition = vi.fn();
  const rect = new DOMRect(0, 0, 500, 400);
  const {rerender} = renderHook<
    UseAnchorReturn,
    UseAnchorOptions['collisionBoundary']
  >(
    (collisionBoundary) =>
      useAnchor(reference, floating, {collisionBoundary, applyPosition}),
    {initialProps: rect},
  );
  applyPosition.mockClear();
  rect.width = 300;
  rerender(rect);
  expect(applyPosition).toHaveBeenCalledTimes(1);

  class Boundary {
    get x() {
      return 0;
    }
    get y() {
      return 0;
    }
    get width() {
      return rect.width;
    }
    get height() {
      return 400;
    }
  }
  rerender(new Boundary());
  expect(applyPosition).toHaveBeenCalledTimes(1);
  rect.width = 400;
  rerender(new Boundary());
  expect(applyPosition).toHaveBeenCalledTimes(2);
});

interface PopupProps {
  /** Replaces the anchor element. */
  reference?: VirtualElement | undefined;
  options?: UseAnchorOptions | undefined;
  arrow?: boolean | undefined;
  anchorTop?: number | undefined;
  popupStyle?: React.CSSProperties | undefined;
  hidden?: boolean | undefined;
}

let renders = 0;
let result: UseAnchorReturn;

beforeEach(() => {
  renders = 0;
});

function Popup({
  reference,
  options,
  arrow = false,
  anchorTop = 400,
  popupStyle,
  hidden = false,
}: PopupProps) {
  renders++;
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const [popup, setPopup] = React.useState<HTMLElement | null>(null);
  const [arrowElement, setArrow] = React.useState<HTMLElement | null>(null);
  result = useAnchor(reference || anchor, popup, {
    ...options,
    arrow: arrowElement,
  });
  const {initialStyles, side, anchorHidden} = result;

  return (
    <>
      <div
        id="scroller"
        style={{
          position: 'absolute',
          top: 0,
          left: 100,
          width: 300,
          height: 500,
          overflow: 'auto',
        }}
      >
        <div style={{height: 2000, position: 'relative'}}>
          <div
            id="anchor"
            ref={setAnchor}
            style={{
              position: 'absolute',
              top: anchorTop,
              left: 100,
              width: 80,
              height: 20,
            }}
          />
        </div>
      </div>
      <div
        id="popup"
        ref={setPopup}
        data-rendered-side={side}
        data-rendered-hidden={anchorHidden || undefined}
        style={{
          width: 60,
          height: 40,
          display: hidden ? 'none' : undefined,
          ...initialStyles,
          ...popupStyle,
        }}
      >
        {arrow && (
          <div id="arrow" ref={setArrow} style={{width: 10, height: 10}} />
        )}
      </div>
    </>
  );
}

function expectBelow(anchorId = 'anchor', popupId = 'popup') {
  const anchor = $(anchorId).getBoundingClientRect();
  const popup = $(popupId).getBoundingClientRect();
  expect(popup.top - anchor.bottom).toBeCloseTo(0, 0);
  expect(popup.left + popup.width / 2).toBeCloseTo(
    anchor.left + anchor.width / 2,
    0,
  );
}

test('returns the requested placement and the fixed styles at first', () => {
  const {result, rerender} = renderHook(
    (options: UseAnchorOptions) => useAnchor(null, null, options),
    {initialProps: {side: 'inline-start', align: 'start'}},
  );

  expect(result.current).toMatchObject({
    side: 'left',
    align: 'start',
    anchorHidden: false,
    arrowUncentered: false,
  });
  expect(result.current.initialStyles).toEqual({
    position: 'fixed',
    inset: '0 auto auto 0',
    margin: 0,
    '--available-width': '100vw',
    '--available-height': '100vh',
  });

  const {update, initialStyles} = result.current;
  rerender({side: 'top'});
  expect(result.current.side).toBe('top');
  expect(result.current.update).toBe(update);
  expect(result.current.initialStyles).toBe(initialStyles);
});

test('renders on the server and hydrates without a mismatch', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const container = document.createElement('div');
  document.body.append(container);
  container.innerHTML = renderToString(<Popup options={{side: 'top'}} />);
  const popup = $('popup');

  // React 18 warns about layout effects as there's a `document` here.
  error.mockClear();
  expect(popup.dataset.renderedSide).toBe('top');
  expect(popup.style.position).toBe('fixed');
  expect(popup.style.getPropertyValue('--available-height')).toBe('100vh');

  let root: ReturnType<typeof hydrateRoot>;
  await act(async () => {
    root = hydrateRoot(container, <Popup options={{side: 'top'}} />);
  });
  expect($('popup')).toBe(popup);
  expect(popup.style.getPropertyValue('--anchor-width')).toMatch(/px$/);
  expect(error).not.toHaveBeenCalled();

  act(() => root.unmount());
});

describe('recomputing', () => {
  test('ignores an unrelated render, inline objects and a new onPosition', () => {
    const calls: Array<string> = [];
    const getOptions = (name: string): UseAnchorOptions => ({
      sideOffset: 8,
      collisionPadding: {top: 1, left: 2},
      collisionBoundary: [document.body],
      collisionAvoidance: {side: 'flip'},
      onPosition: () => calls.push(name),
    });
    const {rerender} = render(<Popup options={getOptions('a')} />);
    const {translate} = $('popup').style;
    // jsdom doesn't support it.
    if (inBrowser) {
      expect(translate).not.toBe('');
    }
    expect(calls).toEqual(['a']);

    const {setProperty} = CSSStyleDeclaration.prototype;
    const set = vi
      .spyOn(CSSStyleDeclaration.prototype, 'setProperty')
      .mockImplementation(setProperty);
    rerender(<Popup options={getOptions('b')} />);
    rerender(<Popup options={getOptions('c')} />);
    expect(calls).toEqual(['a']);
    expect(set).not.toHaveBeenCalled();
    expect($('popup').style.translate).toBe(translate);
  });

  test('recomputes once for each option that changed', () => {
    const {rerender} = render(<Popup />);
    // Set once for each position.
    const toggle = vi.spyOn($('popup'), 'toggleAttribute');
    const boundary = document.createElement('div');
    const steps: Array<UseAnchorOptions> = [
      {side: 'right'},
      {side: 'right', align: 'end'},
      {sideOffset: 4},
      {sideOffset: () => 4},
      {sideOffset: () => 4},
      {collisionPadding: {top: 1}},
      {collisionPadding: {top: 2}},
      {collisionPadding: {top: 2, left: 1}},
      {collisionBoundary: boundary},
      {collisionBoundary: [boundary]},
      {collisionBoundary: new DOMRect(0, 0, 100, 100)},
      {collisionBoundary: new DOMRect(0, 0, 100, 200)},
      {positionMethod: 'fixed'},
      {},
    ];

    steps.forEach((step, index) => {
      rerender(<Popup options={step} />);
      expect(toggle).toHaveBeenCalledTimes(index + 1);
    });
  });

  test('storing the position in state with an inline function settles', () => {
    let calls = 0;
    let position: PositionResult | undefined;
    function App({sideOffset}: {sideOffset: number}) {
      const [state, setState] = React.useState<PositionResult>();
      position = state;
      return (
        <Popup
          options={{
            sideOffset: () => sideOffset,
            onPosition(next) {
              calls++;
              setState(next);
            },
          }}
        />
      );
    }
    const {rerender} = render(<App sideOffset={4} />);
    expect(calls).toBe(1);
    expect(position).toBeDefined();

    const before = position;
    rerender(<App sideOffset={4} />);
    expect(position).toBe(before);
    if (inBrowser) {
      rerender(<App sideOffset={9} />);
      expect(calls).toBe(2);
      expect(position!.y).toBe(before!.y + 5);
    }
  });
});

describe.skipIf(!inBrowser)('in a browser', () => {
  let isActEnvironment: boolean | undefined;

  // Real updates don't run in `act`.
  beforeEach(() => {
    isActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT;
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  afterEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = isActEnvironment;
  });

  test('is positioned before the first paint, by the exact coordinates', () => {
    const onPosition = vi.fn<(position: PositionResult) => void>();
    render(<Popup options={{sideOffset: 8, onPosition}} arrow />);

    const {x, y, arrowX} = onPosition.mock.calls[0]![0];
    expect($('popup').getBoundingClientRect()).toMatchObject({x, y});
    expect(y).toBe(428);
    expect($('arrow').style.left).toBe(`${arrowX}px`);
    expect(arrowX).toBe(25);
  });

  test('is positioned in the commit that opens it', () => {
    let translate = '';
    function App({open}: {open: boolean}) {
      React.useLayoutEffect(() => {
        translate = $('popup').style.translate;
      }, [open]);
      return <Popup options={{enabled: open}} hidden={!open} />;
    }
    const {rerender} = render(<App open={false} />);
    expect(translate).toBe('');
    rerender(<App open />);
    expect(translate).not.toBe('');
  });

  test("an arrow in the flow doesn't add to the size", () => {
    const onPosition = vi.fn<(position: PositionResult) => void>();
    render(
      <Popup
        arrow
        options={{side: 'top', onPosition}}
        popupStyle={{height: 'auto', padding: 10}}
      />,
    );
    expect(onPosition.mock.calls[0]![0]).toMatchObject({height: 20, y: 380});
  });

  test('updates when the arrow is switched or removed', () => {
    function App({arrow}: {arrow?: 'first' | 'second'}) {
      const [reference, setReference] = React.useState<Element | null>(null);
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      const [element, setElement] = React.useState<Element | null>(null);
      const {initialStyles} = useAnchor(reference, popup, {
        align: 'start',
        arrow: element,
      });
      return (
        <>
          <div
            ref={setReference}
            style={{position: 'absolute', left: 100, width: 40, height: 20}}
          />
          <div
            id="popup"
            ref={setPopup}
            style={{width: 100, height: 40, ...initialStyles}}
          >
            {['first', 'second'].map((id) => (
              <div
                key={id}
                id={id}
                ref={id === arrow ? setElement : undefined}
                style={{width: 10, height: 10}}
              />
            ))}
          </div>
        </>
      );
    }

    const getOrigin = () =>
      $('popup').style.getPropertyValue('--transform-origin').split(' ')[0];
    const {rerender} = render(<App arrow="first" />);
    expect($('first').style.left).toBe('15px');
    expect($('second').style.left).toBe('');
    expect(getOrigin()).toBe('20px');

    rerender(<App arrow="second" />);
    expect($('second').style.left).toBe('15px');
    expect(getOrigin()).toBe('20px');

    rerender(<App />);
    expect(getOrigin()).toBe('0%');
  });

  test('scrolling moves the popup without rendering', async () => {
    const onPosition = vi.fn();
    render(<Popup options={{onPosition}} arrow />);
    await nextFrames(3);
    const rendersBefore = renders;
    const callsBefore = onPosition.mock.calls.length;
    const topBefore = $('popup').getBoundingClientRect().top;

    for (let i = 1; i <= 5; i++) {
      await scrollTo(i * 20);
      expectBelow();
    }

    expect($('popup').getBoundingClientRect().top).toBe(topBefore - 100);
    expect(onPosition.mock.calls.length).toBeGreaterThanOrEqual(
      callsBefore + 5,
    );
    expect(renders).toBe(rendersBefore);
  });

  test('renders a flip in the same frame', async () => {
    render(<Popup options={{side: 'top'}} arrow />);
    await nextFrames(3);
    expect($('popup').dataset.renderedSide).toBe('top');
    const rendersBefore = renders;

    await scrollTo(390);
    expect($('popup').dataset.side).toBe('bottom');
    expect($('popup').dataset.renderedSide).toBe('bottom');
    expectBelow();
    expect(renders).toBe(rendersBefore + 1);
  });

  test('onPosition ends with the current position when a flip changes the layout', async () => {
    const onPosition = vi.fn<(position: PositionResult) => void>();
    function App() {
      const [reference, setReference] = React.useState<Element | null>(null);
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      const [arrow, setArrow] = React.useState<Element | null>(null);
      const {initialStyles, side} = useAnchor(reference, popup, {
        align: 'start',
        arrow,
        onPosition,
      });
      return (
        <>
          <div
            id="anchor"
            ref={setReference}
            style={{
              position: 'absolute',
              top: 100,
              left: 100,
              width: 8,
              height: 20,
            }}
          />
          <div
            id="popup"
            ref={setPopup}
            style={{width: 60, height: 40, ...initialStyles}}
          >
            {side === 'top' && (
              <div ref={setArrow} style={{width: 10, height: 10}} />
            )}
          </div>
        </>
      );
    }
    render(<App />);
    await nextFrames(3);
    const before = $('popup').getBoundingClientRect().x;
    onPosition.mockClear();

    $('anchor').style.top = `${window.innerHeight - 30}px`;
    window.dispatchEvent(new Event('resize'));
    await Promise.resolve();
    const rect = $('popup').getBoundingClientRect();
    expect($('popup').dataset.side).toBe('top');
    // The arrow moved it.
    expect(rect.x).not.toBe(before);
    expect(onPosition.mock.lastCall![0]).toMatchObject({x: rect.x, y: rect.y});
  });

  test('onPosition is called once for a flip that recomputes the same position', async () => {
    const onPosition = vi.fn<(position: PositionResult) => void>();
    function App() {
      const [reference, setReference] = React.useState<Element | null>(null);
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      const {initialStyles} = useAnchor(reference, popup, {
        sideOffset: () => 4,
        onPosition,
      });
      return (
        <>
          <div
            id="anchor"
            ref={setReference}
            style={{position: 'absolute', top: 100, width: 8, height: 20}}
          />
          <div
            id="popup"
            ref={setPopup}
            style={{width: 60, height: 40, ...initialStyles}}
          />
        </>
      );
    }
    render(<App />);
    await nextFrames(3);
    onPosition.mockClear();

    $('anchor').style.top = `${window.innerHeight - 30}px`;
    window.dispatchEvent(new Event('resize'));
    await Promise.resolve();
    expect($('popup').dataset.side).toBe('top');
    expect(onPosition).toHaveBeenCalledTimes(1);
    expect(onPosition.mock.lastCall![0].side).toBe('top');
  });

  test("onPosition isn't called when a flip closes the popup", async () => {
    const onPosition = vi.fn();
    function App() {
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      const [reference, setReference] = React.useState<Element | null>(null);
      const [open, setOpen] = React.useState(true);
      const {initialStyles, side} = useAnchor(reference, popup, {
        enabled: open,
        onPosition,
      });
      React.useLayoutEffect(() => {
        if (side === 'top') setOpen(false);
      }, [side]);
      return (
        <>
          <div
            id="anchor"
            ref={setReference}
            style={{position: 'absolute', top: 100, width: 8, height: 20}}
          />
          <div ref={setPopup} style={{height: 40, ...initialStyles}}>
            {String(open)}
          </div>
        </>
      );
    }
    const {container} = render(<App />);
    await nextFrames(3);
    expect(container.textContent).toBe('true');
    onPosition.mockClear();

    $('anchor').style.top = `${window.innerHeight - 30}px`;
    window.dispatchEvent(new Event('resize'));
    await Promise.resolve();
    expect(container.textContent).toBe('false');
    expect(onPosition).not.toHaveBeenCalled();
  });

  test('renders when the anchor is hidden and shown', async () => {
    render(<Popup />);
    await nextFrames(3);

    await scrollTo(600);
    expect(result.anchorHidden).toBe(true);
    expect($('popup').dataset.renderedHidden).toBe('true');

    await scrollTo(0);
    expect(result.anchorHidden).toBe(false);
  });

  test.each(['removed', 'kept'])(
    'a %s popup that closes when its anchor is hidden can reopen',
    async (kind) => {
      let setOpen!: (open: boolean) => void;
      function App() {
        const [open, setOpenState] = React.useState(true);
        const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
        const [popup, setPopup] = React.useState<HTMLElement | null>(null);
        const {initialStyles, anchorHidden} = useAnchor(anchor, popup, {
          enabled: open,
        });
        setOpen = setOpenState;
        React.useEffect(() => {
          if (open && anchorHidden) {
            setOpenState(false);
          }
        }, [open, anchorHidden]);

        return (
          <>
            <div id="scroller" style={{height: 200, overflow: 'auto'}}>
              <button ref={setAnchor}>Anchor</button>
              <div style={{height: 2000}} />
            </div>
            {(open || kind === 'kept') && (
              <div
                id="popup"
                ref={setPopup}
                data-open={open}
                style={{...initialStyles, display: open ? 'block' : 'none'}}
              />
            )}
          </>
        );
      }
      const isOpen = () => document.querySelector('[data-open="true"]') != null;
      render(<App />);
      await nextFrames(3);
      expect(isOpen()).toBe(true);

      await scrollTo(600);
      await vi.waitFor(() => expect(isOpen()).toBe(false));
      await scrollTo(0);
      setOpen(true);
      await nextFrames(5);
      expect(isOpen()).toBe(true);
    },
  );

  test('changing an option recomputes without tracking again', async () => {
    const {rerender} = render(<Popup options={{sideOffset: 0}} />);
    await nextFrames(3);
    const add = vi.spyOn(EventTarget.prototype, 'addEventListener');
    const observe = vi.spyOn(ResizeObserver.prototype, 'observe');

    rerender(<Popup options={{sideOffset: 10}} />);
    expect($('popup').getBoundingClientRect().top).toBe(430);
    expect(add).not.toHaveBeenCalled();
    expect(observe).not.toHaveBeenCalled();
  });

  test('follows the anchor during an exit animation', async () => {
    function App({open, mounted}: {open: boolean; mounted: boolean}) {
      return (
        <Popup
          options={{enabled: mounted}}
          popupStyle={{opacity: open ? 1 : 0, transition: 'opacity 5s'}}
        />
      );
    }
    const {rerender} = render(<App open mounted />);
    await nextFrames(3);
    rerender(<App open={false} mounted />);
    await nextFrame();
    expect($('popup').getAnimations()).toHaveLength(1);

    await scrollTo(50);
    expectBelow();

    rerender(<App open={false} mounted={false} />);
    const {translate} = $('popup').style;
    $('scroller').scrollTop = 100;
    await nextFrames(3);
    expect($('popup').style.translate).toBe(translate);
  });

  test('a kept popup reopens at the new position', async () => {
    const open = (anchorTop: number) => (
      <Popup anchorTop={anchorTop} options={{sideOffset: 0}} />
    );
    const closed = (anchorTop: number) => (
      <Popup anchorTop={anchorTop} options={{enabled: false}} hidden />
    );
    const {rerender} = render(open(400));
    await nextFrames(3);
    rerender(closed(400));
    await nextFrames(3);
    rerender(closed(200));
    await nextFrames(3);

    // Nothing has painted yet when this returns.
    rerender(open(200));
    expect($('anchor').getBoundingClientRect().top).toBe(200);
    expectBelow();
  });

  test('a kept popup returns to the origin of the viewport when it closes', async () => {
    const {rerender} = render(<Popup />);
    await nextFrames(3);
    expect($('popup').style.position).toBe('absolute');

    rerender(<Popup options={{enabled: false}} />);
    expect($('popup').style.position).toBe('fixed');
    expect($('popup').getBoundingClientRect()).toMatchObject({x: 0, y: 0});

    rerender(<Popup />);
    expect($('popup').style.position).toBe('absolute');
    expectBelow();
  });

  test("leaves an element that it hasn't positioned alone", () => {
    const floating = document.createElement('div');
    const reference = document.createElement('div');
    renderHook(() => useAnchor(reference, floating, {enabled: false}));
    expect(floating.style.cssText).toBe('');
  });

  test('a kept popup is measured without the space it had before', async () => {
    const popup = (anchorTop: number, enabled: boolean, flip: boolean) => (
      <Popup
        anchorTop={anchorTop}
        hidden={!enabled}
        options={{
          enabled,
          collisionBoundary: new DOMRect(0, 0, 500, 500),
          collisionPadding: 0,
          collisionAvoidance: {side: flip ? 'flip' : 'none'},
        }}
        popupStyle={{
          height: 'auto',
          maxHeight: 'var(--available-height)',
          overflow: 'auto',
        }}
      />
    );
    const {rerender} = render(popup(450, true, false));
    const content = document.createElement('div');
    content.style.height = '200px';
    $('popup').append(content);
    await nextFrames(3);
    expect($('popup').offsetHeight).toBe(30);

    // At 30px it would fit in the 40px below.
    rerender(popup(450, false, true));
    rerender(popup(440, true, true));
    expect($('popup').offsetHeight).toBe(200);
    expect($('popup').dataset.renderedSide).toBe('top');
  });

  test('the available size survives a render', async () => {
    const {rerender} = render(<Popup />);
    const get = () => $('popup').style.getPropertyValue('--available-height');
    const before = get();
    expect(before).toMatch(/px$/);
    rerender(<Popup popupStyle={{color: 'red'}} />);
    expect($('popup').style.color).toBe('red');
    expect(get()).toBe(before);
  });

  test('a closed kept popup has no listeners or observers', async () => {
    const live = new Set<string>();
    const ids = new WeakMap<object, number>();
    let count = 0;
    const id = (value: object) => {
      if (!ids.has(value)) ids.set(value, ++count);
      return ids.get(value);
    };
    const {addEventListener, removeEventListener} = EventTarget.prototype;
    vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(
      function (this: EventTarget, type, listener, options) {
        if (type === 'scroll' || type === 'resize') {
          live.add(`${id(this || window)} ${type} ${id(listener!)}`);
        }
        addEventListener.call(this || window, type, listener, options);
      },
    );
    vi.spyOn(EventTarget.prototype, 'removeEventListener').mockImplementation(
      function (this: EventTarget, type, listener, options) {
        live.delete(`${id(this || window)} ${type} ${id(listener!)}`);
        removeEventListener.call(this || window, type, listener, options);
      },
    );
    for (const Observer of [ResizeObserver, IntersectionObserver]) {
      const {observe, disconnect} = Observer.prototype;
      vi.spyOn(Observer.prototype, 'observe').mockImplementation(function (
        this: any,
        target: Element,
      ) {
        live.add(`observer ${id(this)}`);
        observe.call(this, target);
      });
      vi.spyOn(Observer.prototype, 'disconnect').mockImplementation(function (
        this: any,
      ) {
        live.delete(`observer ${id(this)}`);
        disconnect.call(this);
      });
    }

    // React listens to `scroll` on the root itself.
    const {rerender} = render(<Popup options={{enabled: false}} hidden />);
    await nextFrames(3);
    const closed = live.size;

    rerender(<Popup />);
    await nextFrames(3);
    expect(live.size).toBeGreaterThan(closed + 4);

    rerender(<Popup options={{enabled: false}} hidden />);
    await nextFrames(3);
    expect(live.size).toBe(closed);
  });

  test('is positioned and tracked in Strict Mode', async () => {
    const error = vi.spyOn(console, 'error');
    const {unmount} = render(
      <React.StrictMode>
        <Popup />
      </React.StrictMode>,
    );
    expectBelow();
    await nextFrames(3);

    await scrollTo(50);
    expectBelow();
    unmount();
    await nextFrames(3);
    expect(error).not.toHaveBeenCalled();
  });

  test('restarts in Strict Mode when it mounts with its elements', async () => {
    const onPosition = vi.fn();
    function Tracker(props: {reference: Element; floating: HTMLElement}) {
      useAnchor(props.reference, props.floating, {onPosition});
      return null;
    }
    const {rerender} = render(<Popup options={{enabled: false}} />);
    rerender(
      <>
        <Popup options={{enabled: false}} />
        <React.StrictMode>
          <Tracker reference={$('anchor')} floating={$('popup')} />
        </React.StrictMode>
      </>,
    );
    await nextFrames(3);
    onPosition.mockClear();
    window.dispatchEvent(new Event('resize'));
    await Promise.resolve();
    expect(onPosition).toHaveBeenCalledTimes(1);
  });

  test('can flip when it mounts and when an option changes', () => {
    const error = vi.spyOn(console, 'error');
    const {rerender} = render(<Popup anchorTop={2} options={{side: 'top'}} />);
    expect(result.side).toBe('bottom');
    rerender(<Popup anchorTop={2} options={{side: 'right'}} />);
    expect(result.side).toBe('right');
    expect($('popup').dataset.renderedSide).toBe('right');
    expect(error).not.toHaveBeenCalled();
  });

  test('update() can be called in an effect', async () => {
    const error = vi.spyOn(console, 'error');
    let y = 100;
    const reference: VirtualElement = {
      getBoundingClientRect: () => new DOMRect(200, y, 10, 10),
    };
    function App({top}: {top: number}) {
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      const {side, initialStyles, update} = useAnchor(reference, popup, {
        side: 'top',
      });
      React.useLayoutEffect(() => {
        y = top;
        update();
      }, [top, update]);
      return (
        <div
          id="popup"
          ref={setPopup}
          data-rendered-side={side}
          style={{...initialStyles, width: 10, height: 10}}
        />
      );
    }
    const {rerender} = render(<App top={100} />);
    await nextFrames(3);
    expect($('popup').dataset.renderedSide).toBe('top');

    rerender(<App top={2} />);
    await Promise.resolve();
    expect($('popup').dataset.renderedSide).toBe('bottom');
    expect(error).not.toHaveBeenCalled();
  });

  describe('without initialStyles', () => {
    interface PlainProps {
      open?: boolean;
      left?: number;
      options?: UseAnchorOptions;
      style?: React.CSSProperties | undefined;
    }

    // Centered by the browser with `inset` and `margin`, which must be undone.
    function Plain({open = true, left = 100, options, style}: PlainProps) {
      const [reference, setReference] = React.useState<Element | null>(null);
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      useAnchor(reference, popup, {align: 'start', enabled: open, ...options});
      return (
        <div>
          <div
            ref={setReference}
            style={{
              position: 'absolute',
              top: 100,
              left,
              width: 50,
              height: 20,
            }}
          />
          <dialog
            id="popup"
            open={open}
            ref={setPopup}
            style={{
              boxSizing: 'border-box',
              width: 60,
              padding: 0,
              border: 0,
              ...style,
            }}
          >
            <div style={{height: 40}} />
          </dialog>
        </div>
      );
    }

    const expectAt = (x: number, y = 120) =>
      expect($('popup').getBoundingClientRect()).toMatchObject({x, y});

    test('keeps its position when the style prop changes', () => {
      const {rerender} = render(<Plain />);
      expectAt(100);
      const available = $('popup').style.getPropertyValue('--available-height');
      expect(available).toMatch(/px$/);

      const styles: Array<React.CSSProperties | undefined> = [
        {color: 'red'},
        {color: 'blue', maxHeight: 'var(--available-height)'},
        {transform: 'scale(1)'},
        undefined,
      ];
      styles.forEach((style) => {
        rerender(<Plain style={style} />);
        expectAt(100);
        expect($('popup').style.getPropertyValue('--available-height')).toBe(
          available,
        );
      });

      rerender(<Plain options={{positionMethod: 'fixed'}} />);
      expect($('popup').style.position).toBe('fixed');
      expectAt(100);
    });

    test('a kept popup reopens at the new position', () => {
      const {rerender} = render(<Plain open={false} />);
      rerender(<Plain />);
      expectAt(100);
      rerender(<Plain open={false} />);
      rerender(<Plain open={false} left={200} style={{color: 'red'}} />);
      rerender(<Plain left={200} />);
      expectAt(200);
    });
  });

  describe('elements', () => {
    function Swap({
      anchorId,
      enabled,
    }: {
      anchorId: 'a' | 'b' | null;
      enabled?: boolean;
    }) {
      const [a, setA] = React.useState<HTMLElement | null>(null);
      const [b, setB] = React.useState<HTMLElement | null>(null);
      const [popup, setPopup] = React.useState<HTMLElement | null>(null);
      const {initialStyles} = useAnchor(anchorId && {a, b}[anchorId], popup, {
        enabled,
      });
      const box = (left: number, top: number): React.CSSProperties => ({
        position: 'absolute',
        left,
        top,
        width: 40,
        height: 20,
      });

      return (
        <>
          <div id="a" ref={setA} style={box(100, 100)} />
          <div id="scroller" style={{height: 300, overflow: 'auto'}}>
            <div style={{height: 1000, position: 'relative'}}>
              <div id="b" ref={setB} style={box(200, 200)} />
            </div>
          </div>
          <div
            id="popup"
            ref={setPopup}
            style={{...initialStyles, width: 40, height: 40}}
          />
        </>
      );
    }

    test('swap while open, and stop when the reference is removed', async () => {
      const {rerender} = render(<Swap anchorId="a" />);
      expectBelow('a');
      await nextFrames(3);

      rerender(<Swap anchorId="b" />);
      expectBelow('b');
      await nextFrames(3);
      await scrollTo(30);
      expectBelow('b');

      const {x, y} = $('popup').getBoundingClientRect();
      rerender(<Swap anchorId={null} />);
      await scrollTo(60);
      await nextFrames(3);
      expect($('popup').getBoundingClientRect()).toMatchObject({x, y});

      rerender(<Swap anchorId={null} enabled={false} />);
      expect($('popup').getBoundingClientRect()).toMatchObject({x: 0, y: 0});
    });

    test('a virtual anchor moves with update()', async () => {
      let x = 100;
      const reference: VirtualElement = {
        getBoundingClientRect: () => new DOMRect(x, 100, 0, 0),
      };
      render(<Popup reference={reference} options={{align: 'start'}} />);
      const rect = () => $('popup').getBoundingClientRect();
      expect(rect()).toMatchObject({x: 100, y: 100});
      await nextFrames(3);
      const rendersBefore = renders;

      x = 150;
      result.update();
      await Promise.resolve();
      expect(rect()).toMatchObject({x: 150, y: 100});
      expect(renders).toBe(rendersBefore);
    });
  });

  test('stops after unmounting', async () => {
    const onPosition = vi.fn();
    const {unmount} = render(<Popup options={{onPosition}} />);
    await nextFrames(3);
    const {update} = result;
    ReactDOM.flushSync(unmount);
    onPosition.mockClear();
    update();
    window.dispatchEvent(new Event('resize'));
    await nextFrames(3);
    expect(onPosition).not.toHaveBeenCalled();
  });
});
