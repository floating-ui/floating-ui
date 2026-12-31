import {getOverflowAncestors} from '../src/dom';

test('returns all overflow ancestors', () => {
  const overflowScroll = document.createElement('div');
  overflowScroll.style.overflow = 'scroll';
  const overflowHidden = document.createElement('div');
  overflowHidden.style.overflow = 'hidden';
  const test = document.createElement('div');

  overflowScroll.append(overflowHidden);
  overflowHidden.append(test);

  expect(getOverflowAncestors(test)).toEqual([
    overflowHidden,
    overflowScroll,
    window,
  ]);
});

test('does not treat display: inline elements as overflow ancestors', () => {
  const overflowScroll = document.createElement('div');
  overflowScroll.style.overflow = 'scroll';
  overflowScroll.style.display = 'inline';
  const overflowHidden = document.createElement('div');
  overflowHidden.style.overflow = 'hidden';
  overflowHidden.style.display = 'inline';
  const test = document.createElement('div');

  overflowScroll.append(overflowHidden);
  overflowHidden.append(test);

  expect(getOverflowAncestors(test)).toEqual([window]);
});

test('does not treat display: contents elements as overflow ancestors', () => {
  const overflowScroll = document.createElement('div');
  overflowScroll.style.overflow = 'scroll';
  overflowScroll.style.display = 'contents';
  const overflowHidden = document.createElement('div');
  overflowHidden.style.overflow = 'hidden';
  overflowHidden.style.display = 'contents';
  const test = document.createElement('div');

  overflowScroll.append(overflowHidden);
  overflowHidden.append(test);

  expect(getOverflowAncestors(test)).toEqual([window]);
});

test('does treat display: inline-block elements as overflow ancestors', () => {
  const overflowScroll = document.createElement('div');
  overflowScroll.style.overflow = 'scroll';
  overflowScroll.style.display = 'inline-block';
  const overflowHidden = document.createElement('div');
  overflowHidden.style.overflow = 'hidden';
  overflowHidden.style.display = 'inline-block';
  const test = document.createElement('div');

  overflowScroll.append(overflowHidden);
  overflowHidden.append(test);

  expect(getOverflowAncestors(test)).toEqual([
    overflowHidden,
    overflowScroll,
    window,
  ]);
});

test('returns overflow ancestors in iframe parents', () => {
  const scroll = document.createElement('div');
  scroll.style.overflow = 'scroll';
  const iframe = document.createElement('iframe');
  const test = document.createElement('div');

  document.body.append(scroll);
  scroll.append(iframe);
  expect(iframe.contentDocument).not.toBeNull();
  iframe.contentDocument?.body.append(test);

  expect(getOverflowAncestors(test)).toEqual([
    iframe.contentWindow,
    scroll,
    window,
  ]);
});

test('handles documents without a body', () => {
  const iframe = document.createElement('iframe');
  document.body.append(iframe);

  expect(iframe.contentDocument).not.toBeNull();
  const contentDocument = iframe.contentDocument!;

  contentDocument.body.remove();

  const test = contentDocument.createElement('div');
  contentDocument.documentElement.append(test);

  expect(getOverflowAncestors(test)).toEqual([iframe.contentWindow, window]);

  iframe.remove();
});

test('handles nodes inside template content without a document element', () => {
  const template = document.createElement('template');
  template.innerHTML = '<div style="overflow: scroll"><span></span></div>';
  const scroll = template.content.firstElementChild!;

  expect(getOverflowAncestors(scroll.firstElementChild!)).toEqual([
    scroll,
    window,
  ]);
});

test.each([
  ['contain', 'paint'],
  ['contain', 'content'],
  ['contain', 'strict'],
  ['contain', 'layout paint'],
])('treats %s: %s elements as overflow ancestors', (property, value) => {
  const clip = document.createElement('div');
  clip.style.setProperty(property, value);
  const test = document.createElement('div');

  clip.append(test);

  expect(getOverflowAncestors(test)).toEqual([clip, window]);
});

test.each([
  ['contain', 'layout'],
  ['contain', 'size'],
  ['contain', 'style'],
])(
  'does not treat %s: %s elements as overflow ancestors',
  (property, value) => {
    const noClip = document.createElement('div');
    noClip.style.setProperty(property, value);
    const test = document.createElement('div');

    noClip.append(test);

    expect(getOverflowAncestors(test)).toEqual([window]);
  },
);

test('does not treat display: inline contain: paint elements as overflow ancestors', () => {
  const clip = document.createElement('div');
  clip.style.contain = 'paint';
  clip.style.display = 'inline';
  const test = document.createElement('div');

  clip.append(test);

  expect(getOverflowAncestors(test)).toEqual([window]);
});

test.each([
  ['tr', 'table-row'],
  ['tbody', 'table-row-group'],
  ['thead', 'table-header-group'],
  ['tfoot', 'table-footer-group'],
])(
  'does not treat contain: paint %s (%s) elements as overflow ancestors',
  (tagName, display) => {
    [document.createElement(tagName), document.createElement('div')].forEach(
      (noClip) => {
        noClip.style.display = display;
        noClip.style.contain = 'paint';
        const test = document.createElement('div');

        noClip.append(test);

        expect(getOverflowAncestors(test)).toEqual([window]);
      },
    );
  },
);

test.each(['td', 'th'])(
  'treats contain: paint %s elements as overflow ancestors',
  (tagName) => {
    const clip = document.createElement(tagName);
    clip.style.display = 'table-cell';
    clip.style.contain = 'paint';
    const test = document.createElement('div');

    clip.append(test);

    expect(getOverflowAncestors(test)).toEqual([clip, window]);
  },
);
