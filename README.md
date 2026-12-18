# DSH Dubias plugin

This DeepSeek Harness plugin adds the `dubias_detect` host tool.

- Use `/dubias` in the command list. The entry is named 「降智检测」 in Chinese with its own icon. It is the explicit trigger for a current-model test. Each run asks the SDK to generate three distinct challenges, passes each exact challenge to a parallel subagent, and scores the returned replies with their matching expected counts. The SDK challenge wording controls whether accidental duplicates are allowed. Extra instructions can follow the command: `/dubias <instructions>`.
- Score one to three pasted numeric replies with `mode: "score"`.
- Each scored reply must contain exactly its declared `expected_count` valid integers. Mismatched samples are rejected before scoring.
- Results include `target_model`: pass the current session model for `score`, or the requested API model for `detect`.
- Run one Dubias detection round against an OpenAI Responses, OpenAI Chat Completions, Anthropic Messages, or Gemini-compatible API with `mode: "detect"`.

The tool reads the API key from the configured DSH credential reference. The default environment variable name is `DUBIAS_API_KEY`. It never writes a key into the workspace.

Results are a closed-set ranking against Dubias's public reference bank. They are useful evidence when comparing a claimed API model with repeated, fixed settings, but they do not prove model identity.

## Upstream

The detector is powered by [`lmfpd-sdk`](https://www.npmjs.com/package/lmfpd-sdk) `^0.3.0`, from [Ikaleio/dubias](https://github.com/Ikaleio/dubias), under the MIT license. SDK 0.3.0 adds shortlist ranking for complete three-answer groups.

## Development

```sh
node --check index.js
node --check protocol.js
node --check client.js
npm install --ignore-scripts
npm test
```
