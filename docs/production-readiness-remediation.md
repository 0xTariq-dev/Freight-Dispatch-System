# Global Express production-readiness remediation

## Purpose

Track the reliability, usability, and portal-organization problems found during the latest review. Work through the stages below before starting additional product features.

This is an initial, non-exhaustive list based on a brief browse. Add newly discovered defects to the relevant stage as they are confirmed. Keep this document current as work is implemented and verified.

## Portal separation baseline

**Decision status: Agreed direction; implementation not started.**

| Decision | Agreed direction |
| --- | --- |
| Application structure | Distinct staff, driver, and customer shells in one application/deployment, sharing the backend and reusable design components. |
| Portal URLs | Use `app`, `drivers`, and `customers` subdomains. The root domain and domain/deployment mapping remain to be confirmed. |
| Sign-in destination | Send users to the home screen for their role. Custom staff roles land in the staff app by default. |
| Staff/driver access | Drivers sign in to the driver portal; admins may switch from the staff app to the driver portal. Custom staff roles remain in the staff app by default. |
| Work ownership | Staff assign shipments from the staff app. Drivers record delivery proof in the driver portal. |
| Staff/driver sign-in | Use the shared staff/driver sign-in identity and session experience. Customer access remains separate. |
| Navigation | Each portal has its own navigation, limited to its workflows and the user's permissions. |
| Existing routes | Replace old routes without redirects. Existing bookmarks and direct links to old paths will no longer work after cutover. |
| Offline-data cutover | Require queued driver work to sync before cutover; drivers then initialize the offline workspace again from the new origin. |

### Shared UI and design-language rules

The portals may have different workflows and navigation, but they must still look and behave like one Global Express product.

- **Keep one visual system.** Use the existing Global Express and Askolo/ReUI design tokens and shared components for typography, colors, spacing, surfaces, borders, radii, shadows, buttons, forms, cards, tables, dialogs, and menus. Extend a shared component when a new portal needs a variant; do not create parallel portal-specific versions of the same control.
- **Keep portal shells distinct, not visually unrelated.** Staff, driver, and customer shells may arrange navigation differently for their jobs, but must share the existing brand, type scale, component styling, and interaction conventions.
- **Preserve both themes.** All portal screens must work in light and dark mode. Dark mode keeps the chosen black/gray palette rather than shifting to a navy/blue theme. Use theme tokens for card surfaces, shadows, status colors, and text contrast.
- **Preserve language direction.** Arabic screens use RTL and English screens use LTR. Use the app's locale/direction context and logical CSS properties; do not hard-code left/right positioning. Translate new visible text and format dates, numbers, and currency using the active locale.
- **Reuse interaction patterns.** Use the shared app toast for transient feedback and the app's ReUI confirmation dialogs for consequential actions. Keep dropdowns anchored to their trigger, and reuse the app's breadcrumb, table, pagination, and form patterns. Do not introduce browser-native confirmation or alert dialogs.
- **Meet the existing responsive and accessibility baseline.** Check keyboard access, visible focus, labels, contrast, touch targets, and mobile layouts. Avoid unintended horizontal overflow; verify the driver PWA's touch and offline states as well as desktop views.
- **Keep shared meaning consistent.** Reuse the established icon for the same action or module across portals; do not use one icon for unrelated concepts. Keep normalized status labels consistent across staff, driver, and customer views.
- **Do not add dependencies or design systems for portal separation.** Prefer the components and libraries already in the app; document an exception before introducing a new UI dependency.

### Preserve existing access rules

- Keep the customer guest tracking and approved-account access flows already defined. Guest tracking remains limited to one verified shipment's status and timeline; customers use their own approved account access for broader capabilities.
- Keep staff and driver authorization enforced by the server, not only by portal navigation or hidden UI.
- Staff sessions share a root-domain cookie only between the app and driver portals. Because a root-domain cookie is sent by browsers to sibling subdomains, the API must ignore staff sessions and deny staff routes on the customer host; customer authentication continues to use its separate portal session.
- Keep the driver workspace installable and offline-capable for assigned active shipments only. Its offline actions and proof files sync when connectivity returns.
- Keep delivery-proof capture in the driver portal. Preserve audited, reason-required admin corrections from the staff app.
- Keep shipment assignment in the staff app; staff should not have to enter the driver portal to assign work.
- Do not expose customer identities, credentials, or records through a staff/driver portal switch.

### Rollout constraints to resolve

