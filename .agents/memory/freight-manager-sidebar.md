---
name: Freight Manager sidebar
description: Product owner's sidebar and workspace layout requirements.
---

Freight Manager's desktop layout should start with the sidebar pinned on the right and show the workspace to its left. The sidebar blends into the surrounding background and stays fixed while page content scrolls. Align its navigation, brand, status, and logout icons on the right in the Arabic layout. Use the panel icon itself as the animated sidebar toggle, alongside the dedicated pin control. Unpinning collapses it immediately to an icon rail; when it expands on hover or keyboard focus, the grid should reserve its expanded width rather than overlap the workspace. Pointer exit should collapse it without requiring a click. The outer shell and sidebar have no framing border. Retain a drawer-style sidebar that enters from the right on phones.

**Why:** The product owner requested this interaction and layout for Freight Manager.

**How to apply:** Preserve these behaviors when changing the app shell, navigation, or responsive layout; use Askolo design-system tokens and components.
