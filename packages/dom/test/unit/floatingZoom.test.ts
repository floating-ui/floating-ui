import {computePosition} from '../../src';

function rect(el: Element) {
  return el.getBoundingClientRect();
}

test('anchors an absolutely positioned floating element that has its own CSS zoom', async () => {
  const wrap = document.createElement('div');
  wrap.style.position = 'relative';
  wrap.style.margin = '40px';
  wrap.style.height = '400px';

  const reference = document.createElement('div');
  reference.style.position = 'absolute';
  reference.style.left = '200px';
  reference.style.top = '200px';
  reference.style.width = '80px';
  reference.style.height = '30px';

  const floating = document.createElement('div');
  floating.style.position = 'absolute';
  floating.style.width = '60px';
  floating.style.height = '20px';
  floating.style.zoom = '1.5';

  wrap.append(reference, floating);
  document.body.append(wrap);

  try {
    const {x, y} = await computePosition(reference, floating, {
      placement: 'bottom-start',
      strategy: 'absolute',
    });
    floating.style.left = x + 'px';
    floating.style.top = y + 'px';

    const rr = rect(reference);
    const fr = rect(floating);
    expect(fr.left - rr.left).toBeCloseTo(0, 1);
    expect(fr.top - rr.bottom).toBeCloseTo(0, 1);

    const centered = await computePosition(reference, floating, {
      placement: 'bottom',
      strategy: 'absolute',
    });
    floating.style.left = centered.x + 'px';
    floating.style.top = centered.y + 'px';
    const rr2 = rect(reference);
    const fr2 = rect(floating);
    expect((fr2.left + fr2.right) / 2 - (rr2.left + rr2.right) / 2).toBeCloseTo(
      0,
      1,
    );
    expect(fr2.top - rr2.bottom).toBeCloseTo(0, 1);
  } finally {
    wrap.remove();
  }
});

test('keeps absolute anchoring when an ancestor supplies the same CSS zoom', async () => {
  const wrap = document.createElement('div');
  wrap.style.position = 'relative';
  wrap.style.margin = '40px';
  wrap.style.height = '400px';
  wrap.style.zoom = '1.5';

  const reference = document.createElement('div');
  reference.style.position = 'absolute';
  reference.style.left = '200px';
  reference.style.top = '200px';
  reference.style.width = '80px';
  reference.style.height = '30px';

  const floating = document.createElement('div');
  floating.style.position = 'absolute';
  floating.style.width = '60px';
  floating.style.height = '20px';

  wrap.append(reference, floating);
  document.body.append(wrap);

  try {
    const {x, y} = await computePosition(reference, floating, {
      placement: 'bottom-start',
      strategy: 'absolute',
    });
    floating.style.left = x + 'px';
    floating.style.top = y + 'px';

    const rr = rect(reference);
    const fr = rect(floating);
    expect(fr.left - rr.left).toBeCloseTo(0, 1);
    expect(fr.top - rr.bottom).toBeCloseTo(0, 1);
  } finally {
    wrap.remove();
  }
});
