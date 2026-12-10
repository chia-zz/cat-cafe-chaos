# game-platform-sdk（平台 H5 SDK，從 mrt-squeeze 複製進來的檔案）

- 來源：`game-platform/sdk/h5/dist/game-platform-sdk.mjs`（版本 0.1.0），型別檔 `game-platform-sdk.d.mts` 只供編輯器提示。
- 不要直接改這兩個檔案；平台出新版時整個覆蓋。
- 遊戲裡只有 `src/utils/platformBridge.js` 會 import 這個 SDK。
- `src/utils/shopConfig.js` 的 `platform.gameId` 為空字串時不會初始化 SDK（目前尚未向平台申請遊戲 ID）。
