---
'@floating-ui/dom': patch
---

fix(autoUpdate): observe both the content and border boxes so padding or border changes trigger an update in either `box-sizing` mode. A single box missed changes confined to the other one; the two observers are coalesced so a resize still updates once.
