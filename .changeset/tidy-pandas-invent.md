---
'@floating-ui/react-native': patch
---

Fix `sameScrollView: false` double-counting the status bar on Android with React Native 0.86+ and edge-to-edge enabled, where `measureInWindow` already includes it.
