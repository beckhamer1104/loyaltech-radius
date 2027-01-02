# LoyalTech RADIUS V4.6 — Lab validation record

Record date: 2027-01-02 (user-provided lab transcripts).
Reference candidate: `8a27ef74fbacd2e95b12450ae5de4364ff7b4381`.
Scope: isolated lab only; native SALFANET application, MikroTik CHR7, Hotspot, PPPoE, billing and recovery.
Evidence is summarized from operator-provided terminal and browser readbacks, not an independent rerun or a production acceptance certificate. Earlier stages not present in the supplied record are not certified here. This documentation branch is not a deployment branch.

The repository is public at the time of writing. Raw logs, credentials, payment links/tokens, private identifiers, host addresses, MAC addresses, backup locations and infrastructure topology have deliberately been excluded.

## Stage 19D — Hotspot expiration

| Stage | Result | Evidence / lesson |
|---|---|---|
| 19D.9 / 9A | Diagnostic | Initial attempts had no active session, no accounting, and the voucher was WAITING. Single-code vouchers have a NULL application password but a valid RADIUS credential. A SQL clock alias caused a syntax error in the diagnostic. |
| 19D.9B | Failed, corrected | Python HTTP client namespace collision before login. |
| 19D.9C / 9D | Failed, diagnosed | RADIUS accepted, voucher activated, but no accounting start or active CHR session. The returned Mikrotik-Group was not present on the lab router. |
| 19D.9E | Pass | Added the missing lab RADIUS compatibility Hotspot user profile; no login/logout scripts. |
| 19D.9F | Pass | Fresh two-minute voucher, actual RADIUS access, accounting Start, 120-second validity, automatic Stop after 120 seconds with Session-Timeout, expired status and subsequent Access-Reject; no new session. |
| Admin voucher profile selector | Resolved in browser | React removeChild error coincided with Google Translate DOM modification. Selecting the profile succeeded after disabling translation; no app patch. Manifest icon warning remains separate. |

## Stage 19E — Native PPPoE integration

| Stage | Result | Evidence / lesson |
|---|---|---|
| 19E native preflight | Pass | Native PPPoE schema exists, initially empty inventory; isolated CHR initially had no PPPoE server or accounts. No source/design changes. |
| 19E.2 | Initial sync incomplete | App profile existed and was synced to RADIUS, but router profile/pool were not yet created. Native profile sync API created both and saved metadata. |
| 19E.2C | Database pass | Corrected accidental test username; credential, group and 1M/2M RADIUS rate matched. Router secret still absent. |
| 19E.2D | Diagnostic | External-task worker not processing scheduled jobs; API connectivity was available. |
| 19E.2E | Pass | Held unrelated lab tasks; invoked native external-task processor. Two targeted create/delete operations successful, zero failures. Correct local PPP secret enabled and old secret absent. Held unrelated notification/reload/CoA jobs were not executed. |
| 19E.3 | Pass | Isolated VLAN PPPoE service configured in CHR; native profile and pool preserved; existing Hotspot preserved. |
| 19E.4A | Pass | Live PPPoE discovery matched expected access concentrator; extracted existing package privately without installing host packages. |
| 19E.4B | Pass | Native local PPP authentication, expected normal pool address, gateway ping, dynamic interface and 1M/2M queue, clean disconnect. |
| 19E.4C / 19E.5 / 5A | Partial | Real RADIUS PPP authentication and accounting Start/Stop; no Interim-Update in 120-second run despite router interim configuration. |
| 19E.5B | Pass with test attribute | Temporary per-user Acct-Interim-Interval=60 enabled real Start, Interim-Update and Stop packets plus DB updates; 61-second session; temporary attribute and client removed. Permanent native interim behavior still requires qualification. |
| 19E.6 / 6A | Partial / license-limited | Real 2 MiB upload/download payloads and octet accounting passed. Download 0.974 Mbps, upload 0.918 Mbps; configured download 2 Mbps not achieved. CHR license level free, consistent with throughput cap; no full-rate acceptance. |
| 19E.7A | Pass preflight | Restored local PPP authentication, original account and removed temporary traffic VLAN; native isolation group existed in DB; router isolir profile/pool absent. |
| 19E.7B / B.1 | Pass settings readback | Native isolation enabled, 64k/64k, notifications disabled, correct lab billing IP saved, no DB lock waits. |
| 19E.7B.2 / B.3 | Mismatch diagnosed | Native generator returned loopback billing address despite saved setting; effective environment lacked VPS_IP. |
| 19E.7B.4 | Failed / rolled back | Lab-only environment update and restart; health check used curl which was unavailable; rollback verified. |
| 19E.7B.5 | Pass | Lab-only VPS_IP configuration; Python HTTP health probe succeeded, RADIUS_SERVER_IP preserved; no package installation. |
| 19E.7B.6 | Pass | Native generator returned correct billing IP, expected pool and 64k/64k profile. |
| 19E.7B.7–B.8 | Pass readback | Native router isolation configuration applied: profile, pool, eight IPv4 filter rules, two NAT rules. Management and normal customer preserved. Router export backup verified. |
| 19E.7C | Pass | Native isolate-user API HTTP 200, customer isolated, RADIUS group changed, local PPP secret switched to isolir and remained enabled. No manual secret change. |
| 19E.7D.1 | Pass | Actual isolated local PPPoE login obtained isolation pool address; gateway reachable; dynamic 64k/64k queue. |
| 19E.7E rev.2 | Pass within IPv4 lab | Billing HTTP allowed, controlled 64 KiB upload/download passed (~55.13/70.58 kbps), native HTTP NAT redirect, non-billing TCP blocked, CIDR fallback counters confirmed. Dynamic address-list rules did not match in local authentication test; DNS and IPv6 behavior not fully qualified. |
| 19E.7F.1 | Partial diagnostic | Native portal HTML and username-based customer API worked through loopback gateway. IP lookup HTTP 404; local PPP did not create RADIUS accounting record. |
| 19E.7F.2 | Pass restricted proxy test | Temporary single-client HTTP proxy, real PPPoE NAT redirect, native portal HTML, 17 assets and APIs available, admin/other-customer access and payment POST blocked by test proxy. Temporary proxy and routes removed. This did not certify browser rendering or production portal exposure. |
| 19E.7F.3 | Pass | Native invoice POST HTTP 201; one pending test invoice for IDR 9,999; native isolation portal shows exactly one unpaid invoice; customer remains isolated. Zero available payment gateways, no real payment. Generated payment link uses loopback, unresolved for clients. |
| 19E.7G.1 | Pass preflight | Exact isolated customer and pending test invoice verified; no active WA/email/payment providers, collectors or customer/collector push registrations; no scheduled/running external jobs; no existing invoice income transaction, native PPPoE income category present; no open accounting; private DB backup verified; CHR local authentication and enabled isolir secret confirmed. |

