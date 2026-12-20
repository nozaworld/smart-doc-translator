---
name: fix-issue
description: 'Use when starting work on a GitHub issue (e.g. "issue #12 をやって", "#12 に着手") - walks the team flow in order without skipping steps: read the issue, duplicate check, branch from origin/main with a valid name, implement, commit via git-commit skill, open a PR that passes the CI checks when the user asks.'
arguments: [issue]
argument-hint: "[issue-number]"
---

# Fix Issue

issue から作業を始めるときの手順書．開発フロー（AGENTS.md「開発フロー」）の手順を，抜かさず順番どおりに踏むために使う．
規約の中身はそちらに書き，ここへは複製しない．

## 手順

1. issue を読む: `gh issue view <番号>` で本文・ラベル・コメントを読む．
   issue 本文が scope の境界．
2. 重複確認: `gh pr list --state all --search "<キーワード>"` で，同じテーマが
   別ブランチで実装中・merge 済みでないかを確認する．進行中なら着手せず報告して止まる．
3. 曖昧さ判定: 前提の曖昧さが大きければ `grill-me`（仕様文書があるなら
   `grill-spec`）で認識を揃え，結論を issue 本文へ書き戻してから続行する．
4. branch 作成: `git fetch origin && git switch -c <type>/<issue番号>-<slug> origin/main`
   （命名規約は `scripts/check-branch-name.sh` で定義している．issue 番号は任意だが，あるなら付ける）．
5. 実装: issue の完了条件を満たす変更を書く．`mise run lint` と `pnpm build` が
   通ることを確かめる．AI エージェントはローカルの検査までを行い，Ollama のモデルの
   取得・実行とウェブストアへの公開はしない（AGENTS.md「作業上のルール」）．
6. commit: `git-commit` skill で message を生成し，ファイル経由（`-F`）で commit する．
7. PR: ユーザーの指示があれば `gh pr create` で作る（タイトルは Conventional Commits，
   body はファイル経由で `Closes #<番号>` を含める）．pr-checks・static-checks
   が通ることを `gh pr checks` で確認する．issue やPRの本文には，
   個人情報（氏名・メールアドレスなど）と secret を書かない．
8. merge: CI が通ったら，保守担当が squash merge する．

## 途中判断

- scope が issue 本文を超えそうになったら，branch を広げずに issue 分割を提案する．
