# Roboz Agent

AI coding assistant inside the [Pybricks web editor](https://code.pybricks.com) — powered by NVIDIA NIM pull models.

## What it does

Adds an AI chat sidebar to `code.pybricks.com`. The AI sees your open files and can propose code changes. You Accept (writes to disk) or copy-paste the answer.

```
code.pybricks.com          Your Computer
    ┌──────────────┐        ┌────────────────┐
    │  [Sidebar]   │ ←──WS──│  Local Agent   │
    │  [AI Chat]   │        │  (Node.js)     │
    │  [Diff View] │        └───────┬────────┘
    └──────────────┘                │ HTTP/WS
                                    v
                            NVIDIA NIM (Pull Model)
```

## Prerequisites

- [Node.js](https://nodejs.org/) 18 or later
- Chrome browser (for the extension)
- NVIDIA API key from [ngc.nvidia.com](https://ngc.nvidia.com)

## Installation

### 1. Clone and install

```bash
git clone <repo-url>
cd roboz-agent
npm install
```

### 2. Configure

Edit `agent/.env`:

```env
NVIDIA_API_KEY=nvapi-YOUR-KEY-HERE
NVIDIA_NIM_MODEL=nvidia/nemotron-3-super-120b-a12b
```

**Get a free NVIDIA API key:** [ngc.nvidia.com](https://ngc.nvidia.com) → Setup → Generate API Key

---

## Running the Agent

Double-click **`start-agent.bat`** to start the agent. Keep the terminal window open while using the extension.

```
Roboz Agent listening at http://127.0.0.1:3210
```

## Building the Extension

Double-click **`build-extension.bat`** to build the Chrome extension.

Then in Chrome:

1. Open `chrome://extensions/`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked**
4. Select `roboz-agent/extension/dist`

The ✨ icon appears in your toolbar. Click it to open the sidebar.

---

## Configuration Options

Edit `agent/.env` and restart the agent (run `start-agent.bat` again) to apply changes.

### Required

| Variable | Description | Example |
|---|---|---|
| `NVIDIA_API_KEY` | Your NVIDIA API key | `nvapi-xxxx` |
| `NVIDIA_NIM_MODEL` | Model to use | `nvidia/nemotron-3-super-120b-a12b` |

### Optional

| Variable | Default | Description |
|---|---|---|
| `NVIDIA_NIM_TEMPERATURE` | `1` | Response randomness (0–2) |
| `NVIDIA_NIM_MAX_TOKENS` | `16384` | Max tokens in response |
| `NVIDIA_NIM_ENABLE_THINKING` | `true` | Enable chain-of-thought thinking |
| `WORKSPACE_PATH` | (none) | Path to your `.py` project folder |

No need to rebuild the extension — it connects to whatever the agent provides.