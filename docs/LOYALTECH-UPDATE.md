# Loyal-Tech RADIUS release workflow

Keep the upstream fork and merge changes selectively into `loyaltech-production`.
The web CI produces local frontend, backend and /salfanet remote frontend artifacts.
Never run the upstream source-build updater on this branch.

- Web CI: `LoyalTech MKS local and remote build`.
- APK CI: five Android apps and shared UI tests. Pushes validate builds without publishing.
- Configure `LOYALTECH_APK_SERVER_URL` (repository variable or manual workflow input) before release. Validation uses example.invalid, leaving Server Settings available.
- APK release publication is manual from loyaltech-production and requires matching Android signing secrets. Internal package IDs, API paths, update channel and asset file names are preserved. If no original keystore is available, validation APKs cannot replace installed APKs signed with another key.
- Backend APK source defaults to upload; optional GitHub source uses the Loyal-Tech fork's apk-latest release.
- Run `bash deploy/loyaltech-ci-update.sh check [run-id]` or `bash deploy/loyaltech-ci-update.sh stage [run-id] [output-dir]` with authenticated GitHub CLI. It verifies the successful production workflow, commit and artifact checksums. No application files, databases or services are modified.
- Activation requires a separately reviewed local Proxmox deployment manager with backup and rollback. The web panel's legacy source-build action is intentionally blocked for the dual-front-end installation.
- Brand assets are the Loyal-Tech LT mark. Company-uploaded logos remain authoritative. Existing upstream copyright and license are retained.

Do not publish release APKs or activate CT204 before both workflows pass and the deployment manager and signing identity have been verified.
