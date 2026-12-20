#!/usr/bin/env bash
set -euo pipefail

types=(feat fix docs style refactor perf test build ci chore revert)

if [ "$#" -ne 1 ]; then
  echo "usage: $0 <branch-name>" >&2
  exit 2
fi

branch="$1"
type_pattern="$(IFS='|'; echo "${types[*]}")"

if grep -Eq "^(${type_pattern})/([0-9]+-)?[a-z0-9]+(-[a-z0-9]+)*$" <<<"$branch"; then
  exit 0
fi

if grep -Eq '^renovate/' <<<"$branch"; then
  exit 0
fi

{
  echo "ブランチ名が規約に合っていない: ${branch}"
  echo "形式: <type>/<slug> または <type>/<issue番号>-<slug>（slugは英小文字・数字・ハイフン）"
  echo "type: ${types[*]}"
} >&2
exit 1
