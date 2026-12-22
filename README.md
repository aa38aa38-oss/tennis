# 野雞網球隊

手機直式網球遊戲,九隻雞、九種大絕,有劇情模式、單打和 8 強賽。

線上玩:https://aa38aa38-oss.github.io/tennis/

- 操作:左右拖曳跑位,外圈縮到內圈時往上滑擊球,能量集滿後按右下角放大絕。
- 本機執行:`python -m http.server 8765`,打開 http://localhost:8765
- 美術:Gemini 原圖放在 `art_src/`,執行 `python tools/prep.py` 轉成 `assets/`。
- 平衡模擬:`node tools/sim.js`
