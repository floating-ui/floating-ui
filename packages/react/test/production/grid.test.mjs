import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

process.env.NODE_ENV = 'production';
const {createGridCellMap} = await import('@floating-ui/react/utils');

test('rejects an item wider than the grid in production', () => {
  const sizes = [
    {width: 1, height: 1},
    {width: 4, height: 1},
  ];
  // Bound synchronous placement if the width check regresses.
  assert.throws(
    () =>
      runInNewContext(
        'createGridCellMap(sizes, 3, false)',
        {createGridCellMap, sizes},
        {timeout: 500},
      ),
    {
      message:
        '[Floating UI]: Invalid grid - item width at index 1 is greater than grid columns',
    },
  );
});

test('places a full-width item and starts the next item on a new row', () => {
  const sizes = [
    {width: 3, height: 1},
    {width: 1, height: 1},
  ];
  assert.deepEqual(createGridCellMap(sizes, 3, false), [0, 0, 0, 1]);
});
