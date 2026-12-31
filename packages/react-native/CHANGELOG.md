# @floating-ui/react-native

## 0.10.11

### Patch Changes

- fix: detect overflow against the viewport when the floating element's parent isn't at the viewport origin or is inside a `ScrollView`, and position correctly inside a nested `offsetParent` with `sameScrollView: false`
- Fix `sameScrollView: false` double-counting the status bar on Android with React Native 0.86+ and edge-to-edge enabled, where `measureInWindow` already includes it.
- Update dependencies: `@floating-ui/core@1.8.2`

## 0.10.10

### Patch Changes

- fix: support explicit `undefined` for optional properties with `exactOptionalPropertyTypes`
- Update dependencies: `@floating-ui/core@1.8.0`

## 0.10.9

### Patch Changes

- fix(react): avoid duplicate `options` key warning in reactive middleware wrappers

## 0.10.8

### Patch Changes

- fix(react-native): use window dimensions for clipping rect across platforms, improving middleware overflow behavior on web/iOS and avoiding oversized clipping rects on Android.

## 0.10.7

### Patch Changes

- fix: correctly calculate y-coordinate on Android

## 0.10.6

### Patch Changes

- fix(types): re-export all missing core types
- feat: support dependency array as a second argument of all middleware. This ensures stateful options can be kept reactive when making them derived (passing a function that returns the options):

```js
const [value, setValue] = React.useState(0);

const offset1 = offset(value); // reactive
const offset2 = offset(() => value); // NOT reactive
const offset3 = offset(() => value, [value]); // reactive
```

This also includes `size`'s `apply` function:

```js
size(
  {
    apply() {
      value; // reactive
    },
  },
  [value],
);
```

## 0.10.5

### Patch Changes

- fix(types): replace `React_2` with `React` in generated .d.ts files

## 0.10.4

### Patch Changes

- Update dependencies: `@floating-ui/core@1.6.0`

## 0.10.3

### Patch Changes

- 7d201f7: fix: check for virtual elements when measuring

## 0.10.2

### Patch Changes

- 4c04669: chore: exports .d.mts types, solves #2472
- Updated dependencies [4c04669]
  - @floating-ui/core@1.5.3
