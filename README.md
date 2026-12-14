# AI Usage · v1.0.0

**Windows x64** · [Русская версия](README.ru.md)

AI Usage shows how much of your five-hour and weekly Codex limits remains. Hover over either percentage to see when it resets. The widget follows the active Codex window and hides when you switch apps.

| Idle | Working |
| --- | --- |
| ![Blue-eyed cat and remaining limits](docs/screenshots/idle.png) | ![Cat thinking during a task](docs/screenshots/thinking.png) |
| **Time until reset** | **Click reaction** |
| ![Reset time on hover](docs/screenshots/reset.png) | ![Cat with heart eyes](docs/screenshots/hearts.png) |

Screenshots use sample data. The interface is in Russian. This is an independent project with no affiliation to OpenAI.

## First run

Install [Node.js](https://nodejs.org/) with npm, the [.NET 9 SDK](https://dotnet.microsoft.com/download/dotnet/9.0) and the [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Open Codex on Windows and send a request so it can write a local usage record.

[Download the source ZIP](https://github.com/dodopizzq/ai-usage/archive/refs/heads/main.zip), extract it and open PowerShell in the folder containing `package.json`. Run each command after the previous one succeeds.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run desktop
```

Bring Codex to the foreground. The widget starts in the upper-right corner. Keep the terminal open. For subsequent launches, double-click **AI Usage.cmd**.

## Controls

- **5 часов** and **Неделя** show the percentage left for five hours and one week. Hover over a column for the reset countdown.
- Drag the widget to any edge. It snaps to the nearest of eight positions and remembers your choice.
- **На связи** means idle. **Думаю** means a recent local task appears active. Click the cat to change its expression. Try 3, 5 or 8 quick clicks.
- Right-click the tray icon and choose **Расположение** to reposition the widget or **Закрыть виджет** to quit.

## Data and troubleshooting

The Node.js process checks `%USERPROFILE%\.codex\sessions` every 2.5 seconds while the UI is active. If `CODEX_HOME` is set, it uses the `sessions` folder there. It reads local JSONL files and serves limit values, reset times and activity status on `127.0.0.1:4176`. The widget does not upload chats or require an API key.

A dash means no valid reading is available. After a reset, send a request in Codex and wait for a new record. Local snapshots may lag behind account usage. The cat infers activity across local sessions and can go idle after three minutes without new events. Changes to the Codex log format can affect both indicators.

If the widget is missing, focus the Codex desktop window and make sure it is at least 340 × 230 logical pixels. Run `npm.cmd start` for a [browser preview](http://127.0.0.1:4176). The preview has no desktop snapping. With the server running and Microsoft Edge installed, use `npm.cmd test` in a second terminal to type-check the UI, exercise its states and regenerate the sample screenshots.
