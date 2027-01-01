# LoyalTech Radius V4.6 — Candidate release dossier

**Not approved for installation or customer distribution.** CI success validates a
candidate only. No automatic deployment, no production release tag, no database
migration and no changes to CT204 or CT100. Candidate branch is
`loyaltech-v46-candidate`. Production baseline
`d48d244dd24869635c93bfa4bca53875a8089896` remains unchanged.

## Requested 26 deliverables

| # | Deliverable | Evidence / qualification |
|---|---|---|
| 1 | Upstream audit | GitHub comparison at prior qualification: upstream `9649e4db0340e4855bb1f44c334176e6f659215d`, production 13 ahead / 0 behind; recheck immediately before release. |
| 2 | Upstream and dependency licensing | Root MIT LICENSE and package-declared license inventory in CI review; full dependency, embedded assets and Android notice reconciliation remains a release gate. |
| 3 | Integrated source | Candidate branch, not production. |
| 4 | Final commit SHA | COMMIT in candidate artifact is the tested candidate SHA; final production qualification pending. |
| 5 | Changed files | source-review.json / release-review.json relative to V4.5.1. |
| 6 | Changelog | Existing V4.6 candidate, guard and print docs; see changes below. |
| 7 | Test results | GitHub Jobs and review artifact; no claim of physical hardware tests. |
| 8 | Dashboard screenshot | Requires authenticated isolated test database and actual render; pending if not in artifact. |
| 9 | A4 PDF | CI print-previews artifact; physical paper review pending. |
| 10 | F4 PDF | CI print-previews artifact; physical paper review pending. |
| 11 | Activation screenshot | Actual CI-rendered preview where available; otherwise pending. |
| 12 | License Center screenshot | Requires authenticated isolated test database; pending if not in artifact. |
| 13 | Vendor toolkit | Separate vendor-only local ZIP; never include in customer artifact. |
| 14 | Safe key pair guide | Vendor README and user guide; existing keys must not be regenerated. |
| 15 | Owner License guide | Vendor GUI and README; real CT204 owner entitlement not issued/tested. |
| 16 | Customer license guide | Vendor GUI and README. |
| 17 | Renewal/reissue guide | Vendor GUI and README; offline reissue does not revoke old entitlement remotely. |
| 18 | GitHub Actions URL | Candidate Actions run corresponding to COMMIT. |
| 19 | Build ZIP | Candidate NOT-FOR-DEPLOY artifact with all three builds. |
| 20 | SHA-256 | GitHub artifact digest plus inner SHA256SUMS; archive digest also in the review report. |
| 21 | Protected updater | Candidate work, qualification required; never bypass the activation refusal. |
| 22 | Fresh installer | Candidate work, qualification required; no untested customer deployment. |
| 23 | Proxmox guide | Use candidate qualification docs only; production instructions await successful isolated rehearsal. |
| 24 | Rollback guide | Rehearse on disposable host; independently verify automatic rollback before approval. |
| 25 | GitHub Releases distribution | Procedure below; no release is published by candidate CI. |
| 26 | Limitations | Coverage inventory, guard status, print docs, this dossier. |

## Changes since V4.5.1

- MKS physical A4/F4/Legal/custom page layout and three print modes, retaining
  voucher content, colors, fonts and existing templates.
- Balanced dashboard with real bandwidth data.
- Offline Ed25519 signed license foundation, independent router entitlements,
  persistent machine identity, owner/renewal/reissue, activation and License Center.
- Bounded metadata-only activation history; backup/restore tests on same machine
  identity, copied license rejected with different machine identity.
- Candidate review pipeline: tests, source change inventory, dependency license
  declarations, scoped secret scan, archive path checks and SHA-256 validation.
- Production stays on V4.5.1 until separately approved after all gates pass.

## Distribution procedure (not authorized until qualification)

1. Confirm upstream/fork comparison, complete legal notice reconciliation,
   review all API paths and test with RouterOS 6/7/CHR and existing RADIUS sessions.
2. Prepare an isolated disposable environment with no production customer data.
   Exercise signed onboarding/owner/router tokens locally and via remote subpath.
   Verify boot, restart, expired/unlicensed devices, backup and rollback.
3. Approve the exact tested commit, workflow run, ZIP digest and installer digest.
   No candidate NOT-FOR-DEPLOY artifact may be relabeled as production.
4. Generate a separate qualified installer/updater manifest and verify release
   content, notices, no private/vendor/production credential material or ledger.
5. With explicit owner approval, publish a versioned release through GitHub.
   Vendor private tools and owner entitlement remain offline. Customer package
   includes public verification key only.
6. CT204/CT100 deployment requires separate approval, valid actual owner
   entitlement for the persistent machine identity, verified backup and rollback
   rehearsal. Do not build on Proxmox or forward a candidate artifact to it.

## Limitations

The scoped scan cannot certify that every source or dependency contains no secrets.
Package-declared licenses do not constitute full legal review. The router audit
is an inventory, not proof of complete enforcement. A server with root access can
modify code, clone identities, roll back storage, or alter the clock; offline
revocation/anti-tampering are not absolute. Do not terminate active RADIUS sessions
on license failure, and never delete customer data, router configuration or
Mikhmon fallback vouchers. Any unresolved physical and regression test remains
a release blocker rather than a success claim.
