import {beforeEach, describe, expect, it, vi} from 'vitest';

const rnMock = vi.hoisted(() => ({
  os: 'android',
  constants: {
    reactNativeVersion: {major: 0, minor: 88, patch: 1},
  } as
    | {reactNativeVersion: {major: number; minor: number; patch: number}}
    | undefined,
  statusBarHeight: 77,
  isEdgeToEdge: true as boolean | undefined,
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rnMock.os;
    },
    get constants() {
      return rnMock.constants;
    },
  },
  StatusBar: {
    get currentHeight() {
      return rnMock.statusBarHeight;
    },
  },
  NativeModules: {
    DeviceInfo: {
      getConstants: () => ({isEdgeToEdge: rnMock.isEdgeToEdge}),
    },
  },
  Dimensions: {get: () => ({width: 1440, height: 2560})},
}));

// `createPlatform` reads `Platform` at import time, so each scenario needs
// a fresh import after updating the mock.
async function loadCreatePlatform() {
  vi.resetModules();
  const {createPlatform} = await import('../../src/createPlatform');
  return createPlatform;
}

function makeView(measureY: number) {
  return {
    measure(cb: (x: number, y: number, w: number, h: number) => void) {
      cb(0, measureY, 100, 20);
    },
    measureInWindow(cb: (x: number, y: number, w: number, h: number) => void) {
      cb(0, measureY, 100, 20);
    },
  };
}

async function getReferenceY({
  major,
  minor,
  patch,
  os = 'android',
  constants = true,
  sameScrollView = false,
  ...rest
}: {
  major: number;
  minor: number;
  patch: number;
  os?: string;
  constants?: boolean;
  sameScrollView?: boolean;
  isEdgeToEdge?: boolean | undefined;
}) {
  rnMock.isEdgeToEdge = 'isEdgeToEdge' in rest ? rest.isEdgeToEdge : true;
  rnMock.os = os;
  rnMock.constants = constants
    ? {reactNativeVersion: {major, minor, patch}}
    : undefined;
  const createPlatform = await loadCreatePlatform();
  const platform = createPlatform({
    offsetParent: null as never,
    sameScrollView,
    scrollOffsets: {x: 0, y: 0},
  });
  const floating = {
    measure(cb: (x: number, y: number, w: number, h: number) => void) {
      cb(0, 0, 100, 50);
    },
  };
  const {reference} = await platform.getElementRects({
    reference: makeView(153) as never,
    floating: floating as never,
    strategy: 'absolute',
  });
  return reference.y;
}

describe('createPlatform getElementRects (floating-ui#3543)', () => {
  beforeEach(() => {
    rnMock.os = 'android';
    rnMock.constants = {reactNativeVersion: {major: 0, minor: 88, patch: 1}};
    rnMock.statusBarHeight = 77;
    rnMock.isEdgeToEdge = true;
  });

  it('does not add StatusBar.currentHeight on RN 0.88 (measureInWindow already includes it)', async () => {
    await expect(getReferenceY({major: 0, minor: 88, patch: 1})).resolves.toBe(
      153,
    );
  });

  it('does not add StatusBar.currentHeight on RN 0.86 (boundary)', async () => {
    await expect(getReferenceY({major: 0, minor: 86, patch: 0})).resolves.toBe(
      153,
    );
  });

  it('still adds StatusBar.currentHeight on RN 0.86+ without edge-to-edge', async () => {
    await expect(
      getReferenceY({major: 0, minor: 86, patch: 0, isEdgeToEdge: false}),
    ).resolves.toBe(230);
  });

  it('still adds StatusBar.currentHeight on RN 0.88 when the edge-to-edge flag is unavailable', async () => {
    await expect(
      getReferenceY({major: 0, minor: 88, patch: 1, isEdgeToEdge: undefined}),
    ).resolves.toBe(230);
  });

  it('still adds StatusBar.currentHeight on RN 0.85', async () => {
    await expect(getReferenceY({major: 0, minor: 85, patch: 0})).resolves.toBe(
      230,
    );
  });

  it('still adds StatusBar.currentHeight when the RN version is unavailable', async () => {
    await expect(
      getReferenceY({major: 0, minor: 88, patch: 1, constants: false}),
    ).resolves.toBe(230);
  });

  it('does not adjust when sameScrollView is true', async () => {
    await expect(
      getReferenceY({major: 0, minor: 88, patch: 1, sameScrollView: true}),
    ).resolves.toBe(153);
  });

  it('does not adjust on iOS', async () => {
    await expect(
      getReferenceY({major: 0, minor: 88, patch: 1, os: 'ios'}),
    ).resolves.toBe(153);
  });
});
