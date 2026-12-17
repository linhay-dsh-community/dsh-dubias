import { createRequire } from 'node:module'
import { prepare, renderResult } from './protocol.js'

export const name = 'dubias'
export const inject = ['tools', 'credentials', 'profileContext']

let detectorPromise

async function loadDetector() {
  detectorPromise ??= import('lmfpd-sdk').then(({ loadDetector: load }) => load())
  return detectorPromise
}

export function apply(ctx, { apiKeyEnv = 'DUBIAS_API_KEY' } = {}) {
  const load = createRequire(ctx.profileContext.installAnchor)
  const { credentialRef } = load('@deepseek-ai/dsh-credentials')
  const ref = credentialRef(apiKeyEnv)
  ctx.effect(() => ctx.tools.register({
    name: 'dubias_detect',
    description: 'When the user explicitly asks to check whether an API is routing to the claimed language model, use Dubias. It fingerprints numeric replies against the public reference bank. It can score pasted replies offline or run one detection round against an OpenAI Responses, Chat Completions, Anthropic Messages, or Gemini-compatible API. Results are a closed-set ranking and are not proof of model identity.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['score', 'detect'], description: 'score pasted replies or detect a configured API channel' },
        replies: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, expected_count: { type: 'integer', minimum: 1 } }, required: ['text', 'expected_count'], additionalProperties: false }, minItems: 1, maxItems: 3 },
        base_url: { type: 'string', description: 'API base URL used in detect mode' },
        model: { type: 'string', description: 'Model name claimed by the API channel' },
        api: { type: 'string', enum: ['responses', 'chat_completions', 'messages', 'gemini'] },
        effort: { type: 'string' },
        count: { type: 'integer', minimum: 1, maximum: 3 },
        parallel: { type: 'integer', minimum: 1, maximum: 3 },
        strict: { type: 'boolean' },
        stream: { type: 'boolean' },
        timeout: { type: 'number', minimum: 0, maximum: 2147483.647 },
      },
      required: ['mode'],
      additionalProperties: false,
    },
    output: { schema: { type: 'object', additionalProperties: true }, render: renderResult },
    timeoutMs: 3_600_000,
    async execute(raw, { signal }) {
      const request = prepare(raw)
      const detector = await loadDetector()
      signal.throwIfAborted()
      if (request.mode === 'score') return { mode: 'score', analysis: detector.analyze(request.replies, { strict: request.strict }) }
      const credentials = await ctx.credentials.resolve(ref)
      const apiKey = credentials?.value?.trim()
      if (!apiKey) throw new Error(`Configure ${ref} on the DSH host before using Dubias.`)
      const result = await detector.detect({
        baseUrl: request.baseUrl,
        apiKey,
        model: request.model,
        api: request.api,
        effort: request.effort,
        count: request.count,
        parallel: request.parallel,
        strict: request.strict,
        stream: request.stream,
        timeout: request.timeout,
      }, { signal })
      return { mode: 'detect', ...result }
    },
  }), 'dubias.tool')
}
