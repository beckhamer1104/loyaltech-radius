#!/usr/bin/env bash
# Read-only candidate qualification; deliberately cannot install or activate.
set -euo pipefail
case "${1:-help}" in
  help|--help) echo "Usage: bash $0 check | fresh-check | help (read-only; no deploy)";;
  check|fresh-check)
    command -v node >/dev/null
    command -v sha256sum >/dev/null
    if [[ ${1} == check ]]; then
      app=/var/www/salfanet-radius
      [[ -d "$app/.git" ]] || { echo "Existing checkout not found"; exit 1; }
      git -C "$app" rev-parse HEAD
      git -C "$app" diff --quiet && git -C "$app" diff --cached --quiet || { echo "Tracked changes present"; exit 1; }
    else
      [[ ! -e /var/www/salfanet-radius ]] || { echo "Fresh target must be empty"; exit 1; }
    fi
    df -h /
    echo "CANDIDATE PREFLIGHT ONLY — no changes; commercial release gate CLOSED."
    ;;
  *) echo "STOP: no activation, installation, or migration permitted for candidate" >&2; exit 3;;
esac
