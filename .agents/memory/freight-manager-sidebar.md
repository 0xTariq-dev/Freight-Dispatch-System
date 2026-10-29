---
name: Freight Manager sidebar
description: Product owner's sidebar and workspace layout requirements.
---

Freight Manager's desktop layout should start with the sidebar pinned on the right and show the workspace to its left. The sidebar blends into the surrounding background and stays fixed while page content scrolls. Keep its navigation and logout icons on the right in the Arabic layout; place the brand icon at the right of its name. Replace the system-status block with the signed-in user's database-backed avatar and name. The brand mark is normally shown in the toggle button; while the pointer hovers the sidebar, show the panel-toggle icon. Use a distinct outline icon when the sidebar is collapsed and animate its left panel fill only when the sidebar is expanded; synchronize that fill transition with the sidebar's show/hide motion. Do not show the same filled glyph for both states. The same button toggles pin state; there is no separate pin icon. Unpinning collapses it immediately to a centered icon rail; when it expands on hover or keyboard focus, the grid should reserve its expanded width rather than overlap the workspace. Pointer exit should collapse it without requiring a click. The outer shell and sidebar have no framing border. Retain a drawer-style sidebar that enters from the right on phones.

**Why:** The product owner reported that the toggle kept showing the same filled icon for both sidebar states and requested a distinct animated fill state.

**How to apply:** Preserve these behaviors when changing the app shell, navigation, or responsive layout; use Askolo design-system tokens and components.
