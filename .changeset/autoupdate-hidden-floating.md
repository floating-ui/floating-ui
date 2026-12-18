---
'@floating-ui/dom': patch
---

fix(autoUpdate): skip the `ResizeObserver` update when the floating element is hidden (`display: none`), avoiding a "ResizeObserver loop" report from the final hide-triggered update; showing it again still updates
