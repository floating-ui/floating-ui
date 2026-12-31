import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react';
import * as React from 'react';
import {vi} from 'vitest';

import {
  type Middleware,
  type Placement,
  arrow,
  computePosition,
  flip,
  hide,
  limitShift,
  offset,
  shift,
  size,
  useFloating,
} from '../src';

test('middleware is always fresh and does not cause an infinite loop', async () => {
  function InlineMiddleware() {
    const arrowRef = React.useRef(null);
    const {refs} = useFloating({
      placement: 'right',
      middleware: [
        offset(),
        offset(10),
        offset(() => 5),
        offset(() => ({crossAxis: 10})),
        offset({crossAxis: 10, mainAxis: 10}),

        flip({fallbackPlacements: ['top', 'bottom']}),

        shift(),
        shift({crossAxis: true}),
        shift({boundary: document.createElement('div')}),
        shift({boundary: [document.createElement('div')]}),
        shift({limiter: limitShift()}),
        shift({limiter: limitShift({offset: 10})}),
        shift({limiter: limitShift({offset: {crossAxis: 10}})}),
        shift({limiter: limitShift({offset: () => 5})}),
        shift({limiter: limitShift({offset: () => ({crossAxis: 10})})}),

        arrow({element: arrowRef}),

        hide(),

        size({
          apply({availableHeight, elements}) {
            Object.assign(elements.floating.style, {
              maxHeight: `${availableHeight}px`,
            });
          },
        }),
      ],
    });

    return (
      <>
        <div ref={refs.setReference} />
        <div ref={refs.setFloating} />
      </>
    );
  }

  function StateMiddleware() {
    const arrowRef = React.useRef(null);
    const [middleware, setMiddleware] = React.useState([
      offset(),
      offset(10),
      offset(() => 5),
      offset(() => ({crossAxis: 10})),
      offset({crossAxis: 10, mainAxis: 10}),

      // should also test `autoPlacement.allowedPlacements`
      // can't have both `flip` and `autoPlacement` in the same middleware
      // array, or multiple `flip`s
      flip({fallbackPlacements: ['top', 'bottom']}),

      shift(),
      shift({crossAxis: true}),
      shift({boundary: document.createElement('div')}),
      shift({boundary: [document.createElement('div')]}),
      shift({limiter: limitShift()}),
      shift({limiter: limitShift({offset: 10})}),
      shift({limiter: limitShift({offset: {crossAxis: 10}})}),
      shift({limiter: limitShift({offset: () => 5})}),
      shift({limiter: limitShift({offset: () => ({crossAxis: 10})})}),

      arrow({element: arrowRef}),

      hide(),

      size({
        apply({availableHeight, elements}) {
          Object.assign(elements.floating.style, {
            maxHeight: `${availableHeight}px`,
          });
        },
      }),
    ]);
    const {x, y, refs} = useFloating({
      placement: 'right',
      middleware,
    });

    return (
      <>
        <div ref={refs.setReference} />
        <div ref={refs.setFloating} />
        <button
          data-testid="step1"
          onClick={() => setMiddleware([offset(10)])}
        />
        <button
          data-testid="step2"
          onClick={() => setMiddleware([offset(() => 5)])}
        />
        <button data-testid="step3" onClick={() => setMiddleware([])} />
        <button data-testid="step4" onClick={() => setMiddleware([flip()])} />
        <div data-testid="x">{x}</div>
        <div data-testid="y">{y}</div>
      </>
    );
  }

  render(<InlineMiddleware />);

  const {getByTestId} = render(<StateMiddleware />);
  fireEvent.click(getByTestId('step1'));

  await act(async () => {});

  expect(getByTestId('x').textContent).toBe('10');

  fireEvent.click(getByTestId('step2'));

  await act(async () => {});

  expect(getByTestId('x').textContent).toBe('5');

  // No `expect` as this test will fail if a render loop occurs
  fireEvent.click(getByTestId('step3'));
  fireEvent.click(getByTestId('step4'));

  await act(async () => {});
});

