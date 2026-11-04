# Global Express production-readiness remediation

## Purpose

Track the reliability, usability, and portal-organization problems found during the latest review. Work through the stages below before starting additional product features.

This is an initial, non-exhaustive list based on a brief browse. Add newly discovered defects to the relevant stage as they are confirmed. Keep this document current as work is implemented and verified.

## Portal separation baseline

**Decision status: Agreed direction; path-based routing and local verification implemented. A custom domain is optional; the published Replit domain is sufficient.**

| Decision | Agreed direction |
| --- | --- |
| Application structure | Distinct staff, driver, and customer shells in one application/deployment, sharing the backend and reusable design components. |
| Portal URLs | Use staff `/`, drivers `/driver`, and customers `/portal` on every connected domain. `https://global-express.replit.app` is the published and configured canonical host. A custom domain is optional. |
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
- Staff sessions use host-only cookies across staff and driver paths on the current host. Customer sign-in uses a separate session, and customer API endpoints skip staff-session loading. API route boundaries are path-based after the request host passes the connected-domain allowlist.
- Keep the driver workspace installable and offline-capable for assigned active shipments only. Its offline actions and proof files sync when connectivity returns.
- Keep delivery-proof capture in the driver portal. Preserve audited, reason-required admin corrections from the staff app.
- Keep shipment assignment in the staff app; staff should not have to enter the driver portal to assign work.
- Do not expose customer identities, credentials, or records through a staff/driver portal switch.

### Rollout constraints to resolve

- A custom domain is optional. If one is connected in Replit Publishing → Domains, it serves the same portal paths; no portal-specific subdomains are required.
- Define sign-in, session-cookie, callback, CORS, and CSRF behavior for each connected host without using hostnames to select portals or broadening access unnecessarily.
- **Implemented — offline-data cutover guard.** The old driver origin keeps its queue and proof media until sync finishes and blocks the move link while queued actions remain. The destination explains that encrypted browser data does not transfer and requires drivers to confirm the previous queue is clear (or that they have no old offline workspace) before enabling a device-managed vault. Failed and partial syncs keep unsent actions and proof media for retry. The configured cutover target must be a live host; a custom domain is not required.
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

**Status: Done for local verification — permission, audit, and assignment regressions pass targeted browser/API checks. A live published session and production-scale audit benchmark were not tested.**

Resolve issues that can deny access incorrectly, hide or lose operational changes, or make administrative history unreliable.

- [x] **Permission state intermittently denies module access to an admin.** The shared auth provider aborts its pending initial `/api/auth/user` request when sign-in supplies the current user, preventing a late session response from replacing that user's role and permissions. Browser coverage verifies SPA navigation and a full refresh after a delayed stale response.
- [x] **Audit history is slow and fails to load.** The unfiltered count avoids joining user rows; responses are non-cacheable and query duration is logged without search terms. API coverage verifies a paginated event response and no-store behavior; browser coverage verifies retry after service failures. The current development database has 9 events; the page query's measured execution time was 0.36 ms and count query 0.11 ms, so this is not a production-scale benchmark.
- [x] **Driver assignment confirmation can fail after a saved update.** The UI refreshes delivery state after an ambiguous response and reports whether the assignment was confirmed. Browser coverage verifies an explicit retry; an API/database test repeats the same assignment and confirms it creates only one audit event.

**Stage exit checks**

- [x] Admin access remains correct through permitted navigation and after session refresh in local browser tests.
- [x] Audit history returns paginated records and handles failures with a retry state; only the small development dataset was measured.
- [x] A driver assignment produces a clear result after retry; repeating the same assignment does not create a duplicate audit event.

### Stage 2 — Make driver mode safe and installable

**Status: In progress — driver vault, assignment retry, PWA install flow, and production-preview offline startup pass local verification; native installation on a physical device remains unverified.**

Remove driver-created PINs from local offline data, correct the admin experience, and make the driver install flow work.

