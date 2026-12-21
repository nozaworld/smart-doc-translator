# smart-doc-translator

英語の公式ドキュメントを日本語に訳すChrome拡張．機械翻訳では，`Pod`や`useEffect`のように英語のまま読むべき技術用語まで訳されてしまう．この拡張は，英語のまま残す語をルール・サイトのグロッサリー・辞書・ローカルLLMのtev1（Ollama）で決め，残す語をプレースホルダに置き換えてから，ChromeのTranslator APIで訳す．

ツールバーのボタンを押したページの本文を訳し，原文を訳文で置き換える．もう一度押すと原文に戻る．Chromeウェブストアには公開しないので，ソースからビルドして読み込む．

## 要るもの

- デスクトップのChrome 138以降（Translator APIを使う）
- [mise](https://mise.jdx.dev/)（Node.jsとpnpmのバージョンを`mise.toml`にそろえる）
- Ollamaとtev1のモデル（任意）．なくても訳せるが，`<code>`に現れる小文字の語（`props`など）を英語のまま残すかの判定にtev1を使う

## 入れ方

```sh
git clone https://github.com/nozaworld/smart-doc-translator.git
cd smart-doc-translator
mise install
pnpm install
pnpm build
```

1. Chromeで`chrome://extensions`を開き，右上の「デベロッパー モード」を有効にする．
2. 「パッケージ化されていない拡張機能を読み込む」を押し，`.output/chrome-mv3`のフォルダを選ぶ．`.output`はドットで始まる隠しフォルダなので，macOSのファイル選択の画面では`Command`＋`Shift`＋`.`で表示する．
3. ツールバーのパズルのアイコンから，Smart Doc Translatorをピン留めする．

新しいバージョンを入れるときは，`git pull`と`pnpm build`の後，`chrome://extensions`でこの拡張機能の再読み込みのボタンを押す．メジャーのバージョン（1.0.0の後は先頭の数字）が上がったときは，入れ方の手順か，書き出した辞書のJSONの形式が変わっているので，この節と`git log`で変更の内容を確かめる．

## Ollamaの準備（tev1を使う場合）

1. Ollamaを入れ，`ollama pull tev1`でモデルを取得する．
2. Ollamaの環境変数`OLLAMA_ORIGINS`に`chrome-extension://*`を入れる．入れていないと，Ollamaは拡張機能からのリクエストを403で拒否する．
   - コマンドで起動する場合: `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`
   - macOSのアプリで起動する場合: `launchctl setenv OLLAMA_ORIGINS "chrome-extension://*"`を実行してから，Ollamaを終了して開き直す．メニューバーからの終了が拒まれたときは，`pgrep -l -i ollama`で出るプロセスを`kill`で終了させる．`launchctl`の設定はMacを再起動すると消えるので，再起動のたびに入れ直す．

## 使い方

- 訳す: 訳したいページで，ツールバーの拡張機能のボタンを押す．右下に進み具合が出る．Translator APIの日本語の言語パックが入っていないときは，ページに出るボタンでダウンロードを始める．
- 訳した後に増えた本文: もう一度ボタンを押すまでは，SPAのページ遷移や折りたたみを開く操作で本文が増えても，自動で訳す．
- 原文に戻す: もう一度ボタンを押す．ページを移った後に押しても，そのときページにある訳文を原文に戻し，以後は自動で訳さない．
- 訳さない語を登録する: ページで英語の語を選び，右クリックのメニューの「訳さない語に登録」を選ぶ．登録できるとボタンに✓が出る．
- 登録した語を見る・消す: ボタンを右クリックして「オプション」を開く．「判定の辞書」の表で，語ごとに「英語のまま残す」「訳す」を追加・削除できる．「サイトのグロッサリー」の表には，サイトごとに自動で集めた見出し語が載る．
- tev1のモデルを選ぶ: オプションページで`tev1`と`tev1:0.8b`から選ぶ．

拡張機能の名前・説明・ボタンの説明・右クリックのメニューは，Chromeの表示言語が日本語なら日本語，それ以外なら英語で出る．

## 注意点

- 文頭の大文字の語は，同じページの文の途中に大文字で現れる語，グロッサリーの語，辞書の語だけを残す．文頭にだけ現れる語は訳されるので，残したい語は右クリックで登録する．
- 見出しの訳は不自然になることがある（`Cancel a Workflow`が「キャンセル Workflow」になる）．
- 残す語だけでできた見出し（Temporalの`Reset a Workflow Execution`）は英語のまま残る．
- Chromeの組み込みの翻訳（「英語を常に翻訳」）が有効だと，この拡張の訳文がさらに訳されて崩れる．訳すページでは組み込みの翻訳を止めておく．
- Ollamaに届かないときは，ルールと辞書だけで判定して訳し，その旨を右下に表示する．

## 確かめた結果

Chromeに読み込み，Kubernetesのドキュメント（グロッサリーから166語を取得）とTemporalのドキュメント（グロッサリーから138語を取得）のページを訳して確かめた．Temporalのcancellationのページは，34ブロックを約0.9秒で訳した．

## 処理の流れ

```mermaid
flowchart TD
  page[ボタンを押したページ] --> extract[本文のブロックと語を取り出す]
  extract -->|code要素・識別子・URL・ファイルのパス| keep[英語のまま残す]
  extract -->|文頭以外の大文字の語・略語| keep
  extract -->|サイトのグロッサリーの見出し語| keep
  extract -->|codeに現れる小文字の語| dict{辞書にあるか}
  dict -->|ある| decided[辞書の判定を使う]
  dict -->|ない| tev1[tev1が英語のまま残すかを判定する]
  tev1 --> cache[(判定の結果をモデルごとに保存)]
  cache --> decided
  keep --> mask[文ごとに，残す語をプレースホルダに置き換える]
  decided --> mask
  mask --> translate[Translator APIで訳す]
  translate --> check{プレースホルダと残す語がそろっているか}
  check -->|そろっている| unmask[プレースホルダを元の語に戻す]
  check -->|崩れた| mask
  unmask --> show[原文を訳文で置き換える]
```

tev1はOllamaで動くローカルLLMで，英語の原文の一文と候補の語を受け取り，英語のまま残す確率を返す．tev1の検証は英語だけなので，tev1には訳文を渡さない．

## 開発の手順

```sh
mise install
pnpm install
mise exec -- lefthook install
pnpm dev
```

`pnpm dev`はWXTの開発サーバを起動し，拡張機能を読み込んだChromeを開く．検査は`mise run lint`，ビルドは`pnpm build`で行い，ビルドの結果は`.output/`に出る．

結合テストは`mise run test:e2e`で行う．`e2e`のモードでビルドし（`.output/chrome-mv3-e2e`），Playwrightのブラウザ（Chromium）に読み込んで，`tests/e2e/fixture`のReactの見本のページで確かめる．このモードでは，Translator APIの代わりに訳文の先頭へ`【訳】`を付ける偽物を使う．初めて実行する前に，`pnpm exec playwright install chromium`でChromiumを入れる．

アイコンは`assets/icon.svg`を正本とし，`scripts/build-icons.sh`で`public/icon/`のPNGを書き出す．名前・説明などの文言は`public/_locales/`の`ja`と`en`にある．

開発の規約は[AGENTS.md](AGENTS.md)，検査のスクリプトは[scripts/README.md](scripts/README.md)にある．技術検証（issue #1）の結果は[docs/design/pipeline.md](docs/design/pipeline.md)にある．

## 設計の理由

- [docs/design/stack.md](docs/design/stack.md): 拡張機能の技術スタックと依存の更新
- [docs/design/process.md](docs/design/process.md): 開発の規約と，AIエージェントの操作の範囲
- [docs/design/pipeline.md](docs/design/pipeline.md): 用語の判定と翻訳の構成（技術検証の結果にもとづく）
- [docs/design/extension.md](docs/design/extension.md): 拡張機能の操作，backgroundとコンテンツスクリプトの役割，配り方
