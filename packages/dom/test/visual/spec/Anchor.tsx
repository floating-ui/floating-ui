import {anchor, type Align, type Side} from '@floating-ui/dom/anchor';
import {useLayoutEffect, useRef, useState} from 'react';

import {Controls} from '../utils/Controls';

const SIDES: Side[] = [
  'top',
  'right',
  'bottom',
  'left',
  'inline-start',
  'inline-end',
];
const ALIGNS: Align[] = ['start', 'center', 'end'];
// Where the reference ends up in the container.
const SCROLLS = {
  center: [0.5, 0.5],
  top: [0.5, 0.62],
  bottom: [0.5, 0.38],
  left: [1, 0.5],
  right: [0, 0.5],
  hidden: [0.5, 1],
};

export function Anchor() {
  const [side, setSide] = useState<Side>('bottom');
  const [align, setAlign] = useState<Align>('center');
  const [rtl, setRtl] = useState(false);
  const [long, setLong] = useState(false);
  const [scroll, setScroll] = useState<keyof typeof SCROLLS>('center');
  const scrollRef = useRef<HTMLDivElement>(null);
  const referenceRef = useRef<HTMLDivElement>(null);
  const floatingRef = useRef<HTMLDivElement>(null);
  const arrowRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(
    () =>
      anchor(referenceRef.current!, floatingRef.current!, {
        side,
        align,
        sideOffset: 10,
        collisionAvoidance: {fallbackAxisSide: 'end'},
        arrow: arrowRef.current,
      }).stop,
    [side, align, rtl],
  );

  useLayoutEffect(() => {
    const el = scrollRef.current!;
    const [x, y] = SCROLLS[scroll];
    el.scrollLeft = (el.scrollWidth - el.clientWidth) * (rtl ? x - 1 : x);
    el.scrollTop = (el.scrollHeight - el.clientHeight) * y;
  }, [scroll, rtl]);

  return (
    <>
      <h1>Anchor</h1>
      <p>
        <code>@floating-ui/dom/anchor</code> with a side, an alignment, an
        offset, an arrow and a fallback to the perpendicular sides.
      </p>
      <style>{`
        .anchor-floating {
          box-sizing: border-box;
          width: 220px;
          height: auto;
          max-height: var(--available-height);
          padding: 10px;
          align-content: start;
        }
        .anchor-floating[data-anchor-hidden] { opacity: 0.3; }
        .anchor-arrow {
          width: 10px;
          height: 10px;
          background: black;
        }
        [data-side='top'] > .anchor-arrow { bottom: -10px; }
        [data-side='bottom'] > .anchor-arrow { top: -10px; }
        [data-side='left'] > .anchor-arrow { right: -10px; }
        [data-side='right'] > .anchor-arrow { left: -10px; }
      `}</style>
      <div
        ref={scrollRef}
        className="container"
        dir={rtl ? 'rtl' : 'ltr'}
        style={{position: 'relative', placeItems: 'start', overflow: 'scroll'}}
      >
        <div
          style={{
            display: 'grid',
            placeItems: 'center',
            width: 1200,
            height: 1800,
          }}
        >
          <div ref={referenceRef} className="reference">
            Reference
          </div>
        </div>
        <div ref={floatingRef} className="floating anchor-floating">
          <div ref={arrowRef} className="anchor-arrow" />
          {long ? 'Floating '.repeat(60) : 'Floating'}
        </div>
      </div>

      {(
        [
          ['Side', 'side', SIDES, side, setSide],
          ['Align', 'align', ALIGNS, align, setAlign],
          ['Scroll', 'scroll', Object.keys(SCROLLS), scroll, setScroll],
          ['RTL', 'rtl', [true, false], rtl, setRtl],
          ['Long content', 'long', [true, false], long, setLong],
        ] as Array<[string, string, any[], any, (value: any) => void]>
      ).map(([title, id, values, current, set]) => (
        <div key={id}>
          <h2>{title}</h2>
          <Controls>
            {values.map((value) => (
              <button
                key={String(value)}
                data-testid={`${id}-${value}`}
                onClick={() => set(value)}
                style={{backgroundColor: value === current ? 'black' : ''}}
              >
                {String(value)}
              </button>
            ))}
          </Controls>
        </div>
      ))}
    </>
  );
}