- [x] **Remove PIN prompts from the driver workspace.** Offline access now uses a device-managed key; no driver-created PIN is requested.
- [x] **Verify device-managed vault setup does not cause an ambiguous assignment failure.** Browser coverage initializes an admin's device vault before staff-side assignment; the failed assignment can be retried and confirmed from refreshed shipment data.
- [x] **Remove legacy PIN recovery.** After online validation, the matching driver's obsolete local PIN cache is cleared; synced server records remain unchanged. Another driver's vault is preserved until that driver signs in and completes handoff.
- [x] **Driver-mode install button does not work.** The app captures the browser install event before the lazy driver page mounts, serves 192px and 512px branded PWA icons, reports install results, and gives browser-specific guidance when native installation is unavailable. The production service worker now installs and caches the driver shell and assets for offline reload.

Production-preview verification confirmed the root-scoped service worker activates and a cached driver workspace reloads while offline. Automated tests simulate the browser install event; they cannot verify the native install prompt or final installed-app launch on a physical browser/device.

**Stage exit checks**

- Drivers and admins do not create or enter a PIN for offline access.
- The obsolete local PIN cache is cleared only after online validation and only for its owning driver; server data remains intact.
- A different driver's offline vault is preserved, and device handoff remains blocked until queued work syncs.
- Driver mode can be installed on supported browsers/devices, with a clear fallback where installation is unsupported.

### Stage 3 — Clarify financial imports and use in-app notifications

**Status: In progress — the statement format is documented before import; row-level validation and notification routing remain.**

Make bank-statement requirements understandable before upload and stop expected dummy-address failures from appearing as email-service errors.

- [~] **Bank-statement upload does not explain the required statement fields.** The import screen now lists required `date`, `amount`, and `reference` columns, accepted aliases, optional fields, default currency, row limits, and a sample header. Validate actual files with actionable field-level errors.
- [ ] **Email sending fails repeatedly for example customer addresses.** Treat these addresses as demo data; route the relevant user-facing updates through the app's in-app notification experience instead of attempting email delivery to dummy addresses.
- [ ] **Notifications are inconsistent with the app toast.** Standardize transient success, error, warning, and action feedback on the established app toast, respecting app direction and avoiding duplicate/conflicting alerts.

**Stage exit checks**

- Users can tell whether a bank statement is acceptable before importing it and can correct invalid rows.
- Demo workflows do not generate expected failed-email noise.
- The same notification patterns and placement are used across staff, driver, and customer experiences where applicable.

### Stage 4 — Organize the existing portals and align their design

**Status: In progress — path-based routing and the Replit published host are configured; real-device verification and the cross-portal design pass remain.**

Make the existing staff, driver, and customer experiences feel like parts of one product while keeping their purpose and access boundaries clear.

- [x] **Implement the portal routing foundation.** Path-based staff `/`, driver `/driver`, and customer `/portal` entry points select their own shells on any trusted connected host; driver-role users land at `/driver`, custom staff roles remain in staff, and admins have an explicit staff/driver switch.
- [x] **Protect queued driver work during origin changes.** Detect queued milestone updates and proof media on the old origin, block its cutover link until the queue is empty, explain origin-specific vault storage on the new origin, and require explicit confirmation before device-managed vault setup.
- [x] **Point the driver cutover link at the chosen live host.** `PORTAL_CANONICAL_HOST=global-express.replit.app` matches the published Replit host; a custom domain is optional. Live sign-in and installed-PWA reinitialization remain part of release verification.
- [x] **Separate shipment assignment and proof responsibilities in code.** Staff with delivery-manage access assign active shipments from shipment details; driver workspace assignment controls are removed. Milestones and first proof submission are driver-only; staff can view proof and admins can make audited, reason-required corrections. End-to-end operation still needs a signed-in driver/admin verification pass after portal domains are mapped.
- [ ] **Apply and verify the shared UI and design-language rules across all portals.** The driver workspace now uses app theme tokens and responsive/logical styling; customer and staff screens still need a full visual pass across themes, directions, and device sizes.
- [ ] **Apply the shared UI and design-language rules to every portal.** Reuse the current tokens and components; preserve themes, RTL/LTR behavior, shared feedback patterns, accessibility, responsive layouts, and consistent icon/status meanings.
- [ ] **Driver workspace, customer requests, access control, and customer access use inconsistent design language.** Align layout, navigation, typography, components, responsive behavior, and interaction feedback with the established app design.
- [ ] **Staff, driver, and customer boundaries must remain enforced.** Verify server-side permissions and customer data isolation independently of portal shell and navigation.
- [ ] **Customer portal routes still issue a staff-auth request.** Two customer browser checks observed one `/api/auth/user` request on entry; isolate customer authentication from the staff provider and preserve the guest and approved-account flows.
- [ ] **Repeated icon usage is confusing.** Inventory duplicated or ambiguous icons, establish consistent meanings, and use the same icon for the same action or module across portals.

