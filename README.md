# Gideon

Your private, one-to-one AI assistant. The laptop runs the service; Android opens it as an installable web app. There is no Gideon subscription or hosted backend. This is an initial implementation, not a feature-complete Dots clone.

### What's working

- A lightweight phone layout with chat, an Activity tab, and model settings.
- Ordered bring-your-own providers: Gemini, NVIDIA NIM, Groq, OpenRouter free models, and a local Ollama instance. Each external call is sent to the selected model provider. Provider terms, free quotas, and data policies still apply.
- A persistent queue for prompts and one-time reminders. Jobs run while your phone is disconnected, provided the laptop service is running. Open Activity to see results. This version doesn't send push notifications when the app is closed.
- Editable saved context and recent chat history. Notes are sent to the selected model with prompts. Ordinary chat and notes are stored in SQLite and are **not** encrypted at rest. Model keys are encrypted with a local key; protect the data directory and use disk encryption.
- No agent shell, browser, file access, email, or external actions in this version. A background task currently runs a model prompt, not an autonomous computer workflow.

### Run on your laptop

Requires Python 3.11 or newer and one server process. Use a terminal from the project directory:

```sh
python -m venv .venv
```

macOS/Linux: `source .venv/bin/activate`. Windows PowerShell: `.venv\Scripts\Activate.ps1` (if activation is blocked, use `.venv\Scripts\python.exe` for the next two commands instead).

```sh
python -m pip install -r requirements.txt
python server.py
```

Open `http://127.0.0.1:8765` on the laptop. The console prints where to read the pairing code; paste the code into Gideon's pairing screen. Keep the code private. In **Settings → Model providers**, add a model ID and a key you own. Use an account with billing turned off when the provider supports it. Lower priority numbers are tried first. A second provider is used only if the first fails. For local Ollama, leave the key blank and enter an already downloaded model ID; Ollama must run at its default loopback address.

### Open it on Android without opening a public port

1. Install Tailscale on both devices and join them to the same private tailnet. Limit access to the devices you intend to use.
2. On the laptop, run `tailscale serve --bg 8765`. Use **Serve**, not Funnel. Note its reported HTTPS hostname, such as `your-laptop.example.ts.net`.
3. Restart Gideon with that exact hostname in `GIDEON_HOST`: on macOS/Linux, run `GIDEON_HOST=your-laptop.example.ts.net python server.py`. In PowerShell, run `$env:GIDEON_HOST="your-laptop.example.ts.net"; python server.py`.
4. With Tailscale connected, open the HTTPS address in Android Chrome, pair with the laptop's code, then use Chrome's **Add to Home screen** or the app's **Install** button if shown.
5. In Activity, queue a short task, close the app, wait, and reopen Activity. The laptop must stay on, awake, and connected. If it sleeps, pending work resumes after the app is running again.

Gideon binds exclusively to loopback. Do not expose it through public port forwarding or Tailscale Funnel. The data directory defaults to `~/.gideon-data`. Never copy it into Git. If your pairing code is exposed, stop the service, delete only its `access-code` file, and restart to issue a replacement and invalidate existing sessions.

### Test

```sh
python -m unittest discover -s tests -v
```

The test suite uses mock model calls. For a local walkthrough without provider keys, set `GIDEON_TEST_MODE=1` before starting, add the Demo provider with model `demo`, and try a task. Disable the flag and remove the demo entry before regular use. Tests don't require or verify live provider availability, Android installation, or Tailscale on your devices. See [PLAN.md](PLAN.md) for the upstream research and roadmap.

Optional browser test: install Playwright in a development environment, run `python -m playwright install chromium`, then run `python tests/mobile_smoke.py`. Set `CHROMIUM_BIN` if you already have Chromium at a custom path.
