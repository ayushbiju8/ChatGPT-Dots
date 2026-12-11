# Gideon: implementation plan
A clean-room, laptop-hosted assistant for one user, with an installable Android web app. Use the public Dots feature guide as a behavioral reference; no OpenAI app internals, private endpoints, binaries, or copied assets. The REA repo (illumi-ai/REA) is an analysis toolkit, not a dependency and not needed for this build. FreeLLMAPI is a reference for provider selection and fallout from quota exhaustion, not vendored code. Use documented provider APIs and user-issued keys; never harvest keys or defeat service limits. Do not enable automatic paid routing.

Acceptance flow: pair phone over private HTTPS; submit a task; close UI; laptop persists and processes the task; reopen UI to see the result. Test configured free model order and fallback, and ensure secrets aren’t sent to the phone or stored in Git. Initial stage: mobile PWA, chat, explicit notes, durable work and reminders, provider settings, safe access. Next: closed-app push notifications, richer task tools with scope and approvals, file intake/export, and controlled connectors. Later: user-directed proactive routines, device tools, voice, and comparable workflows where open APIs support them.

Sources:
- https://help.openai.com/en/articles/20001530-getting-started-with-your-dot
- https://github.com/valorisa/FreeLLMAPI
- https://github.com/freellms/awesome-freellm-apis
- https://github.com/illumi-ai/REA
- https://ai.google.dev/gemini-api/docs/rate-limits
- https://build.nvidia.com/explore/discover
- https://tailscale.com/docs/reference/examples/serve


## Reference decisions
- FreeLLMAPI is a proxy that combines user-owned keys, provider order, and failover. Gideon adopts the high-level pattern with direct, fixed provider endpoints, no central gateway, and no upstream code or assets.
- Awesome Free LLM APIs is an MIT-licensed discovery directory. Verify any advertised model with official provider documentation rather than bundling a live third-party catalog.
- REA is optional tooling for inspecting applications. It is unnecessary here: the public feature descriptions and this project’s own acceptance tests suffice.