**Stage exit checks**

- Users land in the correct portal and can reach only the modules appropriate to their access.
- Each connected host serves staff, driver, and customer shells at `/`, `/driver`, and `/portal`; old routes are removed only after affected links and offline-data users are accounted for.
- Staff can assign shipments without entering driver mode; drivers can submit required proof from their own portal; admin corrections remain auditable.
- All three portals pass the shared design checks in Arabic/RTL and English/LTR, light and dark themes, and desktop and mobile layouts.
- The three portals share the app's visual and interaction language while preserving role-specific navigation.
- Icon meaning is consistent and does not rely on context to distinguish unrelated actions.

### Stage 5 — Sweep for remaining interface defects and verify readiness

**Status: Not started**

Address the broader visual and interaction defects found during hands-on use and verify the app end to end.

- [ ] **Additional UI glitches remain undiscovered.** Conduct a systematic pass across desktop and mobile, light and dark themes, RTL and LTR, empty/loading/error states, and staff/driver/customer workflows. Add each confirmed defect to this tracker.
- [ ] **Regression and production-readiness verification.** Verify the repaired permission, assignment, device-managed offline access and handoff, install, statement import, audit, notification, and portal-navigation flows. Run the project's relevant type checks, tests, and production build checks.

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
| 2026-11-02 | Re-ran the API security suite (6/6 tests pass) and API typecheck. Simulated-host checks confirm app/driver-only staff-cookie sharing and reject staff API requests on the customer host, including when a staff cookie is supplied. The published `https://global-express.replit.app/api/healthz` returns 200. HTTPS requests to `app.global-express.replit.app`, `drivers.global-express.replit.app`, and `customers.global-express.replit.app` fail TLS certificate hostname validation. Replit documentation requires each custom subdomain to be connected separately; `global-express.replit.app` is the Replit-managed deployment hostname, not a controllable parent DNS domain. |
| 2026-11-03 | The user selected `globalship.qd.je`. Public DNS-over-HTTPS returns NXDOMAIN for `globalship.qd.je` and its `app`, `drivers`, and `customers` subdomains. Replit's live deployment metadata shows `https://global-express.replit.app` is published and healthy, with no custom domains attached. The user must add each portal subdomain in Publishing → Domains and publish the A/TXT records Replit provides at the domain's DNS provider. `PORTAL_ROOT_DOMAIN` remains unset until the DNS and Replit mappings exist; live HTTPS cookies, OIDC callbacks/landing, and cutover evidence cannot yet be verified. |
| 2026-11-03 | Rechecked after the user reported adding the three DNS records. Google and Cloudflare DNS both return no A/AAAA/CNAME/TXT answers for `globalship.qd.je`; all four queried record types return NXDOMAIN for each portal subdomain. HTTPS health checks cannot resolve the three hosts. Replit deployment metadata still reports no additional URLs. DNS is not publicly visible and the three domains are not yet attached to the deployment, so production cookie, OIDC, and role-landing checks remain blocked. |
| 2026-11-03 | Inspected the uploaded zone export. With `$ORIGIN globalship.qd.je.`, owner names `app.globalship`, `drivers.globalship`, and `customers.globalship` resolve one label too deep. Google Public DNS confirms A/TXT records at the doubled names (`*.globalship.globalship.qd.je`) while the intended portal hosts still return NXDOMAIN. Set production `PORTAL_ROOT_DOMAIN=globalship.qd.je` in project configuration; this is staged and has not been published. Replit deployment metadata still has no additional domains. Correct the DNS owner labels to `app`, `drivers`, and `customers` (or full hostnames) and connect each hostname in Publishing → Domains before live verification. |
| 2026-11-03 | Rechecked after the zone owner names were corrected. Google and Cloudflare Public DNS return A (`34.111.179.208`) and TXT records for all three intended portal subdomains; the apex has no A/TXT records. HTTPS requests to the three subdomains fail during TLS connection, and deployment metadata still lists no additional URLs. Replit's current custom-domain instructions require connecting the apex and each subdomain separately, with A/TXT records for each; for this zone, use `@` as the apex owner to avoid appending `globalship` twice. Live cookie/OIDC/role checks remain blocked until Replit attaches the domains and issues certificates. |
| 2026-11-03 | The user shared Replit's `app.globalship.qd.je` status screen: DNS checks show a non-matching A/AAAA warning, routing update is pending, and SSL certificate provisioning is pending. Current public DNS has one A (`34.111.179.208`) and one TXT record, with no AAAA, for each intended portal host. HTTPS still ends before certificate validation; Replit's “Show records” values are needed to compare the expected A values. |
| 2026-11-03 | Rechecked after the user shared the expanded `drivers.globalship.qd.je` records and confirmed the same Replit error on all three portal entries. Google Public DNS returns one A, one TXT, and no AAAA for the apex and all three portal hosts. For each portal host, public A/TXT values match Replit's displayed records (TXT values were not logged); the displayed driver A is `34.111.179.208`. HTTPS still ends during TLS setup, and deployment metadata lists no additional URLs; Replit's UI remains pending. Per Replit guidance, allow up to 48 hours for propagation and retry domain verification; if it remains stuck, remove/re-add the affected domain to trigger a new certificate request. |
| 2026-11-03 | Added local regression tests for the selected root's portal origins, OIDC callback URLs and authorization-endpoint validation, role landing, and staff-cookie scope. API security suite passes 9/9, typecheck passes, and the API workflow rebuilt and restarted successfully. The connected Cloudflare account has no `globalship.qd.je` zone; public delegation remains with DigitalPlat. Public DNS records match Replit's shown A/TXT values, but Replit routing/TLS remains pending, so signed-in HTTPS callback and cookie verification is blocked. |
| 2026-11-03 | Queried both authoritative DigitalPlat nameservers directly: both return the same single A and TXT record for the apex and each portal host, with no AAAA records. Plain HTTP to each host reaches the Replit endpoint and redirects to HTTPS; TLS then closes before a handshake completes. This confirms the remaining blocker is Replit's pending routing/certificate state, not duplicated or inconsistent DNS records. |
| 2026-11-03 | The user chose a temporary single-host fallback on `global-express.replit.app`: staff at `/`, drivers at `/driver`, and customers at `/portal`. API portal boundaries now derive from the API route on trusted non-portal hosts; customer API requests skip staff-session loading; staff/OIDC cookies are scoped to `/api`; managed-host OIDC driver landing uses `/driver` and does not redirect to the pending custom domain. Security tests cover route classification and a supplied staff cookie on the customer API. Custom-domain HTTPS checks remain pending; this change has not been published, so live cookies and OIDC callbacks are not claimed as verified. |
| 2026-11-03 | Added driver-origin cutover protections: the old portal keeps queued milestones/proof media and blocks the move link until sync succeeds; partial or failed syncs remain retryable; new-origin setup explains that browser data does not transfer and requires explicit confirmation before PIN-vault creation. Added browser coverage for offline milestone/proof capture, failed-sync recovery, successful retry, proof-queue cleanup, and separate-origin reinitialization. Real custom-domain/PWA cutover remains unverified while Replit routing/TLS is pending. |
| 2026-11-04 | Rechecked the cutover prerequisites. Production `PORTAL_ROOT_DOMAIN` is configured as `globalship.qd.je`, but deployment metadata still reports only `https://global-express.replit.app` and no custom domains. Public DNS returns A records for all three portal hosts, while authoritative DNS intermittently times out and the app-host TXT lookup fails; HTTPS handshakes to all three hosts still fail. The immediate blocker is adding the three hosts in Replit Publishing → Domains and resolving any record mismatches there; production sign-in, shared cookies, and PWA cutover remain unverified. |
| 2026-11-04 | The user changed the portal convention to paths on one host: staff `/`, drivers `/driver`, customers `/portal`. Routing no longer derives portal from hostnames or redirects between portal hosts; API boundaries follow API route paths after validating that the host is connected. The production custom-domain value is now a canonical host for the optional driver offline-data cutover link only; connect it before using that link. |
| 2026-11-04 | Rechecked driver cutover using the current single-host paths: `https://global-express.replit.app/driver` responds, and its driver manifest, service worker, and icon return valid asset content. `globalship.qd.je` resolves, but `https://globalship.qd.je/driver` still closes during TLS setup after HTTP redirects to HTTPS. The local offline-cutover suite passes 3/3 with simulated APIs. Offline capture against the real old origin, destination sign-in, and opening an installed PWA on the canonical host remain unverified; TLS is unavailable and no real device/PWA session is available here. |
| 2026-11-04 | The user approved closing the queued-delivery cutover task using the passing local browser tests while deferring canonical-host and installed-PWA verification. The local tests use simulated origins and mocked APIs; no live sign-in, real-device PWA launch, or production offline capture is claimed. |
| 2026-11-04 | The user confirmed the Replit published domain is sufficient; a custom domain is optional. The queued-delivery persistence and live-host cutover verification tasks, plus the operational-list filtering verification task, were merged. The current path-based implementation passes typechecks, API security tests, and 13 targeted browser tests. The production driver cutover target still points at `globalship.qd.je`; align it with the host chosen for production before relying on the cutover link. |
| 2026-11-04 | The user changed the canonical host to `global-express.replit.app`; the workspace configuration now matches. Added no-cache behavior for signed-in user data, assignment confirmation after ambiguous responses, idempotent unchanged assignments, and an audit query optimization with duration logging. The reconciliation UI now documents required CSV columns, accepted aliases, optional fields, and row limits. Freight-app and API typechecks pass; all 12 API security tests pass. Live authenticated-flow and audit-performance checks remain open. |
| 2026-11-04 | Updated shared auth state and local sign-in navigation; added install-prompt result feedback and installed-app detection. Typechecks, both builds, and all 12 API security tests pass. Local browser checks still stall on an operations-role route and do not verify the new-origin driver warning, so permissions and cutover remain open. Statement field guidance is present, but row-level CSV validation is not complete. |
| 2026-11-04 | Replaced driver-created PINs with a per-device non-extractable encryption key. After successful online validation, the matching driver's obsolete PIN-protected browser cache is cleared; another driver's cache is preserved until sign-in and handoff. The user confirmed the prior offline data is synced and authorized removing PIN recovery. All 5 targeted driver offline-vault browser tests pass, along with freight-app typecheck and production build. The build still reports existing sourcemap and large-chunk warnings; real-device security and offline behavior remain unverified. |
| 2026-11-04 | Completed Stage 1 local verification. Added coverage for stale auth responses, audit history recovery, staff API permission boundaries, and retry-safe assignment; repeating an assignment produced one audit event. Freight-app and API typechecks pass; API security tests pass 14/14; the production frontend build succeeds with existing sourcemap and large-chunk warnings. The full portal-landing suite passes 13/15: two customer tests detect one staff auth request on customer-route entry, now tracked under Stage 4. Browser staff sign-in used simulated API responses; no live session or production-scale audit load test was run. |
| 2026-11-04 | Completed Stage 2 local verification: driver/offline suite passes 10/10, with the production-only PWA test also passing against the built app. Verified branded manifest icons, early install-prompt capture, unsupported-browser guidance, responsive RTL layouts at phone/tablet/desktop widths, confirmed device handoff, legacy PIN cleanup, driver-vault ownership, and an offline reload that restores the cached shipment. Fixed a malformed public service-worker script and made cache writes complete before serving assets. Freight-app typecheck and production build pass; the build retains existing sourcemap and large-chunk warnings. Native install-prompt appearance and installed-app launch still need a real supported device/browser. |
