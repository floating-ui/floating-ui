---
'@floating-ui/react-dom': patch
---

perf(useFloating): reduce size, and avoid an extra render when the middleware changes. Function options without dependencies, such as `offset(() => value)`, now use the function from the latest render on the next update
