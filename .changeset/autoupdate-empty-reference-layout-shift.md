---
'@floating-ui/dom': patch
---

Start watching the reference for layout shifts in `autoUpdate` once it gets a size, if it was empty (zero width or height, or `display: none`) when `autoUpdate` was set up.
