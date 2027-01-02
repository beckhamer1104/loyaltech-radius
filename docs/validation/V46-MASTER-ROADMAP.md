# LoyalTech RADIUS V4.6 Commercial Edition — Master Roadmap & Validation Register

Last checkpoint: 2027-01-02, Stage 19E.8D.1 (native kick audit; online kick remains unqualified).
Candidate reference: `8a27ef74fbacd2e95b12450ae5de4364ff7b4381`; production baseline: `d48d244dd24869635c93bfa4bca53875a8089896` (V4.5.1).
**Release gate: CLOSED.** Documentation only; no production deployment, schema migration, source change or release publication is authorized by this record.

This is the master register covering V4.6 from the initial commercial roadmap through the current milestone, not only Stage 19D–19E. It consolidates the available candidate source documentation, GitHub comparison, recovered conversation summaries, and operator-provided lab output. Some earlier original numbered stage labels and raw logs could not be recovered; those are explicitly distinguished from confirmed tests. Do not infer that a feature or stage passed simply because its source exists. No private credentials, tokens, customer identities, internal addresses or raw private logs are included in this public repository.

## Evidence legend

- **LAB PASS**: operator supplied a test readback establishing the stated scope.
- **REPORTED PASS**: earlier recovered conversation summary states a pass, but original full log is not available in this register.
- **IMPLEMENTED / CANDIDATE**: code or documentation verified in the candidate; not an end-to-end certification.
- **PARTIAL / REVIEW**: a limitation, failed attempt, or missing acceptance gate exists.
- **PENDING / UNRECOVERED**: no sufficient outcome evidence or original numbering yet.

## 1. Original commercial roadmap: feature workstreams

The following workstreams are recovered from the initial V4.6 roadmap (31 Dec 2026) and authoritative candidate documents. These are not invented Stage 1–15 numbers.

| Workstream | Current evidence and qualification |
|---|---|
| Upstream audit and fork integration | Candidate documentation records upstream comparison before development (13 ahead, 0 behind). Recheck before release. Candidate comparison against V4.5.1 directly shows 16 commits ahead at the pinned reference. |
| MKS Smart Print Engine | Candidate implements physical A4/F4/Legal/custom layout, default 5x4, Fit/Original/Flow, QR and voucher content, shared admin/agent engine. Documented 11 Node tests pass in earlier workspace; browser PDF/visual and real printer acceptance separate. |
| Adaptive dashboard | Candidate responsive content-width grid and balanced cards, real bandwidth data; no synthetic MikroTik bandwidth. Stage 19D.2 and 19D.5 reported tested; physical/full viewport visual acceptance still separately tracked. |
| License Engine | Candidate offline Ed25519 signed token foundation, persistent machine identity, router/owner entitlements, renew/reissue, clock/identity verification. No private key in customer package. Offline revocation and resistance to root modifications/cloning are not absolute. |
| License Guard | Candidate router connection and entitlement guard, direct/API/auth paths, guarded sessions and CoA. Stage 19A reported 49 assertions pass. Full alternate route/cron/mobile/VPN/physical device coverage remains open. |
| Activation and authentication | Candidate activation page, backend pre-login/verify/2FA paths, remote gateway smoke fixtures, persistent token/recovery. Stage 16–18 history below. |
| Vendor/Owner tools and License Center | Candidate UI and documentation; vendor-only local toolkit separately delivered per candidate dossier, not included in public branch or customer artifacts. Actual permanent production Owner License issuance/verification not certified. |
| Protected updater | Candidate check/prepare/status and transactional template; pinned artifact/schema/hash/path validation, synthetic installer tests documented PASS. Production activation intentionally blocked; live rollback/backup restore and runtime dependency parity need qualification. |
| Fresh installer | Candidate qualification entrypoint; full empty-host provisioning and recovery not qualified. |
| Automated testing, artifacts and release review | Earlier candidate CI reportedly 59/59 tests and 3/3 builds (reference prefix 2a9ae730, recovered historical summary, not proof of latest candidate CI). Candidate workflow, source/release audits, package verification exist. Exact final approved commit/run/digest still required. |
| Documentation, legal notices and release pipeline | Candidate release dossier lists 26 required deliverables and gates; MIT upstream attribution and full dependency/asset/APK notice reconciliation required. No final commercial release or APK publication certified. |

## 2. Original stage sequence before Stage 19

| Stage | Recovered original label / scope | Outcome |
|---|---|---|
| 1–15F | Build, license guard, GUI, gateway, activation/auth foundation (recovered aggregate only; exact per-stage names unavailable). See workstreams above and candidate docs. | IMPLEMENTED/CANDIDATE; original individual test results UNRECOVERED; do not mark entire range PASS. |
| 16 | License activation | Earlier roadmap identifies milestone; exact per-test log unavailable. |
| 17A–17B | Authentication/persistence/cookie-related qualification | Original substage titles and results UNRECOVERED. |
| 17C | Remote HTTPS Login & Backend Cookie Mapping | REPORTED PASS from earlier conversation, 1 Jan. |
| 17D | Gateway cookie mapping correction | Recovered label; full readback UNRECOVERED. |
| 18 | License Persistence & Service Restart Qualification | Original attempt reportedly failed; recovery Stage 18B reportedly PASS. Do not treat initial failure as a pass or infer every restart configuration covered. |

