---
name: manage-design
description: Use when about to change an existing implementation direction or repo-wide rule (check the current reason in docs/design first), or when a long-lived architectural or process decision should be recorded in docs/design. Not for light investigation or local implementation details.
---

# Manage Design

`docs/design/`の設計の理由（nozawardが提唱したDesignの形）を，設計を変える前に確かめ，決定が変わったら書き換えるための手順．書き方の正本は`docs/design/README.md`で，この skill には複製しない．

## 確かめるとき

- 既存の実装方針やリポジトリ全体のルールを変えるときは，先に`docs/design/`を確かめる．軽い調査やローカルな実装の細部では読まない．
- 触るフォルダの README.md の「設計の理由」の節から，対象のファイルを開く．見つからなければ`docs/design/README.md`の表で探す．
- 対象のファイルでは，該当する節の「決定」「理由」「トレードオフ」を読む．末尾の「経緯」の節は，変更の経緯を追う必要があるときだけ読む．
- 結論を返すときは，事実と推測を分け，根拠にしたファイルと節を明示する．該当する節がなければ，「記録がない」と明示する．

## 記録するとき

- 記録する前に，`docs/design/README.md`の「書き方」を読む．
- 新しい決定は，該当するテーマのファイルに節を足す．該当するテーマがなければ，ファイルを足し，`docs/design/README.md`の表と，関係するフォルダの README.md の「設計の理由」の節を更新する．
- 決定が変わったら，その節の「決定」「理由」「トレードオフ」を書き換え，古い決定を末尾の「経緯」の節に1行で残す（日付，斜線を引いた古い決定，変えた理由，PRの番号）．

## 記録するかの判断

- 実装前に判断が必要で，その判断が長く続くなら，記録する．
- その場の実装だけに閉じる判断は，コードのコメントか README.md に書く．
- 「今後，この判断の理由を誰かが知りたくなるか」で判断する．
