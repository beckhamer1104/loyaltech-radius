# LoyalTech Radius V4.6 — protected updater and fresh-install qualification

**Commercial production gate: CLOSED.** These scripts are candidate preparation tools, not a production-ready installer. The successful candidate CI build is explicitly named `NOT-FOR-DEPLOY`. No owner token, private key, production credentials, or customer ledger is included. No CT204 or CT100 execution has occurred.

## Package contents and qualification

The protected baseline is `d48d244dd24869635c93bfa4bca53875a8089896` (V4.5.1). The verifier requires the exact candidate commit, successful CI run ID, artifact ID, and CI-reported SHA-256, provided explicitly. It queries GitHub over HTTPS for the run, repository, workflow, branch, artifact and digest; verifies baseline ancestry and the entire `backend/prisma` Git tree; checks the downloaded ZIP, member set, internal checksums and commit; rejects archive path traversal, duplicate files, environment files, special files and unsafe links; prepares all three standalone build trees in a newly created private staging directory. External PNPM trace links remain deferred and are never repaired from a production installation. Missing internal links are recorded for qualification. This cannot guarantee a runnable artifact.

- `deploy/v46/LoyalTech_Radius_V46_Protected_Updater.sh`: candidate `check`, `prepare`, `status`.
- `deploy/v46/LoyalTech_Radius_V46_Fresh_Installer.sh`: same isolated qualification, separately labeled fresh; `fresh-check` aliases `check`.
- `deploy/v46/candidate-artifact.py`: standard-library verifier; Python 3.12 recommended.
- `deploy/v46/qualified-updater.template.sh`: protected transactional production updater based on V4.5.1. **Hard blocked at the first action even if invoked with internal arguments; not a release script.**
- `deploy/v46/tests/test_installer.py`: deterministic synthetic archive/security regression tests (no live CT or services).

Run candidate qualification only on an isolated workspace (never inside or against CT204/CT100). Download the ZIP from the GitHub Actions page of the exact target candidate commit. Use an authorized read-only GH_TOKEN if the repository is private; do not paste the token into commands, files, or chat. For example:

```bash
# Replace every placeholder with values from the actual target CI run.
bash deploy/v46/LoyalTech_Radius_V46_Protected_Updater.sh check \
  --artifact /path/to/downloaded-artifact.zip \
  --commit <full-commit> --run-id <run-id> --artifact-id <artifact-id> \
  --sha256 <64-hex-artifact-sha256>

bash deploy/v46/LoyalTech_Radius_V46_Protected_Updater.sh prepare \
  --artifact /path/to/downloaded-artifact.zip \
  --commit <full-commit> --run-id <run-id> --artifact-id <artifact-id> \
  --sha256 <64-hex-artifact-sha256> --stage "$HOME/loyaltech-v46-qualification"

bash deploy/v46/LoyalTech_Radius_V46_Protected_Updater.sh status \
  --stage "$HOME/loyaltech-v46-qualification"
```

The staging destination must not already exist; candidate qualification does not overwrite files, deploy or modify any server. It needs disk space for the compressed and uncompressed artifact. `check` uses a temporary private directory; `prepare` retains the qualification report and staged builds for inspection. A failed preparation may leave an incomplete staging directory without a final report; remove only this explicitly identified candidate directory after examining it.

Use fresh qualifier with the same pins, and a different staging destination. Both entry points reject `activate`, `confirm` and `rollback` because no transaction can have started. The fresh entry point additionally refuses `install` and `provision`.

## Protected updater design (future qualified release only)

The immutable qualification sentinel and release placeholders must remain closed during candidate development. A future independent production qualification and authorization must supply a separately pinned script tied to the final successfully reviewed release workflow, approved commit, CI run, artifact and digest. Successful candidate CI alone cannot unlock it. No environment variable can authorize it.

The transactional template preserves V4.5.1's exclusive operation locks, exact target/ancestry checks, schema-drift read-only validation, dependency equality gate, protected deployment directories, existing local and remote service health checks, gateway header and Basic Auth checks, static MIME and asset checks, private MySQL dump, runtime config snapshot, source checkout, three standalone build swaps, guarded confirmation within 900 seconds and rollback. It adds an explicit private license snapshot and checks the persisted permanent signed Owner License using the target's bundled verifier and known vendor trust anchor before backup/service stop, again after activation and before confirmation. It reads the existing install-id and machine-id without generating or importing a token. Missing/invalid/expired/non-owner tokens or clock rollback reject activation. No DB import is attempted during app rollback: reverting application builds must not overwrite payments or other newer data.

The template still intentionally refuses dependency or package metadata changes outside the previously approved bounds. V4.6 currently includes lockfile/package modifications; until exact runtime dependency parity, source/runtime script compatibility, artifact extraction and dependency recovery are verified in an isolated clone, its production transition is not qualified. The template is not an instruction to manually remove its sentinel or bypass dependency checks.

Before release, complete all of the following with evidence:

1. Confirm complete per-router license guard coverage, authentication flows, no active session disruption and data preservation, local and remote browser login, CSRF, and physical RouterOS 6/7/CHR.
2. Validate dependency lockfile difference, actual standalone package integrity, cron/WA service runtime dependencies and the PNPM links; build in CI, not in production.
3. Rehearse prepare, failed activation and rollback against an isolated copy of the V4.5.1 environment using dummy data and appropriate test trust key; test process users, permissions, backup and restore. Verify exact schema compatibility without migrations.
4. Establish persistent installation ID and actual Server Machine ID on the intended release target only after authorization. Vendor signs a permanent Owner License on its offline machine and supplies only the signed token; never ship the private key or test bypass.
5. Before any production operation, require specific approval, a qualified release script and artifact, and ensure exact environment and Owner License are validated. Keep prior build and backup until acceptance. No automatic deployment trigger exists.

## Fresh commercial installation release blockers

Fresh customer setup is a distinct provisioning problem, not a CT204 updater. The candidate artifact bundles standalone web builds, not a verified first-run distribution including all runtime/cron/WA dependencies, DB initialization/setup, FreeRADIUS, Nginx, Redis, PM2/service units, and secure customer-specific environment. Existing database migration must not be applied; any initial schema setup would be for a genuinely new empty installation only, as a separately qualified operation. Production IPs, gateway secrets, domain, DB credentials and private key must not be included.

A future qualified fresh installer must validate the exact artifact and empty target, provision pinned compatible dependencies with no existing service collision, accept customer-specific protected configuration and database only after explicit operator approval, perform isolated first-run schema/bootstrap checks, ensure the licensed identity directory is persistent and owned by the application user (0700; tokens 0600), generate/verify the persistent machine identity, show activation and license recovery before login, and support signed onboarding or router license with no keygen/test bypass. It must cleanly roll back a failed new installation without removing any pre-existing service/data, and pass local and optional independently configured remote health tests. These provisioning and failure scenarios have not been exercised end-to-end.

## Verification performed

```bash
python3 -m unittest discover -s deploy/v46/tests -p 'test_installer.py'
bash -n deploy/v46/qualified-updater.template.sh
```

Local synthetic tests pass; they prove archive and pin rejection, candidate and internal activation refusal, and that external links are deferred. They do **not** certify an actual artifact staging run, production deploy, backup restore, database compatibility, package parity, or physical RouterOS equipment. The next CI job should run these tests. No new commercial release has been published.
