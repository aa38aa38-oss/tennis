# 野雞網球隊

手機直式網球遊戲,九隻雞、九種大絕,有劇情模式、單打和 8 強賽。

線上玩:https://aa38aa38-oss.github.io/tennis/

- 操作:左手推虛擬搖桿前後左右跑位,外圈縮到內圈時右手點「打擊」。對手打出高吊球或弱球時按鍵會變成「殺球!」,點下去就是強力殺球。能量集滿後點上方按鈕放大絕,比賽畫面不會中斷。電腦用方向鍵或 WASD 移動、空白鍵擊球、X 放大絕。
- 本機執行:`python -m http.server 8765`,打開 http://localhost:8765
- 美術:Gemini 原圖分類放在 `art_src/`(角色動作表、跑步動作表、殺球動作表、大絕特寫、劇情圖卡、球場),執行 `python tools/prep.py` 轉成 `assets/`。
- 配樂:`music.js` 即時合成,沒有音檔。
- 平衡模擬:`node tools/sim.js`(電腦互打)、`node tools/play.js 普通 .5`(模擬真人打電腦)
