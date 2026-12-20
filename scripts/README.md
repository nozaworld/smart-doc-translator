# scripts

検査とGitHubの設定のシェルスクリプトを置く．検査のスクリプトは，`mise.toml`のタスク，`lefthook.yml`，`.github/workflows/`から呼ばれる．

| スクリプト | 役割 | 呼び出し元 |
|---|---|---|
| `check-commit-msg.sh` | commitの件名とPRのタイトルがConventional Commitsの形式かを調べる．typeの一覧の正本 | lefthook（commit-msg），pr-checks |
| `check-branch-name.sh` | ブランチ名が`<type>/<slug>`か`<type>/<issue番号>-<slug>`かを調べる．Renovateの`renovate/`も通す | lefthook（pre-push），pr-checks |
| `check-public-data.sh` | 公開できない可能性のあるデータ（IPアドレス・メールアドレス・MACアドレス・SOPSの暗号文・ageの秘密鍵・ホームフォルダのパス）を，gitの管理下のファイルから探す | `mise run lint:public-data`，lefthook（pre-commit） |
| `public-data-allowlist.txt` | `check-public-data.sh`が許す値の正規表現（1行に1つ，`grep -E`の書式）．予約済みのIPアドレスと文書用のドメインを載せている | `check-public-data.sh` |
| `setup-github-repo.sh` | GitHubのリポジトリの設定（squash mergeだけを許す，ラベルの同期，mainのruleset）を行う | 保守担当が手で実行する |
| `build-icons.sh` | `assets/icon.svg`から，`public/icon/`に16・32・48・128pxのPNGを書き出す．rsvg-convert（librsvg）を使う | アイコンを変えたときに手で実行する |

## 注意点

- `public-data-allowlist.txt`の正規表現に一致した行は，同じ行に別の値があっても検出から外れる．許可の正規表現は，対象の値だけに一致するように狭く書く．
- `setup-github-repo.sh`が設定するrulesetは，privateのリポジトリではGitHubの有料のプラン（Pro・Team）でしか使えない．Freeのプランでは，publicにしてから実行する．
- `setup-github-repo.sh`の必須の検査（`REQUIRED_CHECKS`）は，`.github/workflows/`のjobの名前と一致させる．jobの名前を変えたら，両方を直す．