describe('whileElementsMounted', () => {
  test('is called a single time when both elements mount', () => {
    const spy = vi.fn();

    function App() {
      const {refs} = useFloating({whileElementsMounted: spy});
      return (
        <>
          <button ref={refs.setReference} />
          <div ref={refs.setFloating} />
        </>
      );
    }

    render(<App />);
    expect(spy).toHaveBeenCalledTimes(1);
    cleanup();
  });

  test('is called a single time after floating mounts conditionally', () => {
    const spy = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(false);
      const {refs} = useFloating({whileElementsMounted: spy});
      return (
        <>
          <button ref={refs.setReference} onClick={() => setOpen(true)} />
          {open && <div ref={refs.setFloating} />}
        </>
      );
    }

    render(<App />);
    expect(spy).toHaveBeenCalledTimes(0);
    fireEvent.click(screen.getByRole('button'));
    expect(spy).toHaveBeenCalledTimes(1);

    cleanup();
  });

  test('is called a single time after reference mounts conditionally', () => {
    const spy = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(false);
      const {refs} = useFloating({whileElementsMounted: spy});
      return (
        <>
          {open && <button ref={refs.setReference} />}
          <div
            role="tooltip"
            ref={refs.setFloating}
            onClick={() => setOpen(true)}
          />
        </>
      );
    }

    render(<App />);
    expect(spy).toHaveBeenCalledTimes(0);
    fireEvent.click(screen.getByRole('tooltip'));
    expect(spy).toHaveBeenCalledTimes(1);

    cleanup();
  });

  test('is called a single time both elements mount conditionally', () => {
    const spy = vi.fn();

    function App() {
      const [open, setOpen] = React.useState(false);
      const {refs} = useFloating({whileElementsMounted: spy});

      React.useEffect(() => {
        setOpen(true);
      }, []);

      return (
        <>
          {open && <button ref={refs.setReference} />}
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </>
      );
    }

    render(<App />);
    expect(spy).toHaveBeenCalledTimes(1);

    cleanup();
  });

  test('calls the cleanup function', () => {
    const cleanupSpy = vi.fn();
    const spy = vi.fn(() => cleanupSpy);

    function App() {
      const [open, setOpen] = React.useState(true);
      const {refs} = useFloating({whileElementsMounted: spy});

      React.useEffect(() => {
        setOpen(false);
      }, []);

      return (
        <>
          {open && <button ref={refs.setReference} />}
          {open && <div role="tooltip" ref={refs.setFloating} />}
        </>
      );
    }

    render(<App />);
    expect(cleanupSpy).toHaveBeenCalledTimes(1);

    // Does not get called again post-cleanup
    expect(spy).toHaveBeenCalledTimes(1);

    cleanup();
  });

  test('only computes once when the arrow and popup mount together', async () => {
    const apply = vi.fn();

    function App({placement}: {placement: Placement}) {
      const [arrowEl, setArrowEl] = React.useState<HTMLDivElement | null>(null);
      const {refs} = useFloating({
        placement,
        middleware: [arrow({element: arrowEl}), size({apply})],
      });
      return (
        <>
          <button ref={refs.setReference} />
          <div ref={refs.setFloating}>
            <div ref={setArrowEl} />
          </div>
        </>
      );
    }

    const {rerender} = render(<App placement="bottom" />);
    await act(async () => {});
    expect(apply).toHaveBeenCalledTimes(1);

    rerender(<App placement="top" />);
    await act(async () => {});
    expect(apply).toHaveBeenCalledTimes(2);
    expect(apply.mock.lastCall?.[0].placement).toBe('top');
  });

  test('computes once per setup with external elements in StrictMode', async () => {
    const elements = {
      reference: document.createElement('button'),
      floating: document.createElement('div'),
    };
    const apply = vi.fn();
    const setup = vi.fn((_reference, _floating, update: () => void) => {
      update();
      return () => {};
    });

    function App() {
      useFloating({
        elements,
        middleware: [size({apply})],
        whileElementsMounted: setup,
      });
      return null;
    }

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );
    await act(async () => {});
    expect(setup).toHaveBeenCalled();
    expect(apply).toHaveBeenCalledTimes(setup.mock.calls.length);
  });

  test('is not called again when the placement or middleware change', async () => {
    const spy = vi.fn((_reference, _floating, update: () => void) => {
      update();
      return () => {};
    });
    const compute = vi.fn();
    const counter: Middleware = {
      name: 'counter',
      fn: ({x, y}) => {
        compute();
        return {x, y};
      },
    };
    const updates = new Set<() => void>();

    function App({
      placement,
      offsetValue,
    }: {
      placement: Placement;
      offsetValue: number;
    }) {
      const {
        refs,
        update,
        placement: resolvedPlacement,
      } = useFloating({
        placement,
        middleware: [offset(offsetValue), counter],
        whileElementsMounted: spy,
      });
      updates.add(update);
      return (
        <>
          <button ref={refs.setReference} />
          <div
            data-testid="floating"
            data-placement={resolvedPlacement}
            ref={refs.setFloating}
          />
        </>
      );
    }

    const {rerender} = render(<App placement="bottom" offsetValue={0} />);
    await act(async () => {});
    expect(spy).toHaveBeenCalledTimes(1);
    compute.mockClear();

    rerender(<App placement="top" offsetValue={0} />);
    await act(async () => {});

    expect(screen.getByTestId('floating')).toHaveAttribute(
      'data-placement',
      'top',
    );
    expect(compute).toHaveBeenCalledTimes(1);

    rerender(<App placement="top" offsetValue={5} />);
    await act(async () => {});

    expect(compute).toHaveBeenCalledTimes(2);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(updates.size).toBe(1);

    cleanup();
  });
});

