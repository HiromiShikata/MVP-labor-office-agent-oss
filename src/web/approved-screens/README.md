# 承認画面の再現比較

`BROWSER` に Chromium headless shell の実行ファイルを指定し、リポジトリのルートで次を実行します。`ARG` は任意の Chromium 引数です。

```sh
BROWSER="$HOME/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell" ARG=--font-render-hinting=slight npm run visual
```

実行には `python3` と Pillow が必要です。スクリプトは一時ディレクトリにビルド、ローカル D1、Wrangler サーバー、撮影画像を作り、終了時に削除します。

表示される割合は、承認画像と撮影画像の同じ座標を比較し、輪郭の差があるピクセルの割合です。各画面・幅の記録済み上限を 3 桁の小数で超えると失敗します。08 は既存の比較方法と同じく、承認画像と撮影画像のタブ行 56px を除いて比較します。

The command builds the enabled web screens, seeds a disposable local D1 database, captures all twelve screens at 400px and 1280px, and compares them with the approved PNGs. It does not modify `.dev.vars` or repository state.
