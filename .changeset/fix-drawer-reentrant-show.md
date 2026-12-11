---
"@ui-sdk/core": patch
---

A controlled Dialog or Drawer whose content binds before `setOptions` runs now delivers the followed `open` state before showing, instead of re-entering `show` mid-attach and nesting under itself. Unmounting a nested dialog's content while open also removes it from its parent's stack.
