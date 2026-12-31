import {getParentNode} from '@floating-ui/utils/dom';

import {computePosition, flip, getOverflowAncestors, hide} from '../../src';

// jsdom doesn't expose form controls as properties of their <form>.
const inBrowser = typeof IntersectionObserver === 'function';

afterEach(() => document.body.replaceChildren());

describe.runIf(inBrowser)('getParentNode', () => {
  const NAMES = ['parentNode', 'assignedSlot'];

  function createForm(doc: Document, name: string) {
    const parent = doc.createElement('div');
    parent.innerHTML = `<form><input name="${name}"></form>`;
    return {parent, form: parent.querySelector('form')!};
  }

  test.each(NAMES)('ignores a form control named %s', (name) => {
    const {parent, form} = createForm(document, name);
    expect(getParentNode(form)).toBe(parent);
    expect(getParentNode(form.firstChild!)).toBe(form);
  });

  test.each(NAMES)('ignores a control named %s in an <iframe>', (name) => {
    document.body.innerHTML = '<iframe></iframe>';
    const doc = document.querySelector('iframe')!.contentDocument!;
    const {parent, form} = createForm(doc, name);
    doc.body.append(parent);
    expect(getParentNode(form)).toBe(parent);
  });

  test.each(NAMES)('ignores a control named %s in shadow DOM', (name) => {
    const host = document.createElement('div');
    const root = host.attachShadow({mode: 'open'});
    root.innerHTML = '<section><slot></slot></section>';

    const slotted = createForm(document, name).form;
    host.append(slotted);
    expect(getParentNode(slotted)).toBe(root.querySelector('slot'));

    const {form} = createForm(document, name);
    root.append(form);
    expect(getParentNode(form)).toBe(host);
  });

  test('supports other nodes named form', () => {
    const node = document.createProcessingInstruction('form', '');
    expect(getParentNode(node)).toBe(document.documentElement);
    document.body.append(node);
    expect(getParentNode(node)).toBe(document.body);
  });

  test('returns <html> for a detached form', () => {
    const {form} = createForm(document, 'parentNode');
    form.remove();
    expect(getParentNode(form)).toBe(document.documentElement);
  });
});

test
  .runIf(typeof IntersectionObserver === 'function')
  .each(['parentNode', 'assignedSlot'])(
  'finds the ancestors of a form with a control named %s',
  async (name) => {
    const scroller = document.createElement('div');
    scroller.style.cssText =
      'position:absolute;left:30px;top:40px;width:200px;height:100px;overflow:auto';
    scroller.innerHTML = `
    <form style="margin:0">
      <div style="position:absolute;left:10px;top:70px;width:60px;height:20px"></div>
      <div style="position:absolute;width:60px;height:20px"></div>
      <input name="${name}">
    </form>
  `;
    document.body.append(scroller);
    try {
      const [reference, floating] = Array.from(
        scroller.querySelectorAll<HTMLElement>('div'),
      );
      expect(getOverflowAncestors(floating)).toContain(scroller);
      // It only fits below when the scroller doesn't clip it.
      expect(
        await computePosition(reference, floating, {
          middleware: [flip(), hide()],
        }),
      ).toMatchObject({x: 10, y: 50, placement: 'top'});
    } finally {
      scroller.remove();
    }
  },
);