Historical summaries are not substitutes for original full output. Add verified individual Stage 1–15F labels/results when the original roadmap or logs become available. This preserves the original numbering rather than assigning arbitrary titles to missing stages.

## 3. Stage 19 — per-MikroTik license and integrated functionality

Original recovered outline: 19A License Guard unit tests, 19B CHR lab, 19C identify/license, 19D activation and feature qualification, 19E feature integration, 19F second device.

| Stage | Evidence / status |
|---|---|
| 19A | REPORTED PASS: License Guard 49 assertions, zero failures. |
| 19B | CHR lab qualification; 19B.1/.2/.4 REPORTED PASS. Other substages not reconstructed. |
| 19C | Router identification and license; 19C.1/.2 REPORTED PASS. |
| 19D.1 | MikroTik registration — REPORTED PASS; original full log absent. |
| 19D.2 | Dashboard/bandwidth — REPORTED PASS. |
| 19D.3 / 19D.3B | Hotspot/voucher — REPORTED PASS. |
| 19D.4 | MKS print; precheck REPORTED PASS, earlier visual print pending. Later summary reports the stage passed but does not establish physical print evidence; retain visual/physical acceptance gate. |
| 19D.5 | Compact dashboard — REPORTED PASS; exact visual evidence unavailable. |
| 19D.6 / 19D.6A | FreeRADIUS / offline install; prior summary reports PASS, recovered file identifies offline-install milestone. Actual later RADIUS operation established by 19D.9F and 19E. |
| 19D.7 | Hotspot authentication — REPORTED PASS; later live test establishes actual authentication. |
| 19D.8 | Traffic accounting — REPORTED PASS; full original readback absent. |
| 19D.9–19D.9F | LAB PASS at final retest: live RADIUS access, Accounting Start, 120-second expiration, auto disconnect, Session-Timeout Stop, rejected relogin. Initial failures documented separately. |
| 19E.1–19E.3 | LAB evidence: native PPPoE inventory, profile and customer integration, targeted worker, isolated CHR PPPoE setup. Exact 19E.1 numbering not independently evidenced. |
| 19E.4A–19E.4B | LAB PASS: PPPoE discovery and local live login, normal address/ping/queue and disconnect. |
| 19E.4C–19E.5B | RADIUS and accounting: LAB PASS with temporary per-user 60-second interim attribute. Permanent default interim behavior remains PARTIAL. |
| 19E.6–19E.6A | PARTIAL: real payload and octet accounting PASS; ~0.974 Mbps downstream, ~0.918 Mbps upstream under free CHR license. Full 2 Mbps downstream acceptance pending. |
| 19E.7A–19E.7C | LAB PASS: native isolation setup and single-customer isolation. Native generator billing-IP issue and failed health-probe rollback noted in detailed report. |
| 19E.7D.1–19E.7E | LAB PASS for local IPv4 isolation, address pool, configured 64k/64k, HTTP redirect, CIDR-filter block and observed ~55/71 kbps rates. Online forced disconnect, IPv6 and complete DNS behavior not qualified. |
| 19E.7F.1–19E.7F.3 | Native isolation portal and invoice: restricted live portal proxy test and invoice creation LAB PASS. IP lookup and loopback payment URL unresolved, no real gateway transaction. |
| 19E.7G.1 | LAB PASS payment safety preflight and lab database backup. |
| 19E.7G.2 | **LAB PASS** native manual offline customer settlement: invoice PAID, one IDR 9,999 income transaction, customer active, no unpaid invoice, RADIUS and local PPP secret restored, configured 1M/2M restored; prior expiry preserved for this early postpaid test; transaction reference duplicated INV prefix (review). No actual transfer of funds; no manual database or PPP secret changes. Production baseline and CT config matched operator readback. |
| 19E.7G.3 / 3B | **LAB PASS**: corrected test VLAN parent to verified CT lab Ethernet, matching prior successful path. Real PPPoE discovery/expected CHR MAC, authentication, normal pool address, gateway ping 3/3 (0% loss), dynamic 1M/2M queue and running interface verified; isolation pool empty and Hotspot preserved. Temporary network/credential removed, exit 0, production baseline/config unchanged per operator. Actual full throughput and online forced disconnect remain separate gates. Initial offline check and discovery timeout documented below. |
| 19E.8A | **LAB PASS (preflight)**: native isolation enabled, zero-day grace, DUE_DATE postpaid mode, test customer active with auto-isolation disabled; existing paid invoice and single income transaction preserved, no unpaid invoice or other eligible active customer. No notification/payment providers, customer push tokens, scheduled/processing tasks or running relevant cron jobs; normal RADIUS group and no open accounting session. Backup verified, all lab services healthy, production version unchanged. |
| 19E.8B | **LAB PASS**: native invoice creation and invoice-status cron classified one new IDR 9,999 test invoice OVERDUE; prior PAID invoice and original income transaction preserved. Customer remains active with auto-isolation disabled and normal RADIUS group; expiry unchanged. Cron history success and production version unchanged. No new payment. |
| 19E.8C | **LAB PASS**: exclusive fixture, overdue invoice, notification safety, no running jobs, normal group, verified database backup and healthy services. Native customer PUT enabled auto-isolation without changing status or expiry; production baseline verified at preflight. |
| 19E.8D | **LAB PASS (native auto-isolation and router configuration); PARTIAL (live disconnect evidence)**: native cron HTTP 200, total 1, isolated 1, errors 0; customer isolated with expiry unchanged. Enabled local PPP secret switched to isolir, configured 64k/64k, no active customer session or dynamic queue at readback, normal pool empty and Hotspot preserved. Pre-cron online session/timing or positive kick count not supplied; cannot certify forced live disconnection from empty post-cron state alone. |
| 19E.8D.1 | **AUDIT PASS / LIVE KICK NOT QUALIFIED**: successful native cron completed in ~1.48 s; backend explicitly logged zero PPPoE sessions kicked. Customer remains isolated, auto-isolation enabled, DUE_DATE, expiry preserved; one isolir RADIUS group, previous paid and new overdue invoices preserved, services healthy and production commit unchanged. No evidence of an active session immediately before cron, so zero kicks neither establishes live disconnect nor proves a native defect. A controlled online retest is required; do not replay the completed job merely to obtain a positive count. |
| 19E.8E–8F | PENDING: isolated reconnect after automatic isolation and recovery after overdue payment. |
| 19E.9 | PENDING: final Stage 19E regression/cleanup. |
| 19F | PENDING: second device entitlement and per-device isolation from first device; do not reuse production equipment without approval. |

