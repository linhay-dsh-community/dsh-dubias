import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { test } from 'node:test'
import * as plugin from '../index.js'

const installAnchor = join(process.env.DSH_INSTALL_DIR, 'package.json')
const load = createRequire(installAnchor)
const { Context } = load('@deepseek-ai/cordis')
const registry = load('@deepseek-ai/dsh-typert-registry').default
const gateway = load('@deepseek-ai/dsh-api-gateway').default
const sessionId = 'dubias-fixture-session'

test('dubias remote starts a native challenge test and keeps optional instructions', { timeout: 15000 }, async (t) => {
  const ctx = new Context()
  const owns = []
  t.after(async () => {
    for (const dispose of owns.reverse()) await dispose()
  })

  owns.push(ctx.provide('profileContext', { installAnchor }))
  owns.push(ctx.provide('credentials', { resolve: async () => undefined }))
  owns.push(ctx.provide('tools', { register: () => () => {} }))
  const steered = []
  const agent = { steer: message => steered.push(message) }
  owns.push(ctx.provide('agents', { get: id => (id === sessionId ? agent : undefined) }))
  owns.push(ctx.provide('remoteAccess', { decide: () => ({ kind: 'allow' }) }))

  for (const [definition, config] of [[registry], [gateway], [plugin]]) {
    const fiber = ctx.plugin(definition, config)
    owns.push(() => fiber.dispose())
    await fiber
  }

  const peer = {
    id: 'dubias-fixture-owner',
    ctx,
    principal: { kind: 'owner' },
    interactions: 'answer',
    signal: new AbortController().signal,
  }
  const invoke = (request, extraPeer = {}) => ctx.typertGateway.invoke({
    namespace: 'dubiasRemote',
    method: 'start',
    args: { request },
    peer: { ...peer, ...extraPeer },
  })

  assert.deepEqual(await invoke({ sessionId }), { started: true })
  assert.equal(steered.length, 1)
  const first = steered[0].content[0].text
  const counts = [...first.matchAll(/expected_count=(\d+)/g)].map(match => match[1])
  assert.equal(counts.length, 3)
  assert.match(first, /^Test the current model and current reasoning setting with Dubias by using subagents\./)
  for (const count of counts) assert.match(first, new RegExp(`expected_count=${count}`))
  assert.equal(new Set(counts).size, 3, 'SDK challenges use distinct expected counts')

  assert.deepEqual(await invoke({ sessionId, instructions: '  优先给出简洁结果。  ' }), { started: true })
  assert.equal(steered.length, 2)
  assert.match(steered[1].content[0].text, /Additional user instructions: 优先给出简洁结果。$/)
  assert.doesNotMatch(first, /Additional user instructions/)

  await assert.rejects(invoke({ sessionId: 'missing-session' }), /live session/)
  await assert.rejects(invoke({ sessionId, unknown: true }), /boundary validation/)
  await assert.rejects(invoke({ sessionId, instructions: 'x'.repeat(4001) }))
  assert.equal(steered.length, 2, 'rejected requests must not steer the agent')
})
