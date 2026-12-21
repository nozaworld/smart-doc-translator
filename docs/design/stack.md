# 拡張機能の技術スタック

## TypeScriptとWXTで書く

### 決定

拡張機能はTypeScriptで書き，ビルドとmanifestの生成はWXTに任せる．依存はpnpmで入れ，Nodeとpnpmのバージョンは`mise.toml`で固定する．

### 理由

WXTはViteをもとにしたChrome拡張用の枠組みで，エントリーポイントのファイルからmanifestを生成し，開発中は拡張機能を自動で再読み込みする．比べた候補は2つあった．ViteとCRXJSの組み合わせでは，manifest.jsonを手で書いて保つことになる．ビルドを置かない素のJavaScriptでは，型の検査がなく，Prompt APIやTranslator APIの呼び出しの誤りを実行するまで見つけられない．

### トレードオフ

WXTは0.x系で，バージョンを上げると設定やAPIが変わることがある．WXTの更新はRenovateのPRで1つずつ確かめる．

## lintと整形はBiome，テストはVitestとPlaywright

### 決定

lintと整形はBiomeで行い，テストはVitestの単体テストで行う．ページの変化に合わせて訳す処理は，PlaywrightとChromiumで拡張機能を読み込み，Reactで作ったSPAの見本のページで確かめる（結合テスト）．Gemini Nano・Translator API・tev1は，テストではモックにする．結合テストでは，ビルドのモード`e2e`でTranslator APIを偽物（訳文の先頭に印を付ける）に差し替え，見本のページへの権限を足す．

### 理由

Biomeはlintと整形を1つの道具と1つの設定ファイルにまとめるので，lefthookとCIに組み込む箇所が1つで済む．ESLintとPrettierの組み合わせは，プラグインが多い代わりに，2つの道具の設定を揃えて保つことになる．VitestはViteの設定を共有でき，WXTが`wxt/testing`でVitest用のプラグインを用意している．Gemini NanoとTranslator APIはChromeの中でだけ動き，tev1はOllamaの実行を前提にするので，CIでは実物を呼べない．そのため，テストでは用語の抽出やプレースホルダの置き換えのような純粋な処理を確かめ，外部のモデルはモックにする．

### 理由（結合テスト）

SPAでの遷移や，Reactがページを書き換えたときの振る舞いは，happy-domの単体テストでは再現できない．Chrome 137以降の正式なChromeは`--load-extension`のフラグを受け付けず，Chrome for Testingと新しいプロファイルでは端末内のAIが止まっているので，本物のTranslator APIを自動で使う構成は取れない．そのため，結合テストはDOMの扱いの回帰を確かめる範囲に絞った．見本のページは，Reactの更新との衝突を再現できるようにReactで作り，ネットワークにつながずに実行できるよう`tests/e2e/fixture`に置く．

### トレードオフ

Biomeは，ESLintのプラグインにある一部の規則（ブラウザ拡張に固有の規則など）を持たない．本物のTranslator APIとtev1を使った訳の質は自動の検査に含めず，人がChromeに読み込んで確かめる．結合テストはChromiumの取得でCIが1〜2分長くなるので，`mise run lint`とは別のタスク（`mise run test:e2e`）にし，CIでは別のジョブで実行する．

## 依存の更新はRenovateに任せる

### 決定

npmの依存，`mise.toml`のツール，GitHub Actionsの更新は，RenovateのPRで行う．

### 理由

`scripts/check-branch-name.sh`がすでに`renovate/`のブランチを通すので，Renovateは今の規約にそのまま収まる．Renovateは`mise.toml`のツールのバージョンも更新の対象にできるので，npmの依存とツールの更新を1つの仕組みにまとめられる．

### トレードオフ

RenovateのPRの件名は英語の`chore(deps): ...`になり，件名を日本語で書く規約から外れる．Renovateの件名はConventional Commitsの形式には合うので，`check-commit-msg.sh`は通る．

## 経緯

- 2026-12-21: ~~Chromeの中での動作は自動の検査に含めない~~．SPAへの対応でページの変化を確かめる必要が出たため，PlaywrightとChromiumの結合テストを足した（#22）．
