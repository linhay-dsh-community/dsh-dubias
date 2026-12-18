import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { existsSync } from 'node:fs'
import { prepare, renderResult } from './protocol.js'

export const name = 'dubias'
export const inject = ['tools', 'credentials', 'profileContext', 'typert', 'agents']

let detectorPromise

function runtimeRequire() {
  const executableDir = dirname(process.execPath)
  const candidates = [
    join(executableDir, '../Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-tools/package.json'),
    join(executableDir, '../Resources/app.asar.unpacked/dsh/node_modules/@deepseek-ai/dsh-tools/package.json'),
  ]
  const packageJson = candidates.find(existsSync)
  if (!packageJson) throw new Error('DeepSeek Harness runtime packages were not found next to the app executable')
  return createRequire(packageJson)
}

async function loadDetector() {
  detectorPromise ??= import('lmfpd-sdk').then(async ({ loadDetector: load, parseNumbers }) => ({
    detector: await load(),
    parseNumbers,
  })).catch((error) => {
    detectorPromise = undefined
    throw error
  })
  return detectorPromise
}

export function buildTestPrompt(challenges, extra = '') {
  if (!Array.isArray(challenges) || challenges.length !== 3) {
    throw new Error('Dubias requires exactly three SDK-generated challenges.')
  }
  const [first, second, third] = challenges
  const instructions = String(extra ?? '').trim()
  return [
    'Test the current model and current reasoning setting with Dubias by using subagents.',
    'Immediately start three independent subagents in parallel. Give each child exactly one of the following SDK-generated challenges, preserving the wording and expected count for that child.',
    `Child 1 expected_count=${first.expected_count}. Challenge: ${first.prompt}`,
    `Child 2 expected_count=${second.expected_count}. Challenge: ${second.prompt}`,
    `Child 3 expected_count=${third.expected_count}. Challenge: ${third.prompt}`,
    `Wait for all three child results. Then call dubias_detect with mode score and expected_count ${first.expected_count}, ${second.expected_count}, and ${third.expected_count} for the corresponding replies, in that order.`,
    'When calling dubias_detect, pass target_model with the exact current model name shown by this session. Directly summarize the target model, three child samples, returned ranking and scores, and state that the result is a closed-set fingerprint rather than proof of model identity.',
    instructions ? `Additional user instructions: ${instructions}` : '',
  ].filter(Boolean).join('\n')
}

async function startDubiasTest({ agent, extra = '', createUserMessage }) {
  const { generateChallenges } = await import('lmfpd-sdk')
  const challenges = generateChallenges(3)
  agent.steer(createUserMessage({
    content: [{ type: 'text', text: buildTestPrompt(challenges, extra) }],
    source: { kind: 'user' },
  }))
}

function installRemote(ctx, { createUserMessage, TypertRemoteService, z }) {
  const requestSchema = z.object({
    sessionId: z.string().min(1),
    instructions: z.string().max(4000).optional(),
  }).strict()
  const resultSchema = z.object({ started: z.literal(true) })
  const codec = (name, schema) => ({
    mode: 'strict',
    typeSymbol: `@linhey/dsh-dubias#${name}`,
    create: () => schema,
  })
  const TYPERT = {
    package: '@linhey/dsh-dubias',
    face: 'host',
    schemas: [],
    invocations: [{
      id: '@linhey/dsh-dubias#dubiasRemote/start',
      service: 'dubiasRemote',
      namespace: 'dubiasRemote',
      method: 'start',
      invocation: { kind: 'direct' },
      parameters: [{
        name: 'request',
        wire: 'request',
        source: 'json',
        codec: codec('dubiasStartRequest', requestSchema),
      }],
      result: codec('dubiasStartResult', resultSchema),
    }],
  }
  ctx.effect(() => ctx.typert.register(TYPERT), 'dubias.remote')

  class DubiasRemoteService extends TypertRemoteService {
    constructor() {
      super(ctx, 'dubiasRemote')
    }

    async start(request) {
      const { sessionId, instructions } = requestSchema.parse(request)
      const agent = ctx.agents.get(sessionId)
      if (agent === undefined) throw new Error('Dubias requires a live session.')
      await startDubiasTest({ agent, extra: instructions, createUserMessage })
      return { started: true }
    }
  }

  new DubiasRemoteService()
}

export function apply(ctx, { apiKeyEnv = 'DUBIAS_API_KEY' } = {}) {
  const load = createRequire(ctx.profileContext.installAnchor)
  const runtime = runtimeRequire()
  const { createUserMessage } = runtime('@deepseek-ai/dsh-llm')
  const { TypertRemoteService } = runtime('@deepseek-ai/dsh-typert-protocol')
  const { z } = runtime('zod')
  const { credentialRef } = load('@deepseek-ai/dsh-credentials')
  const ref = credentialRef(apiKeyEnv)

  installRemote(ctx, { createUserMessage, TypertRemoteService, z })

  ctx.effect(() => ctx.tools.register({
    name: 'dubias_detect',
    description: 'Use only when the user explicitly invokes Dubias or asks you to call dubias_detect. For a current-model test started by /dubias, use three SDK-generated distinct number challenges and pass their exact expected counts to this tool in the same order. Duplicate values are allowed when the SDK challenge allows them. For an external API path, use mode detect. Dubias fingerprints numeric replies against the public reference bank. Results are a closed-set ranking and are not proof of model identity.',
    parameters: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['score', 'detect'], description: 'score pasted replies or detect a configured API channel' },
        replies: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, expected_count: { type: 'integer', minimum: 1 } }, required: ['text', 'expected_count'], additionalProperties: false }, minItems: 1, maxItems: 3 },
        target_model: { type: 'string', description: 'The model name passed to the target API or the current session model being tested.' },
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
      const { detector, parseNumbers } = await loadDetector()
      signal.throwIfAborted()
      if (request.mode === 'score') {
        const replies = request.replies.map((reply, index) => {
          const parsedCount = parseNumbers(reply.text).length
          if (parsedCount !== reply.expected_count) {
            throw new Error(`replies[${index}] contains ${parsedCount} valid integers, expected exactly ${reply.expected_count}.`)
          }
          return reply
        })
        return { mode: 'score', target_model: request.targetModel || null, analysis: detector.analyze(replies, { strict: request.strict }) }
      }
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
      return { mode: 'detect', target_model: request.model, ...result }
    },
  }), 'dubias.tool')
}