test('does not recompute on a config change while an external element is removed', async () => {
  const compute = vi.fn();
  const counter: Middleware = {
    name: 'counter',
    fn: ({x, y}) => {
      compute();
      return {x, y};
    },
  };

  function App({
    showReference,
    offsetValue,
  }: {
    showReference: boolean;
    offsetValue: number;
  }) {
    const [referenceEl, setReferenceEl] = React.useState<HTMLElement | null>(
      null,
    );
    const {refs} = useFloating({
      elements: {reference: showReference ? referenceEl : null},
      middleware: [offset(offsetValue), counter],
    });
    return (
      <>
        <button ref={setReferenceEl} />
        <div ref={refs.setFloating} />
      </>
    );
  }

  const {rerender} = render(<App showReference offsetValue={0} />);
  await act(async () => {});
  expect(compute).toHaveBeenCalled();

  rerender(<App showReference={false} offsetValue={0} />);
  await act(async () => {});
  compute.mockClear();

  rerender(<App showReference={false} offsetValue={5} />);
  await act(async () => {});

  expect(compute).not.toHaveBeenCalled();

  rerender(<App showReference offsetValue={5} />);
  await act(async () => {});
  compute.mockClear();

  rerender(<App showReference offsetValue={10} />);
  await act(async () => {});

  expect(compute).toHaveBeenCalledTimes(1);

  cleanup();
});

test.each(['reference', 'floating'] as const)(
  'update skips a removed external %s until it returns',
  async (key) => {
    const elements = {
      reference: document.createElement('button'),
      floating: document.createElement('div'),
    };
    const measure = vi.spyOn(elements.reference, 'getBoundingClientRect');
    const {result, rerender} = renderHook(
      (show) =>
        useFloating({
          elements: show ? elements : {...elements, [key]: null},
        }),
      {initialProps: true},
    );
    await act(async () => {});
    expect(measure).toHaveBeenCalled();
    measure.mockClear();

    rerender(false);
    await act(async () => result.current.update());
    expect(measure).not.toHaveBeenCalled();
    expect(result.current.refs[key].current).toBeNull();

    rerender(true);
    await act(async () => {});
    expect(measure).toHaveBeenCalled();
    expect(result.current.refs[key].current).toBe(elements[key]);
  },
);