| 19E.7G.2 | Pass (API, database and CHR readback) | Native manual cash simulation HTTP 200; test invoice PAID, customer active, no remaining unpaid invoice; exactly one IDR 9,999 income transaction in PPPoE payment category; original RADIUS group restored, isolir membership removed, original local PPP secret/profile enabled and 1M/2M configured rate restored without manual edits. Existing expiry preserved (early postpaid settlement); transaction reference has duplicated INV prefix, cosmetic/data-format review remains. Actual post-payment reconnection and online automatic disconnect not yet tested. No real funds or active payment/notification providers. Production version and container configuration unchanged per readback. |

| 19E.7G.3 (first readback) | Partial / retest required | Enabled normal PPP secret verified. Live session absent at router readback; no connection attempt evidenced. Not a confirmed payment recovery failure or authentication rejection. Establish an isolated client before live address/pool/queue checks. |

| 19E.7G.3 REV.2 | Retest failed to establish IP | Paid customer, original RADIUS group, private client/credential and isolated network checks passed; PPP client did not receive IPv4 within 30 seconds. No interactive ENTER prompt because connection prerequisite failed. Automatic credential/network cleanup and production baseline checks passed. Root cause pending private log/discovery diagnosis; no payment replay or router changes. |

| 19E.7G.3A | Diagnostic complete | Private PPP log: one discovery timeout and failure, no established session, PAP/CHAP failure, LCP/IPCP timeout or assigned address. CHR PPPoE server and VLAN running; enabled local normal profile, no caller restriction, pool unused. Host attachment differed from earlier successful client; verify container Ethernet parent and test discovery before reconnect. Paid invoice, active customer, normal group, service health, cleanup and production version verified. No config changes. |

| 19E.7G.3B | **LAB PASS** | Corrected temporary VLAN parent to CT lab Ethernet; matches previously successful interface path. Discovery returned expected CHR service/MAC, local PPPoE auth successful, normal pool assignment, gateway ping 3/3, 0% loss, no default route. Winbox verified active customer, dynamic 1M/2M queue, normal pool allocated, empty isolation pool, running dynamic PPP interface and preserved Hotspot. Credential and temporary network cleaned; exit 0, production version/config unchanged. No changes to source or permanent router configuration. |

