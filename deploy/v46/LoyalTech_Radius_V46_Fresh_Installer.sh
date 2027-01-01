#!/usr/bin/env bash
# Candidate-only fresh package qualification; not a provisioner.
set -Eeuo pipefail
umask 077
case "${1:-}" in
  fresh-check) shift; set -- check "$@";;
  install|provision) printf '%s\n' 'STOP: Fresh commercial release gate CLOSED. No installation performed.' >&2; exit 3;;
esac
exec python3 "$(dirname -- "$(realpath -- "$0")")/candidate-artifact.py" "$@" --purpose fresh
