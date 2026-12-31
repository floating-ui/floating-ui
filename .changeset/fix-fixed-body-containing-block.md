---
'@floating-ui/utils': patch
'@floating-ui/dom': patch
---

fix(getContainingBlock): treat a `<body>` with `transform`, `filter` or other containing-block properties as the containing block of `position: fixed` elements