| 19E.8A | **LAB PASS preflight** | Native company isolation enabled, zero grace, DUE_DATE postpaid mode. Test customer active with auto-isolation disabled, no other eligible active users. Original paid invoice and income transaction preserved, no unpaid invoice; no notification providers, payment gateways or customer push registrations; no scheduled/running external tasks or relevant running cron. Normal RADIUS group and no accounting session. Private DB backup validated, services healthy, production version unchanged. No new invoice or cron executed. |

| 19E.8B | **LAB PASS** | Native invoice creation HTTP 201; native invoice_status_update cron recorded success. Readback confirms exactly one new overdue IDR 9,999 invoice (past due, unpaid) and preserved original paid invoice/single income transaction. Test customer remains active, auto-isolation disabled, DUE_DATE policy, unchanged expiry and normal RADIUS group. No new payment or manual DB modification; production commit unchanged. Automatic isolation has not yet been executed or qualified. |

| 19E.8C | **LAB PASS** | Host isolation preflight, exact active customer and overdue invoice, original paid invoice preserved, no other auto-isolation enabled active customer, no active payment gateway/push subscriptions, no scheduled or running external tasks or cron, original RADIUS group, verified private database backup and healthy application services. Native customer PUT HTTP 200 enabled auto-isolation; status remained active and expiry unchanged. Production baseline verified at preflight. |

| 19E.8D | **LAB PASS API and router readback; PARTIAL live kick qualification** | Native pppoe_auto_isolir cron HTTP 200 returned total 1, isolated 1, errors 0; customer status isolated, expiry unchanged. CHR verified enabled local PPP secret using isolir, configured 64k/64k profile, zero active session and dynamic queue, empty normal pool and preserved Hotspot. Operator supplied no immediately pre-cron online session ID/timestamp or positive native kick log; post-cron absence alone does not establish forced disconnection versus timeout/offline. Native reconnect and payment recovery remain pending. No manual disconnect, manual PPP secret change, or payment reported. PWA icon dimension warning remains. |

| 19E.8D.1 | **Audit complete / live kick not qualified** | Native cron history success, duration ~1.48 seconds; backend explicitly logged zero PPPoE sessions kicked. Isolated state, enabled auto-isolation, DUE_DATE and unchanged expiry; exactly one isolir RADIUS group; original paid and newer overdue invoices preserved, lab services healthy and production commit unchanged. No pre-cron active-session proof supplied; zero kick count does not demonstrate a defect or live forced disconnect. Retest with a synchronized confirmed online session in a controlled lab fixture. No DB modification or cron replay during audit. |

## Remaining acceptance gates

- 19E.7G.2 completed for the offline, early-postpaid fixture. Additional expiry scenarios and online recovery remain unqualified.
- 19E.7G.3B completed for real local PPPoE reconnection after offline payment; online forced disconnect/recovery is not yet qualified. Single income record verified at 19E.7G.2.
- 19E.8C–8D: native automatic overdue isolation API and router configuration qualified; 19E.8D.1 recorded zero kicks; obtain a positive kick count and synchronized pre/post live session evidence before certifying online disconnect. Isolated reconnect and overdue payment recovery remain pending.
- 19E.9: final isolation, regression and cleanup audit.
- Resolve client-reachable payment links and native IP-based portal lookup without exposing admin APIs or another customer's private data. Temporary proxy results do not certify the production security model.
- Qualify automatic interim accounting without temporary attribute, full 2 Mbps download with suitable CHR license, IPv6/DNS isolation, browser portal rendering, native notifications in safe sandbox, and real payment gateway behavior only in an authorized test environment.
- Known UI warnings remaining: PWA icon dimension mismatch, SSE incomplete chunked encoding, missing uploaded customer photo. No root-cause fix certified.

## Change control

No production deployment, production network changes, source/design modification or schema migration was reported for the lab tests above. Operator readbacks repeatedly confirmed the production commit unchanged; several stages also verified container configuration hashes. These are limited checks, not proof of every possible production state. The lab-only environment/router configuration and database fixture changes are intentional. Keep old held external tasks held until individually reviewed. Do not repeat a payment write after timeout without readback. Future records should distinguish PASS, conditional PASS, failure/rollback and NOT TESTED, and must omit secrets.

This file is a documentation-only checkpoint; new test results should be added after operator evidence is available, never in advance.