- Confirm the domain and deployment can route the chosen subdomains to the shared application, and decide the exact hostnames.
- Define sign-in, session-cookie, callback, CORS, and CSRF behavior across the portal origins without broadening access unnecessarily.
- Browser local storage, service workers, installed PWAs, and the driver's offline vault are origin-specific. Existing offline data will not automatically follow users to a new driver subdomain; plan a safe resync/reinitialization notice before cutover.
- Before removing staff-side proof capture, confirm the driver portal supports all required proof fields and reliably syncs proof before a shipment can be marked delivered. Retain the staff-side admin correction path with its reason and audit record.
- Inventory internal links, saved bookmarks, and user guidance that depend on current routes. Because redirects were declined, update them before removing the old paths.
- Confirm the landing behavior for accounts that carry more than one built-in portal role. Custom staff roles land in the staff app by default; only driver-role accounts enter the driver portal directly.

## Working rules

- Do not treat a reported symptom as a confirmed root cause; investigate it before choosing a fix.
- Preserve current workflows and data unless a change is explicitly required and its impact is understood.
- For each item, record its status, affected areas, implementation notes, and verification before marking it complete.
- Use the app's established notification/toast pattern consistently.
- Do not start unrelated new features until these remediation stages are complete or explicitly reprioritized.

## Status key

- **Not started** — not investigated or implemented.
- **In progress** — actively being investigated or changed.
- **Blocked** — needs a decision or external dependency.
- **Done** — implementation and relevant verification are complete.

## Stages

### Stage 1 — Stabilize permissions, audit history, and server-backed actions

**Status: In progress — host-aware routing and staff/driver boundaries implemented; production subdomain cutover is blocked on the root domain and offline-data migration.**

Resolve issues that can deny access incorrectly, hide or lose operational changes, or make administrative history unreliable.

- [ ] **Permission state intermittently denies module access to an admin.** Trace role/permission loading, caching, and route transitions; ensure admin access is consistent without reloads or revisits.
- [ ] **Audit history is slow and fails to load.** Diagnose the failing request and data compatibility, improve the loading path, and provide useful error handling. Verify that existing history remains accessible.
- [ ] **Driver assignment reports a brief “Failed to fetch” error, then appears assigned later.** Determine whether the write succeeds despite a client timeout or response failure. Make the result unambiguous, prevent accidental duplicate assignments, and make retry behavior safe.

**Stage exit checks**

- Admin access to every permitted module remains correct during navigation and after session refresh.
- Audit history loads for existing records and handles failures without an indefinite spinner.
- A driver assignment produces one clear, authoritative result; retrying cannot create a duplicate assignment.

### Stage 2 — Make driver mode safe and installable

**Status: Not started**

Clarify the PIN-protected local-data behavior, correct the admin experience, and make the driver install flow work.

- [ ] **Driver workspace asks admin accounts for a vault password.** Identify why the driver flow invokes the vault prompt for an admin and define which users and actions actually require it.
- [ ] **PIN setup is followed by an ambiguous assignment failure.** Coordinate this with the server-action issue in Stage 1 and ensure PIN setup does not leave users uncertain about whether work was saved.
- [ ] **Document and implement lost-PIN recovery for local data.** Determine what happens to encrypted or cached data, what can be recovered, and what must be cleared or re-synced. Explain the consequences before destructive recovery steps.
- [ ] **Driver-mode install button does not work.** Diagnose installability and browser/platform behavior; make the install action work where supported and explain when installation is unavailable.

**Stage exit checks**

- Admins are not asked for an unrelated vault credential during routine driver-workspace use.
- Lost-PIN behavior is explicit, safe, and tested; recovery does not silently expose protected local data.
- Driver mode can be installed on supported browsers/devices, with a clear fallback where installation is unsupported.

### Stage 3 — Clarify financial imports and use in-app notifications

**Status: Not started**

Make bank-statement requirements understandable before upload and stop expected dummy-address failures from appearing as email-service errors.

- [ ] **Bank-statement upload does not explain the required statement fields.** Show the accepted file format, required columns/fields, date and amount expectations, and a sample or template before upload. Validate the file with actionable field-level errors.
- [ ] **Email sending fails repeatedly for example customer addresses.** Treat these addresses as demo data; route the relevant user-facing updates through the app's in-app notification experience instead of attempting email delivery to dummy addresses.
- [ ] **Notifications are inconsistent with the app toast.** Standardize transient success, error, warning, and action feedback on the established app toast, respecting app direction and avoiding duplicate/conflicting alerts.

**Stage exit checks**

- Users can tell whether a bank statement is acceptable before importing it and can correct invalid rows.
- Demo workflows do not generate expected failed-email noise.
- The same notification patterns and placement are used across staff, driver, and customer experiences where applicable.

### Stage 4 — Organize the existing portals and align their design

**Status: Not started**

Make the existing staff, driver, and customer experiences feel like parts of one product while keeping their purpose and access boundaries clear.

