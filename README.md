# smart-doc-translator

英語の公式ドキュメントを日本語に訳すChrome拡張．機械翻訳では，`Pod`や`useEffect`のように英語のまま読むべき技術用語まで訳されてしまう．この拡張は，ページから用語の候補を取り出し，ローカルLLMのtev1（Ollama）が英語のまま残すかを判定してから，ChromeのTranslator APIとGemini Nano（Prompt API）で訳す．

今の段階では，開発の土台（検査・CI・WXTの雛形）だけがあり，翻訳の機能はまだない．作る予定の処理の流れは次のとおり．

```mermaid
flowchart TD
  page[公式ドキュメントのページ] --> extract[用語の候補をルールで取り出す]
  extract -->|code要素・識別子・URL| keep[英語のまま残す]
  extract -->|その他の候補| dict{判定の辞書にあるか}
  dict -->|ある| decided[辞書の判定を使う]
  dict -->|ない| tev1[tev1が英語のまま残すかを判定する]
  tev1 --> save[(判定の辞書に保存)]
  save --> decided
  keep --> mask[残す語をプレースホルダに置き換える]
  decided --> mask
  mask --> translate[Translator APIかGemini Nanoで訳す]
  translate --> unmask[プレースホルダを元の語に戻す]
  unmask --> show[訳文をページに表示する]
```

tev1はOllamaで動くローカルLLMで，英語の原文の一文と候補の語を受け取り，英語のまま残す確率を返す．tev1の検証は英語だけなので，tev1には訳文を渡さない．

## 動かすのに要るもの

- デスクトップのChrome（Translator APIはChrome 138以降，Gemini Nanoの日本語の入出力はChrome 149以降）
- Ollamaと，tev1のモデル（`ollama pull tev1`）
- Ollamaの環境変数`OLLAMA_ORIGINS`に`chrome-extension://*`を入れておく．入れていないと，Ollamaは拡張機能からのリクエストを403で拒否する．
  - コマンドで起動する場合: `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`
  - macOSのアプリで起動する場合: `launchctl setenv OLLAMA_ORIGINS "chrome-extension://*"`を実行してから，Ollamaを終了して開き直す．メニューバーからの終了が拒まれたときは，`pgrep -l -i ollama`で出るプロセスを`kill`で終了させる．`launchctl`の設定はMacを再起動すると消えるので，再起動のたびに入れ直す．

## 開発の手順

```sh
mise install
pnpm install
mise exec -- lefthook install
pnpm dev
```

`pnpm dev`はWXTの開発サーバを起動し，拡張機能を読み込んだChromeを開く．検査は`mise run lint`，ビルドは`pnpm build`で行い，ビルドの結果は`.output/`に出る．

開発の規約は[AGENTS.md](AGENTS.md)，検査のスクリプトは[scripts/README.md](scripts/README.md)にある．技術検証（issue #1）のコードは#6で削除した．結果は[docs/design/pipeline.md](docs/design/pipeline.md)にある．

## 設計の理由

- [docs/design/stack.md](docs/design/stack.md): 拡張機能の技術スタックと依存の更新
- [docs/design/process.md](docs/design/process.md): 開発の規約と，AIエージェントの操作の範囲
- [docs/design/pipeline.md](docs/design/pipeline.md): 用語の判定と翻訳の構成（技術検証の結果にもとづく）
- [docs/design/extension.md](docs/design/extension.md): 拡張機能の操作と，backgroundとコンテンツスクリプトの役割
