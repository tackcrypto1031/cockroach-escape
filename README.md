# 蟑螂大逃亡

[![蟑螂大逃亡](assets/og.jpg)](https://tackcrypto1031.github.io/cockroach-escape/)

第一人稱 3D 反應小遊戲。你是一隻蟑螂，會自己跑去吃餅乾；拖鞋打下來的瞬間，閃開。

**[開始玩](https://tackcrypto1031.github.io/cockroach-escape/)**：電腦和手機的瀏覽器都能玩，不用安裝。

## 玩法

| | 電腦 | 手機 |
|---|---|---|
| 閃躲（紅圈一出現馬上按，越快越好） | 空白鍵 | 點畫面 |
| 起飛（看到「快按！」就按，共三次） | T | 起飛鈕 |
| 暫停 | Esc | 右上角 |

- 吃餅乾 +10 分；飛到腿上 +20、手上 +30、臉上 +50。
- 反應時間從 1 秒開始，每 10 秒縮短 0.1 秒，最短 0.2 秒。
- 滿 1000 分通關，被打中三次就逃回蟑螂窩。

## 在自己的電腦上執行

沒有建置步驟，用任何靜態網頁伺服器開啟這個資料夾即可，例如：

```
python -m http.server 8000
```

## 使用的素材

- [three.js](https://threejs.org/)（MIT，授權文字在 `lib/three.LICENSE.txt`）
- 家具與雜物模型：[Poly Haven](https://polyhaven.com/)（CC0）
- 人物、衣服與皮膚：[MakeHuman](https://static.makehumancommunity.org/) 素材包（CC0）
- 字型：Google Fonts 的 Noto Sans TC 與 Anton（SIL OFL）
