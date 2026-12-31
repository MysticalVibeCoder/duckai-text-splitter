# Duck.ai Text Splitter

A privacy-focused userscript that splits long text into numbered chunks optimized for the Duck.ai prompt box, featuring live character counts and one-click copying.

## 🚀 Features

- **Seamless Integration:** Adds a dedicated splitter button directly to the Duck.ai chat input bar.
- **Flexible Sizing:** Includes presets (1k to 30k characters) and a custom size input (min 500).
- **Smart Splitting:** Prioritizes paragraph breaks, then line breaks, then word boundaries to keep text readable.
- **Sequence Wrapping:** Optional `[Part X of Y]` labels to help the AI track the sequence of chunks.
- **UX Enhancements:** 
  - Live character counters for both input and resulting chunks.
  - One-click "Copy" buttons with confirmation toasts.
  - Automatic theme syncing (Light/Dark mode).
  - Remembers your preferences via local storage.

## 🛠️ Installation

1. Install a userscript manager like **Tampermonkey** or **Violentmonkey**.
2. Download or copy the `duckai-text-splitter.user.js` file from this repository.
3. Install the script through your manager.
4. Visit [duck.ai](https://duck.ai) and look for the splitter icon in the chat input bar.

## 📖 Usage

1. Open a chat on **Duck.ai**.
2. Click the **Text Splitter** icon in the input bar.
3. Paste your long text into the panel.
4. Select your desired chunk size and toggle **Sequence Wrapping** if needed.
5. Click **Split** (or press `Ctrl+Enter`).
6. Copy each chunk and send them to the AI in order.

## ⚠️ Limitations

- **Character vs Token:** Sizes are measured in characters (UTF-16), not AI tokens.
- **UI Changes:** Since the script hooks into the Duck.ai DOM, layout updates by DuckDuckGo may occasionally require a script update.

## 🔒 Privacy

This script runs entirely on your local machine. 
- **No data is transmitted** to any external server.
- **No text is stored**; only your preferred chunk size and wrap settings are saved in your browser's local storage.
