import {computePosition, flip} from '../../src';

// jsdom has no layout.
test.runIf(typeof IntersectionObserver === 'function')(
  'does not flip an element that fits exactly in a scaled container',
  async () => {
    const container = document.createElement('div');
    container.style.cssText =
      'position:absolute;left:0;top:10px;width:200px;height:150px;overflow:hidden;transform:scale(1.1);transform-origin:0 0';
    const reference = document.createElement('div');
    reference.style.cssText =
      'position:absolute;left:0;top:80px;width:20px;height:20px';
    const floating = document.createElement('div');
    floating.style.cssText =
      'position:absolute;left:0;top:0;width:20px;height:50px';
    container.append(reference, floating);
    document.body.append(container);

    try {
      const position = () =>
        computePosition(reference, floating, {middleware: [flip()]});
      expect(await position()).toMatchObject({y: 100, placement: 'bottom'});
      reference.style.top = '80.25px';
      expect((await position()).placement).toBe('top');
    } finally {
      container.remove();
    }
  },
);
