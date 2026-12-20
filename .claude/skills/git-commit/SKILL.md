---
name: git-commit
description: "Use when a commit message is needed for the current diff — on explicit request, or immediately before an authorized commit. Generate the message only. Whether to run git commit follows AGENTS.md."
---

# Git Commit Message

Generate commit message

## General Rules
- Write the subject in Japanese by default (the checker accepts any language; follow the user's preference if stated)
- ALWAYS assume 1 commit = 1 semantic unit
- 件名・本文・フッターの書き方は，下の「コミットメッセージの規約」に従う（この skill が正本．AGENTS.md には要点だけを置く）

## コミットメッセージの規約

- 件名（1行目）は50文字程度に収め，命令形または動詞で始めて変更内容を端的に書く．末尾に句点・ピリオドは付けない．
- 件名と本文の間に空行を1行入れる．
- 本文は「何を」ではなく「なぜ」変更したかを中心に書く．1行は72文字程度で折り返す．変更前の問題点，変更の意図，影響範囲を必要に応じて記述する．
- 1コミット1目的とし，無関係な変更を混ぜない．
- Conventional Commits形式（`<type>(<scope>): <subject>`）を使用する．typeは次から選ぶ（機械検査の正本は`scripts/check-commit-msg.sh`）．
  - feat：新機能
  - fix：バグ修正
  - docs：ドキュメントのみの変更
  - style：動作に影響しない整形
  - refactor：機能追加やバグ修正を伴わないコード整理
  - perf：性能改善
  - test：テストの追加や修正
  - build：ビルドや依存関係の変更
  - ci：CIの設定の変更
  - chore：補助ツールなど，上のどれにも当たらない変更
  - revert：以前のコミットの取り消し
- Issueや関連情報の参照はフッターに`Closes #123`の形式で記載する．破壊的変更はフッターに`BREAKING CHANGE:`を記載する．
- フッターに`Co-Authored-By: Claude`のような共同コミット者の記載は行わない．

例．

```
fix(auth): トークン期限切れ時の無限リダイレクトを修正

期限切れトークンを検出した際にログインページへ遷移し，
再度リダイレクトが発生していた．リフレッシュ処理を
先に実行するよう変更した．

Closes #123
```

## Hard Requirements
- MUST execute the workflow commands on every invocation of this skill
- NEVER reuse git diff results from a previous turn
- ALWAYS inspect the current repository state in the same turn before generating a commit message
- MUST prefer staged changes when staged changes exist
- If no staged changes exist, MUST inspect unstaged changes instead of staging files automatically
- If neither staged nor unstaged changes exist, MUST say that there is no diff to describe
- MUST check whether the inspected diff is a single semantic unit before generating a commit message
- MUST NOT generate one commit message for a diff that contains multiple unrelated change reasons
- If the diff is multi-concern, MUST tell the user/agent to split the diff first and rerun the skill
- Do not generate a commit message from memory, prior outputs, or earlier inspections

## Trigger Conditions
- When user explicitly asks to create a commit message
- When an authorized commit is about to be made — invoke immediately before each
  commit. Task completion alone (e.g., after read-only work with nothing to
  commit) does not trigger this skill.

## Workflow

### 1. Check Changes

Run these commands on every invocation.

```bash
git diff --cached --stat
```

If the staged diff is non-empty, use staged changes for the rest of the workflow.

If the staged diff is empty, run:

```bash
git diff --stat
```

Use unstaged changes for the rest of the workflow.

### 2. Analyze Diff

- If using staged changes:

```bash
git diff --cached
```

- If using unstaged changes:

```bash
git diff
```

For large diffs (>500 lines), check `--stat` first, then view key files selectively.

If needed for context:
- Read full file for new files
- Check `git log --oneline -5`

### 3. Check Commit Cohesion

- Decide whether the inspected diff is one semantic unit.
- Treat these as split-required signals:
  - unrelated directories or subsystems changed for different reasons
  - docs/process change and runtime/rule change mixed without a single change reason
  - one part could be reverted independently from another part
  - the body would need to describe multiple separate intents
- If split is required, do not invent a single commit message.
- Instead, return a short Japanese split recommendation and 2-4 suggested commit slices.

### 4. Generate Commit Message

Conventional Commits format:

```
<type>[(<scope>)]: <subject>

[<body>]
```

**Types:** `scripts/check-commit-msg.sh` の `types` 一覧が正本．生成前に一覧を確認する．

**Scope:** optional

**Rules:**
- Type: select the option that best describes the changes.
- Subject: 既定は日本語．末尾ピリオドなし，50 字以内．
- Body: optional. Add it when the subject alone cannot explain what/why; wrap at 72 chars and keep it concise.
- 機械検査の正本は `scripts/check-commit-msg.sh`(lefthook の commit-msg フックで強制)．
  強制されるのは type prefix の形式までで，言語・字数・分割判定は検査されない．
  そこはこの skill の生成規約で補う．PR タイトルにも同じ形式を Actions(pr-checks)で強制する
  (squash merge で PR タイトルが main の commit 件名になる)．

**Output Suggestion**

- If the diff is one semantic unit, output just the commit message string. This skill itself does not run `git commit`; whether the agent commits is decided by AGENTS.md「作業上のルール」.
- If split is required, do not output a commit message string. Output only the split recommendation.

## Output Guardrails

- The commit message MUST reflect only the diff inspected in the current turn
- If staged changes exist, the commit message MUST reflect only the staged diff
- If staged changes do not exist, the commit message MUST reflect only the unstaged diff
- If the diff spans multiple semantic units, do not invent a single message
- If there is no diff, do not invent a commit message
- Do not answer until the current-turn inspection steps have completed

## Execution Hygiene（commit を実行する側の規律）

生成した message を使って commit / PR / issue を作る側は，次を守る
（根拠: 複数行日本語や制御文字の argv 直渡しによる gh / git 失敗，
編集スクリプトの失敗を検知せず commit だけ成功して amend + force-push を
強いられた事故の反復）:

- commit message は必ずファイル経由で渡す（`git commit -F <file>`）．PR / issue の
  body も同様に `--body-file` を使い，複数行テキストを argv に直接書かない．
- ファイルを変更するスクリプトと `git commit` を同一のシェル行で連結しない．
  commit の前に `git status` / `git diff --stat` で変更が適用されたことを確認する．
- issue / PR にラベルを指定するときは `.github/labels.yml` に実在するものだけを使う．

## Examples

**Simple commit message:**
```
fix(auth): トークンの有効期限チェックを修正
```

**Commit message with body:**
```
feat(api): ユーザー検索エンドポイントを追加

ユーザー名とメールアドレスに対する曖昧検索を実装
```

**Split required:**
```text
split required: staged diff を先に分割してください

- docs(process): process 文書と ADR を分ける
- chore(agent): worker / rule / skill の強制を分ける
```
