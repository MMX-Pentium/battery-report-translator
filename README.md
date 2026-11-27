# Battery Report Translator

Windows の `powercfg /batteryreport` で生成される `%userprofile%\battery-report.html` の**項目名・見出し・説明文のみ**を、レイアウトを崩さずに翻訳する Chrome 拡張機能（Manifest V3）です。

## 特徴

- **項目名のみ翻訳**: コンピューター名・機種名・数値・日時・`Active` / `Suspended` / `Battery` / `AC` などの値やグラフ（`<canvas>`）はそのまま保持します。
- **レイアウト維持**: 元の表の固定列幅・配色・余白を崩しません。
- **原文の復元・ホバー確認**: ポップアップから翻訳の ON / OFF を即時切替でき、項目名ホバーで原文（英語）を確認できます。
- **JSON ベースの多言語対応**: 現在は日本語（`ja`）を同梱。JSON を追加するだけで他の言語にも柔軟に対応できます。

## インストール（Chrome / Edge）

1. `chrome://extensions/`（Edge は `edge://extensions/`）を開き、**デベロッパー モード**をオンにします。
2. **パッケージ化されていない拡張機能を読み込む**からこのリポジトリのフォルダーを選択します。
3. 拡張機能の **詳細** を開き、**「ファイルの URL へのアクセスを許可する」** をオンにします。
4. `powercfg /batteryreport` で生成された `battery-report.html` をブラウザで開くと自動翻訳されます。

## 言語を追加する

1. `locales/_template.json` を `locales/<言語コード>.json` にコピーし、値（value）を翻訳します。
2. `locales/index.json` の `languages` にエントリを追加します。
3. 拡張機能を再読み込みすると、ポップアップの言語選択に追加されます。
