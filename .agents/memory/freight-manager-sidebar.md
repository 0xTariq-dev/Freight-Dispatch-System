---
name: Freight Manager sidebar
description: Product owner's sidebar and workspace layout requirements.
---

Freight Manager's desktop layout should start with the sidebar pinned on the right and show the workspace to its left. The sidebar blends into the surrounding background and stays fixed while page content scrolls. Keep its navigation and logout icons on the right in the Arabic layout; place the brand icon at the right of its name. Replace the system-status block with the signed-in user's database-backed avatar and name. The brand mark is normally shown in the toggle button; show the panel-toggle icon only while the pointer hovers the sidebar. The same button toggles pin state; there is no separate pin icon. Unpinning collapses it immediately to a centered icon rail; when it expands on hover or keyboard focus, the grid should reserve its expanded width rather than overlap the workspace. Pointer exit should collapse it without requiring a click. The outer shell and sidebar have no framing border. Retain a drawer-style sidebar that enters from the right on phones.

**Why:** The product owner requested this interaction and layout for Freight Manager.

**How to apply:** Preserve these behaviors when changing the app shell, navigation, or responsive layout; use Askolo design-system tokens and components.
