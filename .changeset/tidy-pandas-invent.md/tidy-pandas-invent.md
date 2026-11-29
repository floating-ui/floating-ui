---
'@floating-ui/react-native': patch
---

Fix `sameScrollView: false` double-counting the status bar on Android with React Native 0.86+, where `measureInWindow` already includes it.