test('a child calling `update` in a layout effect uses the latest config', async () => {
  function Child({update, step}: {update: () => void; step: number}) {
    React.useLayoutEffect(() => {
      update();
    }, [update, step]);
    return null;
  }

  // Toggling `flip` and `shift` off makes the fresh computation resolve in
  // fewer microtasks than a stale one started before it.
  function App({avoid, step}: {avoid: boolean; step: number}) {
    const {refs, update, y} = useFloating({
      middleware: [offset(avoid ? 10 : 20), avoid && flip(), avoid && shift()],
    });
    return (
      <>
        <button ref={refs.setReference} />
        <div data-testid="floating" data-y={y} ref={refs.setFloating} />
        <Child update={update} step={step} />
      </>
    );
  }

  const {rerender} = render(<App avoid step={0} />);
  await act(async () => {});
  expect(screen.getByTestId('floating')).toHaveAttribute('data-y', '10');

  rerender(<App avoid={false} step={1} />);
  await act(async () => {});

  expect(screen.getByTestId('floating')).toHaveAttribute('data-y', '20');

  cleanup();
});

test('a late update cannot overwrite a newer position', async () => {
  const finish: Array<(x: number) => void> = [];
  const middleware: Middleware = {
    name: 'delayed',
    fn: () =>
      new Promise<{x: number}>((resolve) => {
        finish.push((x) => resolve({x}));
      }),
  };
  const elements = {
    reference: document.createElement('button'),
    floating: document.createElement('div'),
  };
  const {result} = renderHook(() =>
    useFloating({elements, middleware: [middleware]}),
  );

  await act(async () => {});
  await act(async () => {
    result.current.update();
    result.current.update();
  });

  // A pending third update should not prevent the second from making progress.
  await act(async () => finish[1](20));
  expect(result.current.x).toBe(20);
  await act(async () => finish[0](10));
  expect(result.current.x).toBe(20);

  // An unchanged result still supersedes older requests.
  await act(async () => result.current.update());
  await act(async () => finish[3](20));
  await act(async () => finish[2](30));
  expect(result.current.x).toBe(20);

  cleanup();
});

test('unstable callback refs', async () => {
  function App() {
    const {refs} = useFloating();

    return (
      <>
        <div ref={(node: HTMLDivElement | null) => refs.setReference(node)} />
        <div ref={(node: HTMLDivElement | null) => refs.setFloating(node)} />
      </>
    );
  }

  render(<App />);

  await act(async () => {});

  cleanup();
});

test('isPositioned', async () => {
  const spy = vi.fn();

  function App() {
    const [open, setOpen] = React.useState(false);
    const {refs, isPositioned} = useFloating({
      open,
    });

    React.useLayoutEffect(() => {
      spy(isPositioned);
    }, [isPositioned]);

    return (
      <>
        <button ref={refs.setReference} onClick={() => setOpen((v) => !v)} />
        {open && <div ref={refs.setFloating} />}
      </>
    );
  }

  const {getByRole} = render(<App />);

  fireEvent.click(getByRole('button'));

  expect(spy.mock.calls[0][0]).toBe(false);

  await act(async () => {});

  expect(spy.mock.calls[1][0]).toBe(true);

  fireEvent.click(getByRole('button'));

  expect(spy.mock.calls[2][0]).toBe(false);

  fireEvent.click(getByRole('button'));
  await act(async () => {});

  expect(spy.mock.calls[3][0]).toBe(true);

  fireEvent.click(getByRole('button'));
  expect(spy.mock.calls[4][0]).toBe(false);
});

