import {act, renderHook} from '@testing-library/react';
import {offset, useFloating} from '../src';

test('uses options defined by class getters when computing the position', async () => {
  class Options {
    elements = {
      reference: document.createElement('button'),
      floating: document.createElement('div'),
    };
    get placement() {
      return 'top' as const;
    }
    get strategy() {
      return 'fixed' as const;
    }
    get middleware() {
      return [offset(10)];
    }
  }
  const options = new Options();
  const {result} = renderHook(() => useFloating(options));
  await act(async () => {});
  expect(result.current).toMatchObject({
    placement: 'top',
    strategy: 'fixed',
    y: -10,
  });
});
