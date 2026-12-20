# spike

issue #1の技術検証に使うファイルを置く．検証のページは`entrypoints/spike/`にあり，ビルドすると拡張機能の`spike.html`になる．issue #1を閉じたら，このフォルダと`entrypoints/spike/`を削除する．

| ファイル | 役割 |
|---|---|
| `eval-terms.json` | tev1の精度を測る評価データ．用語，その用語を含む一文，英語のまま残すかの正解（`keep`）を持つ |
| `evaluation.ts` | tev1へのリクエストの組み立てと，正答率の集計 |
| `placeholder.ts` | 残す語をプレースホルダに置き換える処理と，訳文の中で崩れずに残ったかの判定 |
| `chrome-ai.d.ts` | Translator APIとPrompt APIの型（検証に使う範囲だけ） |

## 評価データの見直し

`eval-terms.json`の`keep`は，AIエージェントが付けた下書きで，日本語版の公式ドキュメント（Kubernetes・React・MDN）での表記の慣習に合わせてある．作者が見直して確定する．

- `keep: true`は，訳文でも英語の綴りのまま書く用語（`Pod`，`Promise`，`props`など）．`keep: false`は，日本語やカタカナで書く用語（`container`→コンテナ，`Hook`→フックなど）．
- 判断が分かれる用語には`note`を付けた（`Node`，`Effect`，`props`，`state`，`Hook`，`thenables`）．
- Kubernetesの例文は，ページの抽出の都合で，原文と一字一句同じとは限らない．判定の材料としては使える．

## 実行の手順

Gemini Nanoは普段使っているChromeのプロフィールにダウンロードされるので，`pnpm dev`が開くChromeでなく，普段のChromeに読み込んで確かめる．

1. Ollamaを0.35以降にし，`ollama pull tev1`でモデルを取得する．
2. Ollamaが拡張機能からのリクエストを受け付けるように，`OLLAMA_ORIGINS`に`chrome-extension://*`を入れて起動し直す．
   - コマンドで起動する場合: `OLLAMA_ORIGINS="chrome-extension://*" ollama serve`
   - macOSのアプリで起動する場合: `launchctl setenv OLLAMA_ORIGINS "chrome-extension://*"`を実行してから，アプリを起動し直す
3. `pnpm build`でビルドし，Chromeの`chrome://extensions`でデベロッパーモードをオンにして，「パッケージ化されていない拡張機能を読み込む」から`.output/chrome-mv3`を選ぶ．
4. `chrome://extensions`に表示される拡張機能のIDを使い，`chrome-extension://<ID>/spike.html`を開く．
5. ページのボタンを上から順に押す．
   - 「Translator APIを確かめる」「Prompt APIを確かめる」: 使えるか（`availability`）と，例文の訳文と所要時間を記録する．初回はモデルのダウンロードが始まる．
   - 「1件だけ送って応答を見る」: tev1の応答の生のJSONを表示する．応答の形が`evaluation.ts`の`readNoul`の想定と違えば，全件の評価の前に直す．
   - 「評価データ全件で精度を測る」: 正答率，誤った判定の一覧，応答の時間を表示する．
   - 「Translator APIで書式を比べる」: プレースホルダの書式ごとに，訳文の中で崩れずに残った割合を表示する．置き換えなしで英語のまま残った用語の数も比べのために出す．
6. 「結果をJSONで保存する」を押す．Chromeのダウンロード先（既定はmacOSの「ダウンロード」フォルダ）に`spike-results-<時刻>.json`が保存され，同じ内容がページの下の欄にも表示される．ダウンロードされなかったときは，「結果のJSONをコピーする」でクリップボードにコピーする．
7. 保存したファイルかコピーした中身を，issue #1に添付する．

各ボタンの結果はページの中だけに保持されるので，ページを閉じたり再読み込みしたりすると消える．保存かコピーは，ページを閉じる前に行う．

Gemini Nanoが使えるかは，`chrome://on-device-internals`でも確かめられる．Prompt APIのハードウェアの条件は，空き容量22GB以上，VRAM 4GB超，RAM 16GB以上である．

## 結果の読み方

tev1を採るかは，正答率で3段階に決める（issue #1）．

| 正答率 | 判定 |
|---|---|
| 90%以上 | `tev1`: tev1で判定する |
| 80%以上90%未満 | `tev1-with-dictionary`: tev1で判定し，判定を上書きできる辞書を前提にする |
| 80%未満 | `fallback`: 判定をGemini Nanoか，ルールと辞書に切り替える |

正答率は，応答を読めた判定だけを分母にする．応答を読めなかった件数は「失敗」として別に表示する．
