# @floating-ui/vue

## 2.0.2

### Patch Changes

- Initialize positioning and `whileElementsMounted` when the element refs are already populated when `useFloating` is called. Clean up the attachment even if its callback synchronously disposes the owning scope.
- Update dependencies: `@floating-ui/dom@1.8.1`, `@floating-ui/utils@0.2.13`

## 2.0.1

### Patch Changes

- fix: support explicit `undefined` for optional properties with `exactOptionalPropertyTypes`
- Update dependencies: `@floating-ui/dom@1.8.0`, `@floating-ui/utils@0.2.12`

## 2.0.0

### Major Changes

- breaking: drop the abandoned and soon-to-be-deprecated `vue-demi` package (see [Deprecation Warning](https://github.com/vueuse/vue-demi/pull/270)), ending support for Vue 2 and Vue <3.3.0

## 1.1.11

### Patch Changes

- Update dependencies: `@floating-ui/dom@1.7.6`, `@floating-ui/utils@0.2.11`

## 1.1.10

### Patch Changes

- Update dependencies: `@floating-ui/dom@1.7.5`

## 1.1.9

### Patch Changes

- Update dependencies: `@floating-ui/dom@1.7.4`

## 1.1.8

### Patch Changes

- Update dependencies: `@floating-ui/dom@1.7.3`

## 1.1.7

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.10`, `@floating-ui/dom@1.7.2`

## 1.1.6

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.9`

## 1.1.5

### Patch Changes

- fix(useFloating): avoid setting `isPositioned` to true when `open` is false
- Update dependencies: `@floating-ui/utils@0.2.8`

## 1.1.4

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.7`

## 1.1.3

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.6`

## 1.1.2

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.5`

## 1.1.1

### Patch Changes

- fix: ensure `MaybeReadonlyRefOrGetter` works in earlier versions of Vue

## 1.1.0

### Minor Changes

- feat: support `MaybeReadonlyRefOrGetter` in `useFloating`

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.4`

## 1.0.7

### Patch Changes

- Update dependencies: `@floating-ui/utils@0.2.3`

## 1.0.6

### Patch Changes

- Update dependencies: `@floating-ui/dom@1.6.1`

## 1.0.5

### Patch Changes

- Update dependencies: `@floating-ui/dom@1.6.0`

## 1.0.4

### Patch Changes

- de70c04: fix: change `isComponentPublicInstance` implementation

## 1.0.3

### Patch Changes

- 4c04669: chore: exports .d.mts types, solves #2472
- 62a5242: fix: do not throw when component type reference or floating renders nothing
- Updated dependencies [4c04669]
- Updated dependencies [0d18e37]
- Updated dependencies [afb7e5e]
  - @floating-ui/utils@0.2.0
  - @floating-ui/dom@1.5.4
