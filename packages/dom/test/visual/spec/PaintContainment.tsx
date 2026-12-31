import {flip, useFloating} from '@floating-ui/react-dom';
import {useLayoutEffect, useState} from 'react';

import {Controls} from '../utils/Controls';

const NODES = ['none', 'tr', 'tbody', 'thead', 'tfoot', 'td', 'th'] as const;

type Node = (typeof NODES)[number];

export function PaintContainment() {
  const [node, setNode] = useState<Node>('none');
  const {refs, floatingStyles, placement, isPositioned, update} = useFloating({
    placement: 'bottom-start',
    middleware: [flip()],
  });

  useLayoutEffect(update, [update, node]);

  const Group = node === 'thead' || node === 'tfoot' ? node : 'tbody';
  const Cell = node === 'th' ? 'th' : 'td';
  const contain = (localNode: Node) =>
    localNode === node ? ({contain: 'paint'} as const) : undefined;

  // The row, its group and the cell are all 110px tall. The reference ends at
  // 96px, so a 50px floating element extends 36px past them when it is placed
  // on the bottom.
  return (
    <>
      <h1>Paint Containment</h1>
      <p>
        Table cells clip their descendants with paint containment, but rows and
        row groups do not.
      </p>
      <div className="container">
        <table style={{borderSpacing: 0}}>
          <Group data-testid="group" style={contain(Group)}>
            <tr data-testid="row" style={contain('tr')}>
              <Cell
                data-testid="cell"
                style={{
                  position: 'relative',
                  width: 200,
                  height: 110,
                  padding: 0,
                  ...contain(Cell),
                }}
              >
                <div
                  ref={refs.setReference}
                  style={{
                    position: 'absolute',
                    top: 76,
                    left: 0,
                    width: 80,
                    height: 20,
                    background: 'royalblue',
                  }}
                />
                <div
                  ref={refs.setFloating}
                  data-testid="floating"
                  data-placement={isPositioned ? placement : undefined}
                  style={{
                    ...floatingStyles,
                    width: 80,
                    height: 50,
                    background: 'tomato',
                  }}
                />
              </Cell>
            </tr>
          </Group>
        </table>
      </div>

      <h2>Contained node</h2>
      <Controls>
        {NODES.map((localNode) => (
          <button
            key={localNode}
            data-testid={`contain-${localNode}`}
            onClick={() => setNode(localNode)}
            style={{
              backgroundColor: node === localNode ? 'black' : '',
            }}
          >
            {localNode}
          </button>
        ))}
      </Controls>
    </>
  );
}
