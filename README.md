# Virtua Style Racing (WebGL Prototype)

WebGL (`Three.js`) で作成した、`Virtua Racing` 風のローポリ・レースゲームの最小プロトタイプです。

## Screenshot

![Gameplay Screenshot](assets/readme-screenshot.png)

## Run

```bash
git clone git@github.com:Shikase443/codex_drivegame.git
cd codex_drivegame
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

- F1風のプレイヤー車とAI車
- スタート/ゴールゲート
- ミニマップ / メーター / HUD
- 追従カメラ
- ループコース + ラップカウント
- オフロード時の減速
- `Three.js` は CDN (`unpkg`) から読み込み
