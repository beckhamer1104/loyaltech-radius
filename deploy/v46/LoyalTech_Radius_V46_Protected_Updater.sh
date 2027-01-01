#!/usr/bin/env bash
# Candidate-only qualifier; no service changes. See V46-INSTALLATION.md.
set -Eeuo pipefail
umask 077
exec python3 "$(dirname -- "$(realpath -- "$0")")/candidate-artifact.py" "$@" --purpose update
