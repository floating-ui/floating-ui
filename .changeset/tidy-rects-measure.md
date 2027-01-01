---
'@floating-ui/react-dom': patch
---

fix(useFloating): detect a changed `DOMRect` in middleware options, such as a `boundary` from `getBoundingClientRect()`. Its geometry is not stored in own enumerable keys, so a resized or moved rect was previously treated as unchanged and did not trigger an update
