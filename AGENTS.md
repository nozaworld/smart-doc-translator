# このリポジトリについて

英語の公式ドキュメントを，技術用語を英語のまま残して日本語に訳すChrome拡張を作るリポジトリ．ローカルLLMのtev1（Ollama）で用語を英語のまま残すかを判定し，ChromeのTranslator APIで訳す．Gemini Nano（Prompt API）への切り替えは，使える環境を確かめてから決める．リポジトリはpublicにする．

人とAIエージェント（Claude Codeほか）が共通で読む開発ガイド．`CLAUDE.md`は`@AGENTS.md`の1行でこのファイルを読み込むだけなので，編集はこのファイルに対して行う．

## 環境

- ツールのバージョンは`mise.toml`で固定し，`mise install`で入れる．検査は`mise run lint`にまとめる．
- 拡張機能はTypeScriptとWXTで書き，依存はpnpmで入れる．lintと整形はBiome，単体テストはVitest，結合テストはPlaywrightで行う．
- 検査は，lefthook（`lefthook.yml`）とGitHub Actions（`.github/workflows/`）の両方で行う．

## リポジトリ構成

```
.github/          PR・issueのテンプレート，ラベルの定義，Actions（pr-checks・static-checks）
.claude/          Claude Codeの権限の設定（settings.json），共有のskill（skills/）
entrypoints/      WXTのエントリーポイント（background・content scriptなど）
tests/            Vitestの単体テストと，Playwrightの結合テスト（e2e/）
lib/              ページの本文の取り出し，プレースホルダ，tev1の判定など，entrypointsから使う処理
assets/           アイコンの正本（SVG）
public/           ビルドの出力にそのまま入るファイル（アイコンのPNG，_localesの日本語と英語の文言）
scripts/          検査とGitHubの設定のシェルスクリプト
docs/design/      テーマごとの設計の理由（docs/design/README.md）
wxt.config.ts     WXTの設定（manifestの内容）
playwright.config.ts  Playwrightの設定（結合テスト）
package.json      依存とpnpmのスクリプト
mise.toml         ツールのバージョンと検査のタスク
lefthook.yml      commit・pushの前の検査
renovate.json     依存の更新のPRを作るRenovateの設定
biome.json        Biomeの設定
.yamllint.yml     yamllintの設定
.editorconfig     エディタの基本の設定
```

README.mdには，仕様，実行の手順，注意点，確かめた結果など，ファイルから読み取れない内容だけを書く．設計の理由は`docs/design/`にテーマごとに書き，README.mdの末尾の「設計の理由」の節からリンクする．README.mdは各フォルダにも置き，リポジトリ直下は全体を抽象的に，深いフォルダほど詳しく書く．同じ内容は2か所に書かず，浅いREADME.mdから深いREADME.mdへ案内する．フォルダを足したり役割を変えたりしたら，該当するREADME.md（全体の構成に関わるならリポジトリ直下のREADME.mdも）を更新する．

## はじめに（clone後に一度だけ行う）

```sh
mise install
pnpm install
mise exec -- lefthook install
```

## 規約

- スクリプトと設定ファイルにコメントを書かない．設計の理由は`docs/design/`に，仕様・実行の手順・注意点はREADME.mdに書く（[docs/design/process.md](docs/design/process.md)）．yamllint・shellcheck・Biomeへの指示のコメントは書いてよい．
- シェルスクリプトは`set -euo pipefail`で始め，macOSのbash 3.2でも動く書き方にする（`mapfile`などのbash 4の機能を使わない）．shellcheckを通す．
- TypeScriptはBiomeと`tsc --noEmit`を通す．
- YAMLはyamllint（`.yamllint.yml`）を通す．

## 現在地

変わりやすい状況はこのファイルに書かず，次の正本を参照する．作業の前に読むこと．

- 今の仕様: ファイルと設定
- 実行の手順と注意点: README.md
- 進行中の作業と未解決の問い: GitHubのopenなissue（`gh issue list`）

## 開発フロー

- `origin/main`からブランチを切る．名前は`<type>/<slug>`（issueがあれば`<type>/<issue番号>-<slug>`）．
- PRのタイトルもConventional Commits形式にし，CIのpassを待ってsquash mergeする．
- PRを積み重ねない（別のPRのブランチをbaseにしない）．squash mergeでは，後のPRがmainと衝突する．PRはmainをbaseに1つずつ出し，前のPRに依存する変更は，前のPRがmergeされてから`origin/main`の上に載せ直す．PRを作ったら，mainにmergeできる状態（`mergeStateStatus`が`CLEAN`）かを確かめる．
- mainのrulesetは`scripts/setup-github-repo.sh`が設定する（`scripts/README.md`）．

## 作業上のルール

- ファイルの作成・編集，コマンドの実行は，明示的な指示がない限り行わない．
- 作業内容やコマンドは，実行前に提示し，承認を得てから実行する．
- コミットは，このルールの例外とする．機能ごとに，私の指示なしに，適切なコメント（コミットメッセージ）をつけて適宜行うこと．コミットは作業用のブランチ（`<type>/<slug>`）上で行い，mainには直接コミットしない．
- push・PRの作成・mergeは，私の指示を受けてから行う．
- AIエージェントが行うのはローカルの検査（pnpmのlint・typecheck・test・buildと`mise run`のタスク）まで．Ollamaのモデルの取得と実行（`ollama pull`・`ollama run`）と，Chromeウェブストアへの公開は行わない（[docs/design/process.md](docs/design/process.md)）．
- 実装や修正を行った場合は，`mise run lint`と`pnpm build`を通してから完了を報告する．Chromeに読み込んで確かめていない動作は，確かめたと書かない．
- rm -rfなど破壊的な操作は，疑わしい場合に，その旨を明示して報告する．
- 長い実行ログや設定の全文は，まず必要な項目とエラーの周辺だけを読み，足りなければ範囲を広げる．
- 個人情報（氏名・メールアドレス・ホームフォルダのパス）とsecret（APIキー・ウェブストアの認証情報）は，このリポジトリのファイル・issue・PRに書かない．

## コミットメッセージ

- Conventional Commits形式（`<type>(<scope>): <subject>`）で，件名は日本語，本文は「なぜ」を中心に書く．1コミット1目的．
- typeの一覧と機械検査の正本は`scripts/check-commit-msg.sh`，書き方の詳細と例は`git-commit`のskill（`.claude/skills/git-commit/SKILL.md`）．
- フッターに`Co-Authored-By: Claude`のような共同コミット者の記載は行わない．

## AIエージェント向けの補足

- 設計判断を含む実装の着手前は，`grill-me`で判断を1つずつ確かめながら進める（入力に文書（仕様・設計の理由・issue）があれば`grill-spec`）．
- issueから作業を始めるときは`fix-issue`，commitメッセージは`git-commit`のskillを使う．
- プロジェクトの概要は，README.mdだけを読んでつかむ．`docs/design/`は，設計を変えるときと，設計に疑問をもったときに，README.mdの「設計の理由」から開いて読む．各ファイル末尾の「経緯」の節は，変更の経緯を追うときだけ読む．
- 方針を変えるときと長く続く判断（技術選定・リポジトリ全体のルール）は，`manage-design`に従い`docs/design/`を確かめ，記録する．
- 日本語の文章（README・設計の理由・issue・PR）を書く・推敲するときは，`japanese-natural-writing`のskillに従う．
- secret（`.env`・ウェブストアの認証情報など）と個人情報をcommitしない．
