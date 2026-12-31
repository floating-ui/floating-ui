import {vi} from 'vitest';
import {autoUpdate, computePosition} from '../../src';

test.runIf(typeof IntersectionObserver === 'function')(
  'tracks outer scrolling when a form control shadows ownerDocument in an iframe',
  () => {
    const wrapper = document.createElement('div');
    wrapper.style.overflow = 'auto';
    const frame = document.createElement('iframe');
    wrapper.append(frame);
    const floating = document.createElement('div');
    document.body.append(wrapper, floating);

    try {
      const doc = frame.contentDocument!;
      doc.body.innerHTML = '<form><input name="ownerDocument"></form>';
      const form = doc.querySelector('form')!;
      const update = vi.fn();
      const cleanup = autoUpdate(
        {
          contextElement: form,
          getBoundingClientRect: () => form.getBoundingClientRect(),
        },
        floating,
        update,
        {elementResize: false, layoutShift: false, ancestorResize: false},
      );
      try {
        update.mockClear();
        wrapper.dispatchEvent(new Event('scroll'));
        expect(update).toHaveBeenCalledTimes(1);
      } finally {
        cleanup();
      }
    } finally {
      wrapper.remove();
      floating.remove();
    }
  },
);

test.runIf(typeof IntersectionObserver === 'function')(
  'positions a floating form in its iframe when a control shadows ownerDocument',
  async () => {
    const frame = document.createElement('iframe');
    frame.style.cssText =
      'position:absolute;left:100px;top:200px;border:2px solid';
    document.body.append(frame);
    try {
      const doc = frame.contentDocument!;
      doc.body.innerHTML = `
        <div style="position:relative">
          <div style="position:absolute;left:40px;top:50px;width:60px;height:20px"></div>
          <form style="position:absolute;width:60px;height:20px;margin:0">
            <input name="ownerDocument">
          </form>
        </div>
      `;
      const reference = doc.querySelector('div > div')!;
      const floating = doc.querySelector('form')!;
      expect(await computePosition(reference, floating)).toMatchObject({
        x: 40,
        y: 70,
      });
    } finally {
      frame.remove();
    }
  },
);
