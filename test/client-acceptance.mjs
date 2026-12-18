import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

async function loadClientModule() {
  const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  let module
  runInNewContext(source, {
    window: {
      __ModuleLoader__: {
        load({ id, factory }) {
          assert.equal(id, '@linhey/dsh-dubias')
          module = factory(name => {
            assert.equal(name, 'react')
            return {
              createElement(type, props, ...children) {
                return { type, props: props ?? {}, children }
              },
            }
          })
        },
      },
    },
  })
  return module
}

test('dubias menu contribution keeps its Chinese face, icon and action on the real contract', async () => {
  const module = await loadClientModule()
  assert.deepEqual([...module.inject], ['commandUi', 'remote', 'inputTriggers', 'sessions'])

  const contributions = new Map()
  const sources = new Map()
  const effects = []
  const started = []
  const start = async (request) => {
    started.push(request)
    return { ok: true, value: { started: true } }
  }
  const ctx = {
    effect(fn) {
      const dispose = fn()
      effects.push(dispose)
      return dispose
    },
    get() {
      return undefined
    },
    remote: {
      async $mount({ package: pkg, descriptors }) {
        assert.equal(pkg, '@linhey/dsh-dubias')
        assert.deepEqual(Array.from(descriptors, d => `${d.namespace}/${d.method}`), ['dubiasRemote/start'])
        return async () => {}
      },
    },
    inject(deps, callback) {
      assert.deepEqual([...deps], ['remote.dubiasRemote'])
      callback({ remote: { dubiasRemote: { start } } })
      const body = Promise.resolve()
      body.dispose = async () => {}
      return body
    },
    commandUi: {
      register(contribution) {
        contributions.set(contribution.name, contribution)
        return () => contributions.delete(contribution.name)
      },
    },
    inputTriggers: {
      registerSource(source) {
        sources.set(source.name, source)
        return () => sources.delete(source.name)
      },
    },
  }

  const dispose = await module.apply(ctx)
  assert.equal(typeof dispose, 'function')

  const contribution = contributions.get('dubias')
  assert.ok(contribution, 'registers the dubias menu entry')
  assert.equal(contribution.label(), '降智检测')
  assert.match(contribution.description(), /Dubias/)
  assert.equal(typeof contribution.icon, 'function')
  const svg = contribution.icon({ size: 14 })
  assert.equal(svg.type, 'svg')
  assert.equal(svg.props.width, 14)
  assert.equal(svg.props.height, 14)
  assert.equal(svg.props.viewBox, '0 0 36 36')
  assert.equal(svg.children.length, 3)
  assert.equal(contribution.available({ sessionId: 's1' }), true)
  assert.equal(contribution.ui.kind, 'action')

  contribution.ui.run({ sessionId: 's1' })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(JSON.parse(JSON.stringify(started)), [{ sessionId: 's1' }], 'bare action starts the current session test')

  const source = sources.get('dubias-arguments')
  assert.ok(source, 'registers the optional-argument claim source')
  assert.equal(source.showGroupTitle, false)
  assert.deepEqual([...await source.candidates({ sessionId: 's1' }, {})], [])
  assert.equal(source.matchEnter({ sessionId: 's1' }, '/dubias', undefined, { attachments: 0 }), undefined)
  assert.equal(source.matchEnter({ sessionId: 's1' }, '/other words', undefined, { attachments: 0 }), undefined)

  const claim = source.matchEnter({ sessionId: 's1' }, '/dubias 附加说明', undefined, { attachments: 0 })
  assert.equal(claim.claim.name, 'dubias')
  assert.deepEqual(JSON.parse(JSON.stringify(await claim.claim.submit('附加说明', ctx, []))), { kind: 'success' })
  assert.deepEqual(JSON.parse(JSON.stringify(started.at(-1))), { sessionId: 's1', instructions: '附加说明' })
  assert.deepEqual(JSON.parse(JSON.stringify(await source.matchSpace({ sessionId: 's1' }, '/dubias').claim.submit('', ctx, []))), { kind: 'success' })
  assert.deepEqual(JSON.parse(JSON.stringify(started.at(-1))), { sessionId: 's1' })
  assert.equal(source.matchSpace({ sessionId: 's1' }, '/dubias2'), undefined)
  assert.equal(source.matchClaim({ sessionId: 's1' }, '/dubias').name, 'dubias')
  assert.throws(() => source.matchEnter({ sessionId: 's1' }, '/dubias 附加说明', undefined, { attachments: 1 }), /不支持/ )

  await dispose()
  for (const stop of effects.reverse()) if (typeof stop === 'function') await stop()
  assert.equal(contributions.size, 0)
  assert.equal(sources.size, 0)
})