- [x] **Implement the portal routing foundation.** Host-aware `app`, `drivers`, and `customers` entry points now select their own shell; driver-role users land in the driver portal, custom staff roles remain in staff, and admins have an explicit staff/driver switch. The single-host preview retains `/driver` and `/portal` fallbacks.
- [ ] **Resolve portal-origin rollout constraints before cutover.** Set and verify `PORTAL_ROOT_DOMAIN`, map all three exact subdomains in Replit and DNS, validate shared-session cookies and callbacks in production, and complete a driver offline resync/reinitialization rehearsal. These deployment details cannot be completed until the real root domain is chosen.
- [x] **Separate shipment assignment and proof responsibilities in code.** Staff with delivery-manage access assign active shipments from shipment details; driver workspace assignment controls are removed. Milestones and first proof submission are driver-only; staff can view proof and admins can make audited, reason-required corrections. End-to-end operation still needs a signed-in driver/admin verification pass after portal domains are mapped.
- [ ] **Apply and verify the shared UI and design-language rules across all portals.** The driver workspace now uses app theme tokens and responsive/logical styling; customer and staff screens still need a full visual pass across themes, directions, and device sizes.
- [ ] **Apply the shared UI and design-language rules to every portal.** Reuse the current tokens and components; preserve themes, RTL/LTR behavior, shared feedback patterns, accessibility, responsive layouts, and consistent icon/status meanings.
- [ ] **Driver workspace, customer requests, access control, and customer access use inconsistent design language.** Align layout, navigation, typography, components, responsive behavior, and interaction feedback with the established app design.
- [ ] **Staff, driver, and customer boundaries must remain enforced.** Verify server-side permissions and customer data isolation independently of portal shell and navigation.
- [ ] **Repeated icon usage is confusing.** Inventory duplicated or ambiguous icons, establish consistent meanings, and use the same icon for the same action or module across portals.

**Stage exit checks**

- Users land in the correct portal and can reach only the modules appropriate to their access.
- Staff, driver, and customer portal subdomains serve their intended shells; old routes are removed only after affected links and offline-data users are accounted for.
- Staff can assign shipments without entering driver mode; drivers can submit required proof from their own portal; admin corrections remain auditable.
- All three portals pass the shared design checks in Arabic/RTL and English/LTR, light and dark themes, and desktop and mobile layouts.
- The three portals share the app's visual and interaction language while preserving role-specific navigation.
- Icon meaning is consistent and does not rely on context to distinguish unrelated actions.

### Stage 5 — Sweep for remaining interface defects and verify readiness

**Status: Not started**

Address the broader visual and interaction defects found during hands-on use and verify the app end to end.

- [ ] **Additional UI glitches remain undiscovered.** Conduct a systematic pass across desktop and mobile, light and dark themes, RTL and LTR, empty/loading/error states, and staff/driver/customer workflows. Add each confirmed defect to this tracker.
- [ ] **Regression and production-readiness verification.** Verify the repaired permission, assignment, PIN recovery, install, statement import, audit, notification, and portal-navigation flows. Run the project's relevant type checks, tests, and production build checks.

**Stage exit checks**

- No known blocking defects remain in the reported workflows.
- Each completed item has evidence of verification, including relevant role, device, theme, and direction coverage.
- Remaining limitations and external dependencies are documented rather than presented as working behavior.

## Review log

| Date | Update |
| --- | --- |
| 2026-11-01 | Created from the latest user review. All stages are not started; root causes are not yet confirmed. |
| 2026-11-01 | Added the agreed portal separation baseline and rollout constraints: shared app with distinct shells, separate subdomains, role-based landing, admin-only staff/driver switching, portal-specific navigation, and no redirects from old routes. |
| 2026-11-01 | Confirmed `app`, `drivers`, and `customers` host labels; staff-default landing for custom roles; shared staff/driver sign-in; sync-before-reinitialize offline cutover; staff-owned shipment assignment; and driver-owned proof capture. |
| 2026-11-01 | Added shared design-language rules for tokens/components, themes, RTL/LTR, interactions, responsive accessibility, icons, and cross-portal status consistency. |
| 2026-11-01 | Implemented host-aware portal entry routing, role-based landing, the admin portal switch, staff-side driver assignment, driver-only milestone/initial-proof APIs, admin proof correction boundaries, app/driver-only session-cookie sharing, customer-host API isolation, and trusted-origin/CORS plus unsafe-request origin checks. API/app typechecks and builds pass; `/api/healthz` returns OK; public customer and unauthenticated driver screens were visually checked on mobile and desktop. Signed-in role flows and real subdomain/offline cutover remain unverified because they require authentication and the chosen root domain. |
