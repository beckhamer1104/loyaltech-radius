#!/usr/bin/env bash
# Loyal-Tech: never invoke the upstream source-build updater on production.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec bash "$HERE/../../deploy/loyaltech-ci-update.sh" "$@"
