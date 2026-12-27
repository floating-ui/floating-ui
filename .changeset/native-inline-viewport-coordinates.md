---
'@floating-ui/react-native': patch
---

fix: detect overflow against the viewport when the floating element's parent isn't at the viewport origin or is inside a `ScrollView`, and position correctly inside a nested `offsetParent` with `sameScrollView: false`
