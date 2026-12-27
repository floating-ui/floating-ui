import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
import {vi} from 'vitest';

test('renders with an external element from a document without a window', async () => {
  const doc = document.implementation.createHTMLDocument();
  const floating = doc.createElement('div');
  vi.stubGlobal('window', undefined);
  vi.stubGlobal('document', undefined);
  try {
    const {useFloating} = await import('../src');
    function App() {
      const {floatingStyles} = useFloating({elements: {floating}});
      return createElement('div', {style: floatingStyles});
    }
    expect(renderToString(createElement(App))).toContain('translate(0px, 0px)');
  } finally {
    vi.unstubAllGlobals();
  }
});
