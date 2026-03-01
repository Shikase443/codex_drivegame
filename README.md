# Virtua Style Racing (WebGL Prototype)

WebGL (`Three.js`) で作成した、`Virtua Racing` 風のローポリ・レースゲームの最小プロトタイプです。

## Run

```bash
cd /Volumes/ExtendDisk/Projects/VirtuaDriving
python3 -m http.server 5173
```

ブラウザで以下を開いてください。

- http://localhost:5173

## Controls

- `↑`: アクセル
- `↓`: ブレーキ
- `←` / `→`: ステア
- `WASD`: 互換操作も可能
- `R`: リセット

## Notes

- 追従カメラ
- ループコース + ラップカウント
- オフロード時の減速
- `Three.js` は CDN (`unpkg`) から読み込み