test('external elements sync', async () => {
  function App() {
    const [referenceEl, setReferenceEl] = React.useState<HTMLElement | null>(
      null,
    );
    const [floatingEl, setFloatingEl] = React.useState<HTMLElement | null>(
      null,
    );
    const {x, y, refs} = useFloating();

    React.useLayoutEffect(() => {
      refs.setReference(referenceEl);
    }, [refs, referenceEl]);

    React.useLayoutEffect(() => {
      refs.setFloating(floatingEl);
    }, [refs, floatingEl]);

    return (
      <>
        <div ref={setReferenceEl} />
        <div ref={setFloatingEl} />
        <div data-testid="value">{`${x},${y}`}</div>
      </>
    );
  }

  const {getByTestId} = render(<App />);

  await act(async () => {});

  expect(getByTestId('value').textContent).toBe('0,0');
});

test('external reference element sync', async () => {
  function App() {
    const [referenceEl, setReferenceEl] = React.useState<HTMLElement | null>(
      null,
    );
    const {x, y, refs} = useFloating({
      elements: {
        reference: referenceEl,
      },
    });

    return (
      <>
        <div data-testid="reference" ref={setReferenceEl} />
        <div ref={refs.setFloating} />
        <div data-testid="value">{`${x},${y}`}</div>
      </>
    );
  }

  const {getByTestId} = render(<App />);
  const mockBoundingClientRect = vi.fn(() => ({
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    top: 0,
    right: 50,
    bottom: 50,
    left: 0,
    toJSON: () => {},
  }));
  const reference = getByTestId('reference');
  reference.getBoundingClientRect = mockBoundingClientRect;

  await act(async () => {});

  expect(getByTestId('value').textContent).toBe('25,50');
});

test('external floating element sync', async () => {
  function App() {
    const [floatingEl, setFloatingEl] = React.useState<HTMLElement | null>(
      null,
    );
    const {x, y, refs} = useFloating({
      elements: {
        floating: floatingEl,
      },
    });

    return (
      <>
        <div data-testid="reference" ref={refs.setReference} />
        <div ref={setFloatingEl} />
        <div data-testid="value">{`${x},${y}`}</div>
      </>
    );
  }

  const {getByTestId} = render(<App />);
  const mockBoundingClientRect = vi.fn(() => ({
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    top: 0,
    right: 50,
    bottom: 50,
    left: 0,
    toJSON: () => {},
  }));
  const reference = getByTestId('reference');
  reference.getBoundingClientRect = mockBoundingClientRect;

  await act(async () => {});

  expect(getByTestId('value').textContent).toBe('25,50');
});

test('external elements sync', async () => {
  function App() {
    const [referenceEl, setReferenceEl] = React.useState<HTMLElement | null>(
      null,
    );
    const [floatingEl, setFloatingEl] = React.useState<HTMLElement | null>(
      null,
    );
    const {x, y} = useFloating({
      elements: {
        reference: referenceEl,
        floating: floatingEl,
      },
    });

    return (
      <>
        <div data-testid="reference" ref={setReferenceEl} />
        <div ref={setFloatingEl} />
        <div data-testid="value">{`${x},${y}`}</div>
      </>
    );
  }

  const {getByTestId} = render(<App />);
  const mockBoundingClientRect = vi.fn(() => ({
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    top: 0,
    right: 50,
    bottom: 50,
    left: 0,
    toJSON: () => {},
  }));
  const reference = getByTestId('reference');
  reference.getBoundingClientRect = mockBoundingClientRect;

  await act(async () => {});

  expect(getByTestId('value').textContent).toBe('25,50');
});