Detailed 19D.9–19E evidence, failed attempts and cleanup: [V46 Stage 19D–19E lab report](V46-STAGE-19D-19E-LAB-REPORT.md).

## 4. Release gate register (all still require explicit qualification or review)

- Complete license negative test matrix: invalid signature, wrong machine/router, expiry, clock rollback, onboarding, reissue, owner, second device, API bypass paths, persistent tokens/restart. Unit or mock pass alone is not physical acceptance.
- Real RouterOS 6, RouterOS 7, CHR, web/mobile/cron and CoA/VPN paths; preserve existing internet sessions and Hotspot/voucher fallback.
- Native PPPoE reconnection and online session interruption/recovery, automatic overdue isolation, permanent interim accounting, actual licensed 2 Mbps throughput, IPv6/DNS isolation.
- Native billing portal client reachability, IP lookup, user scoping/privacy, payment link and authenticated rendering. Test proxy restrictions do not certify production portal exposure.
- Payment gateway sandbox, notification sandbox and other integrated features; never send live messages or funds during default lab tests.
- Visual dashboard and activation/License Center, A4/F4 print/PDF/physical QR & printer acceptance; unresolved PWA icon, SSE chunking, photo 404 and duplicate invoice-reference prefix.
- Protected updater actual dependency/runtime compatibility, exact artifact/run/digest, rollback rehearsal, backup/restore, schema parity, licence owner verification; fresh installer full disposable target and safe failure scenario.
- Final source/release audit, all 26 deliverables, complete MIT/dependency/asset/APK notices, explicit release authorization. No deployment to production before approval.

## 5. Canonical candidate documentation and source evidence

- [Candidate scope and constraints](../LOYALTECH-V46-CANDIDATE.md)
- [Guard status](../LOYALTECH-V46-GUARD-STATUS.md)
- [MKS Smart Print](../LOYALTECH-MKS-V46.md)
- [Protected updater and fresh installation qualification](../LOYALTECH-V46-INSTALLATION.md)
- [26 release deliverables and release checklist](../LOYALTECH-V46-RELEASE-CHECKLIST.md)
- [Pinned candidate comparison versus V4.5.1](https://github.com/beckhamer1104/loyaltech-radius/compare/d48d244dd24869635c93bfa4bca53875a8089896...8a27ef74fbacd2e95b12450ae5de4364ff7b4381)

The pinned comparison verifies changed files for license core, activation/auth, guarded router connections, MKS and dashboard, installation/audit tooling and CI. Source presence is implementation evidence only, not proof of an individual lab stage. Historical summaries are explicitly labeled above, and raw source logs were not independently re-executed. Keep updating this master register and detailed evidence report after each actual test, without advancing unverified acceptance gates. Documentation branch only; no merge into production without authorization.
