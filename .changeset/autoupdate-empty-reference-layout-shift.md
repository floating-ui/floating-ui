---
'@floating-ui/dom': patch
---

fix(autoUpdate): detect layout shifts after the reference is resized, including when it was initially empty or hidden, and stop observing when an update calls cleanup