test('external elements sync update', async () => {
  function App() {
    const [referenceEl, setReferenceEl] = React.useState<HTMLElement | null>(
      null,
    );
    const [floatingEl, setFloatingEl] = React.useState<HTMLElement | null>(
      null,
    );
    const {x, y} = useFloating({
      elements: {
        reference: referenceEl,
        floating: floatingEl,
      },
    });

    return (
      <>
        <div data-testid="reference" ref={setReferenceEl} />
        <div ref={setFloatingEl} />
        <div data-testid="value">{`${x},${y}`}</div>
      </>
    );
  }

  const {getByTestId} = render(<App />);
  await act(async () => {});

  expect(getByTestId('value').textContent).toBe('0,0');
});

test('floatingStyles no transform', async () => {
  function App() {
    const {refs, floatingStyles} = useFloating({
      transform: false,
    });

    return (
      <>
        <div data-testid="reference" ref={refs.setReference} />
        <div
          data-testid="floating"
          ref={refs.setFloating}
          style={floatingStyles}
        />
      </>
    );
  }

  const {getByTestId} = render(<App />);

  const mockBoundingClientRect = vi.fn(() => ({
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    top: 0,
    right: 50,
    bottom: 50,
    left: 0,
    toJSON: () => {},
  }));
  const reference = getByTestId('reference');
  reference.getBoundingClientRect = mockBoundingClientRect;

  expect(getByTestId('floating').style.position).toBe('absolute');
  expect(getByTestId('floating').style.top).toBe('0px');
  expect(getByTestId('floating').style.left).toBe('0px');

  await act(async () => {});

  expect(getByTestId('floating').style.position).toBe('absolute');
  expect(getByTestId('floating').style.top).toBe('50px');
  expect(getByTestId('floating').style.left).toBe('25px');
});

test('floatingStyles default', async () => {
  function App() {
    const {refs, floatingStyles} = useFloating();

    return (
      <>
        <div data-testid="reference" ref={refs.setReference} />
        <div
          data-testid="floating"
          ref={refs.setFloating}
          style={floatingStyles}
        />
      </>
    );
  }

  const {getByTestId} = render(<App />);

  const mockBoundingClientRect = vi.fn(() => ({
    x: 0,
    y: 0,
    width: 50,
    height: 50,
    top: 0,
    right: 50,
    bottom: 50,
    left: 0,
    toJSON: () => {},
  }));
  const reference = getByTestId('reference');
  reference.getBoundingClientRect = mockBoundingClientRect;

  expect(getByTestId('floating').style.position).toBe('absolute');
  expect(getByTestId('floating').style.top).toBe('0px');
  expect(getByTestId('floating').style.left).toBe('0px');
  expect(getByTestId('floating').style.transform).toBe('translate(0px, 0px)');

  await act(async () => {});

  expect(getByTestId('floating').style.position).toBe('absolute');
  expect(getByTestId('floating').style.top).toBe('0px');
  expect(getByTestId('floating').style.left).toBe('0px');
  expect(getByTestId('floating').style.transform).toBe('translate(25px, 50px)');
});

test('compares React-rendered elements in middleware options by identity', async () => {
  // Separate roots with the same content: React stores cyclic fibers on the
  // elements, and nothing else tells them apart.
  const [a, b] = [0, 1].map(() => render(<div />).container.firstElementChild!);
  const boundaries: Array<Element> = [];

  function App({boundary}: {boundary: Element}) {
    const {refs} = useFloating({
      middleware: [
        {
          name: 'boundary',
          options: {boundary},
          fn() {
            boundaries.push(boundary);
            return {};
          },
        },
      ],
    });

    return (
      <>
        <div ref={refs.setReference} />
        <div ref={refs.setFloating} />
      </>
    );
  }

  const {rerender} = render(<App boundary={a} />);
  await act(async () => {});
  expect(boundaries.at(-1)).toBe(a);

  rerender(<App boundary={b} />);
  await act(async () => {});
  expect(boundaries.at(-1)).toBe(b);
});

