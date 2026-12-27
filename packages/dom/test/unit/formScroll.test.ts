import {vi} from 'vitest';
import {autoUpdate} from '../../src';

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
