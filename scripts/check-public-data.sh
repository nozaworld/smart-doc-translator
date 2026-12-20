#!/usr/bin/env bash
set -euo pipefail

repo_root="$(git rev-parse --show-toplevel)"
cd "$repo_root"

allowlist="scripts/public-data-allowlist.txt"
self="scripts/check-public-data.sh"

ipv4='(^|[^0-9.])([0-9]{1,3}\.){3}[0-9]{1,3}([^0-9.]|$)'
email='[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'
mac='([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}'
sops_data='ENC\[AES256_GCM,'
age_secret='AGE-SECRET-KEY-1'
home_path='/(Users|home)/[A-Za-z0-9._-]+/'

pattern="${ipv4}|${email}|${mac}|${sops_data}|${age_secret}|${home_path}"

status=0
while IFS= read -r -d '' file; do
  case "$file" in
    "$self" | "$allowlist") continue ;;
  esac
  [ -f "$file" ] || continue
  grep -Iq . "$file" 2>/dev/null || continue

  matches="$(grep -nE "$pattern" "$file" || true)"
  [ -n "$matches" ] || continue

  if [ -f "$allowlist" ]; then
    matches="$(printf '%s\n' "$matches" | grep -vEf <(grep -vE '^(#|$)' "$allowlist") || true)"
  fi
  [ -n "$matches" ] || continue

  while IFS= read -r line; do
    echo "${file}:${line}" >&2
  done <<<"$matches"
  status=1
done < <(git ls-files -z --cached --others --exclude-standard)

if [ "$status" -ne 0 ]; then
  {
    echo
    echo "公開できない可能性のあるデータ（IPアドレス・メールアドレス・MACアドレス・SOPSの暗号文・ageの秘密鍵・ホームフォルダのパス）が見つかった．"
    echo "個人情報とsecretはリポジトリに置かない．公開してよい値なら ${allowlist} に正規表現を足す．"
  } >&2
fi

exit "$status"