test('compares plain objects with a `nodeType` in middleware options by value', async () => {
  const fn = vi.fn(() => ({data: {nodeType: 'paragraph'}}));

  function App() {
    const {refs} = useFloating({
      middleware: [{name: 'meta', options: {nodeType: 'paragraph'}, fn}],
    });

    return (
      <>
        <div ref={refs.setReference} />
        <div ref={refs.setFloating} />
      </>
    );
  }

  render(<App />);
  for (let i = 0; i < 5; i++) {
    await act(async () => {});
  }
  expect(fn).toHaveBeenCalledTimes(1);
});

test('`floatingStyles` is stable when only the middleware data changes', async () => {
  let count = 0;
  const styles = new Set<unknown>();
  let update: () => void;

  function App() {
    const {refs, floatingStyles, middlewareData, ...rest} = useFloating({
      middleware: [{name: 'count', fn: () => ({data: {count: count++}})}],
    });
    update = rest.update;
    if (middlewareData.count) styles.add(floatingStyles);

    return (
      <>
        <div ref={refs.setReference} />
        <div ref={refs.setFloating} />
      </>
    );
  }

  render(<App />);
  await act(async () => {});
  await act(async () => update());
  await act(async () => update());
  expect(count).toBe(3);
  expect(styles.size).toBe(1);
});

test('updates when a middleware dependency changes between an empty array and object', async () => {
  let y: number;

  function App({filter}: {filter: unknown}) {
    const {refs, ...rest} = useFloating({
      middleware: [offset(() => (Array.isArray(filter) ? 10 : 20), [filter])],
    });
    y = rest.y;

    return (
      <>
        <div ref={refs.setReference} />
        <div ref={refs.setFloating} />
      </>
    );
  }

  const {rerender} = render(<App filter={[]} />);
  await act(async () => {});
  expect(y!).toBe(10);

  rerender(<App filter={{}} />);
  await act(async () => {});
  expect(y!).toBe(20);

  rerender(<App filter={[]} />);
  await act(async () => {});
  expect(y!).toBe(10);
});

test('accepts a custom arrow element with a current getter', async () => {
  class CustomArrow extends HTMLElement {
    get current() {
      return false;
    }
  }
  customElements.define('test-popup-arrow', CustomArrow);
  const element = document.createElement('test-popup-arrow');
  const result = await computePosition(
    document.createElement('button'),
    document.createElement('div'),
    {middleware: [arrow({element})]},
  );
  expect(result.middlewareData.arrow?.x).toEqual(expect.any(Number));
});

test('`update` uses the middleware functions of the latest render', async () => {
  const elements = {
    reference: document.createElement('button'),
    floating: document.createElement('div'),
  };
  const {result, rerender} = renderHook(
    (value: number) =>
      useFloating({elements, middleware: [offset(() => value)]}),
    {initialProps: 10},
  );
  await act(async () => {});
  expect(result.current.y).toBe(10);

  // Without a dependency, a changed closure isn't detected.
  rerender(20);
  await act(async () => {});
  expect(result.current.y).toBe(10);

  await act(async () => result.current.update());
  expect(result.current.y).toBe(20);
});

test('`isPositioned` is never true in a render while closed', async () => {
  const elements = {
    reference: document.createElement('button'),
    floating: document.createElement('div'),
  };
  // An effect resets a wrong value, so only the renders in between show it.
  const renders: boolean[] = [];
  const {result, rerender} = renderHook(
    (props: {open: boolean; value: number}) => {
      const data = useFloating({
        elements,
        open: props.open,
        middleware: [offset(props.value)],
      });
      renders.push(data.isPositioned);
      return data;
    },
    {initialProps: {open: false, value: 10}},
  );
  await act(async () => {});
  expect(result.current.y).toBe(10);

  rerender({open: false, value: 20});
  await act(async () => {});
  expect(result.current.y).toBe(20);
  expect(renders).not.toContain(true);

  rerender({open: true, value: 30});
  await act(async () => {});
  expect(result.current).toMatchObject({y: 30, isPositioned: true});
});
