---
'@floating-ui/react-dom': patch
---

fix(useFloating): compare DOM elements in middleware options by identity. Changing between two similar elements, such as for `boundary`, no longer throws a "Maximum call stack size exceeded" error or keeps the previous element. Reuse the same element across renders: creating a new one on every render now counts as a change
