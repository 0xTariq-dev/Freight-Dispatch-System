---
name: Askolo data-grid compatibility
description: Version alignment rule for consumers of the shared Askolo ReUI data grid.
---

When an Askolo design-system consumer imports ReUI DataGrid components and supplies TanStack table types, keep the consumer and design system on compatible, aligned versions of `@tanstack/react-table` and `@tanstack/react-virtual`.

**Why:** TypeScript treated the same table interfaces from different package versions as incompatible, causing many errors at the shared-grid boundary.

**How to apply:** Before integrating the shared data grid into another artifact, compare the consumer and design-system dependency versions and align them rather than casting around the mismatch.
