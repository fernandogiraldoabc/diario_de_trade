---
name: Image-action media queries
description: Guidance for keeping image action controls accessible across desktop, keyboard, and touch contexts.
---

For image action controls, do not rely exclusively on framework hover variants when the controls must also be validated in browser environments that can synthesize `:hover` without reporting `hover: hover`. Use a component-scoped hover selector and direct focus styling, while reserving always-visible controls for `(hover: none) and (pointer: coarse)`.

**Why:** Utility hover variants may be emitted behind a hover-capability media query. That can leave an otherwise hoverable desktop test environment without a reveal state, or make controls permanently visible if the touch rule is too broad.

**How to apply:** When changing image-control affordances, verify idle, hover, keyboard-focus, and touch states separately. Keep the image pixels untouched by these state changes and use focus styles on the actual action group as well as its container.