# LoyalTech V4.6 validation candidate (NOT production release)
Baseline d48d244dd24869635c93bfa4bca53875a8089896 (V4.5.1 deployed CT204, owner-reported logs). Upstream s4lfanet/salfanet-radius master at 9649e4db0340e4855bb1f44c334176e6f659215d; 13 ahead, 0 behind as checked through GitHub compare API before candidate development. No new upstream merge required; no Prisma schema or package dependency changes intended for V4.6 candidate.

## Scope / release gates
- MKS print: independent print layout using physical dimensions, F4 and A4 distinct, 5x4 default, fit and original aspect ratio modes; actual printer verification remains required. Mikhmon V3 print source was reviewed for functional page flow only, not copied.
- Dashboard: responsive content-width grid, keep every card and chart, no new MikroTik data mock.
- License: offline Ed25519, persistent identity and token validation foundation. Production vendor public trust anchor is present; no signing key is included. **This candidate must not be installed as a commercial license-enforced release.** Existing authentication and operational routes are not comprehensively license-enforced yet. Real router identity verification (RouterOS 6/7/CHR) and complete web/mobile/cron per-device guard audit needed. Existing RADIUS service must continue serving active clients.
- Vendor-only tooling exists separately and is intentionally excluded from this public branch and CI artifacts. No private key, real customer token, owner token or vendor ledger belongs in source.
- Candidate workflow packages distinctly named NOT-FOR-DEPLOY files; previous protected updater explicitly validates pinned workflow, commit, branch, digest and expected archive layout. Do not bypass those safeguards.
- Production release is blocked pending complete license enforcement, secured activation, qualified integration tests and signed permanent CT204 owner entitlement. Installer/updater must be pinned to successful final production run and verify owner license with candidate core BEFORE stopping any service or switching builds.
- No CT204/CT100 changes, no migrations, no mobile APK publishing.

## License and distribution
The upstream and current fork LICENSE file is MIT (copyright 2026 s4lfanet). MIT notice must be retained. Existing Manrope and QR component notices must be included; full dependency/asset/APK notice inventory remains required before commercial distribution. Provide all notices for distributed dependencies and don't claim exclusive ownership of upstream code or revoke MIT recipients' rights. The license mechanism is commercial entitlement for LoyalTech enhancements; on a root-controlled offline server the application can be modified and virtual machine identity cloned. Offline revocation, anti-cloning and clock checks are not absolute.

## Physical release acceptance
Use actual signed router/owner tokens and test router management via UI, direct API, mobile, cron, synchronization, unlicensed/expired devices, preserving existing internet sessions. Verify both HTTPS local and remote subpath admin login. Print A4/F4 across browser and printer-driver paper settings; browser Save as PDF is not an independent generated PDF service.
