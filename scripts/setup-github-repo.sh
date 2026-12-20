#!/usr/bin/env bash
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

REQUIRED_CHECKS=(pr-checks static-checks)

repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
echo "対象: ${repo}"

gh repo edit "$repo" \
  --enable-squash-merge \
  --enable-merge-commit=false \
  --enable-rebase-merge=false \
  --delete-branch-on-merge

name="" color="" description=""
flush_label() {
  if [ -n "$name" ]; then
    gh label create "$name" --repo "$repo" --color "$color" --description "$description" --force
  fi
  name="" color="" description=""
}
while IFS= read -r line; do
  case "$line" in
    "- name: "*) flush_label; name="$(printf '%s' "${line#- name: }" | tr -d '"')" ;;
    "  color: "*) color="$(printf '%s' "${line#  color: }" | tr -d '"')" ;;
    "  description: "*) description="$(printf '%s' "${line#  description: }" | tr -d '"')" ;;
  esac
done <.github/labels.yml
flush_label

checks_json="$(printf '%s\n' "${REQUIRED_CHECKS[@]}" | jq -R '{context: .}' | jq -s .)"
ruleset="$(jq -n --argjson checks "$checks_json" '{
  name: "main",
  target: "branch",
  enforcement: "active",
  conditions: {ref_name: {include: ["~DEFAULT_BRANCH"], exclude: []}},
  rules: [
    {type: "deletion"},
    {type: "non_fast_forward"},
    {type: "pull_request", parameters: {
      required_approving_review_count: 0,
      dismiss_stale_reviews_on_push: false,
      require_code_owner_review: false,
      require_last_push_approval: false,
      required_review_thread_resolution: false,
      allowed_merge_methods: ["squash"]
    }},
    {type: "required_status_checks", parameters: {
      strict_required_status_checks_policy: true,
      required_status_checks: $checks
    }}
  ]
}')"

existing="$(gh api "repos/${repo}/rulesets" --jq '.[] | select(.name == "main") | .id')"
if [ -n "$existing" ]; then
  printf '%s' "$ruleset" | gh api --method PUT "repos/${repo}/rulesets/${existing}" --input - >/dev/null
else
  printf '%s' "$ruleset" | gh api --method POST "repos/${repo}/rulesets" --input - >/dev/null
fi
echo "mainのrulesetを設定した（必須の検査: ${REQUIRED_CHECKS[*]}）"
