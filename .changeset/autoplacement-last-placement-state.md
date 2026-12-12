---
'@floating-ui/core': patch
---

fix(autoPlacement): keep the chosen placement when it is the last candidate and a later middleware (`size`) resets; restart cleanly instead of looping when placement changes mid-evaluation
