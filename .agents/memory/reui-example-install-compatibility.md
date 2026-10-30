---
name: ReUI example install compatibility
description: Check generated ReUI example imports against the freight app's existing component dependencies.
---

When installing ReUI examples into Freight Manager, verify generated imports and dependencies against the app's existing UI stack before keeping new packages. The breadcrumb installer generated a combined Radix import/API and a standalone class helper dependency that did not match this app's installed `@radix-ui/react-slot` API.

**Why:** The generated code failed typechecking until its Slot API was adapted, and keeping the helper package would have increased the app footprint unnecessarily.

**How to apply:** After `shadcn add @reui/...`, inspect the generated component's imports. Prefer adapting to already-installed dependencies when the API is compatible; retain new packages only when the example requires them.
