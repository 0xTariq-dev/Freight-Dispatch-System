---
name: Artifact unregistration
description: Removing a registered artifact while preserving code needed by other apps.
---

Decouple all consumers before removing a registered artifact. The available artifact tools support creation, listing, presenting, and validated manifest replacement, but do not expose an unregister/delete action. Direct edits or deletion of a registered artifact manifest are blocked.

**Why:** Removing the source package alone would leave a broken artifact registration; bypassing the manifest guard is not supported.

**How to apply:** Copy used components into their consumers, remove their workspace dependency links, verify they still build, then ask the user to remove the now-unused registration through workspace artifact controls.
