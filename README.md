# DSH Dubias plugin

This DeepSeek Harness plugin adds the `dubias_detect` host tool.

- Score one to three pasted numeric replies with `mode: "score"`.
- Run one Dubias detection round against an OpenAI Responses, OpenAI Chat Completions, Anthropic Messages, or Gemini-compatible API with `mode: "detect"`.

The tool reads the API key from the configured DSH credential reference. The default environment variable name is `DUBIAS_API_KEY`. It never writes a key into the workspace.

Results are a closed-set ranking against Dubias's public reference bank. They are useful evidence when comparing a claimed API model with repeated, fixed settings, but they do not prove model identity.

## Upstream

The detector is powered by [`lmfpd-sdk`](https://www.npmjs.com/package/lmfpd-sdk), from [Ikaleio/dubias](https://github.com/Ikaleio/dubias), under the MIT license.

## Development

```sh
node --check index.js
node --check protocol.js
```
