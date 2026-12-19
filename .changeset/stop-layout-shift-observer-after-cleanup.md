---
'@floating-ui/dom': patch
---

Stop `autoUpdate` from creating a new layout shift observer when its update callback calls the cleanup function.
