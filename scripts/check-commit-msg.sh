#!/usr/bin/env bash
set -euo pipefail

types=(feat fix docs style refactor perf test build ci chore revert)

usage() {
  echo "usage: $0 <commit-msg-file> | --subject <subject>" >&2
  exit 2
}

if [ "$#" -eq 0 ]; then
  usage
fi

if [ "$1" = "--subject" ]; then
  [ "$#" -eq 2 ] || usage
  subject="$2"
else
  [ -f "$1" ] || usage
  subject="$(grep -v '^#' "$1" | sed -n '1p')"
fi

case "$subject" in
  "Merge "* | "fixup! "* | "squash! "* | "amend! "*)
    exit 0
    ;;
esac

type_pattern="$(IFS='|'; echo "${types[*]}")"
pattern="^(${type_pattern})(\([a-z0-9._/-]+\))?!?: [^[:space:]]"

ends_with_period=false
case "$subject" in
  *. | *。 | *．) ends_with_period=true ;;
esac

if grep -Eq "$pattern" <<<"$subject" && [ "$ends_with_period" = false ]; then
  exit 0
fi

{
  echo "件名がConventional Commitsの形式に合っていない: ${subject}"
  echo "形式: <type>(<scope>): <subject>（scopeは省略可，末尾に句点を付けない）"
  echo "type: ${types[*]}"
} >&2
exit 1
