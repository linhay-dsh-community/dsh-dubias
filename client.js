window.__ModuleLoader__.load({
  id: '@linhey/dsh-dubias',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const PACKAGE = '@linhey/dsh-dubias'
    const NAMESPACE = 'dubiasRemote'
    const METHOD = 'start'

    const descriptors = [{
      id: `${PACKAGE}#${NAMESPACE}/${METHOD}`,
      service: NAMESPACE,
      namespace: NAMESPACE,
      method: METHOD,
      invocation: { kind: 'direct' },
      parameters: [{
        name: 'request',
        wire: 'request',
        source: 'json',
        codec: {
          mode: 'strict',
          typeSymbol: `${PACKAGE}#${METHOD}Request`,
          create: () => ({ parse: value => value }),
        },
      }],
      result: {
        mode: 'strict',
        typeSymbol: `${PACKAGE}#${METHOD}Result`,
        create: () => ({ parse: value => value }),
      },
    }]

    let callStart = null

    function DubiasIcon({ size = 16, ...props }) {
      return h('svg', {
        ...props,
        width: size,
        height: size,
        viewBox: '0 0 36 36',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('rect', { x: 5.5, y: 6.5, width: 25, height: 23, rx: 5, fill: '#152238', stroke: '#62d7c7', strokeWidth: 2 }),
        h('path', { d: 'M11 13.5h14M11 18h9M11 22.5h6', stroke: '#62d7c7', strokeWidth: 2, strokeLinecap: 'round' }),
        h('circle', { cx: 26, cy: 23, r: 3, fill: '#f4c95d' }),
      )
    }

    function errorText(error) {
      if (!error) return 'Dubias 未能启动。'
      if (typeof error === 'string') return error
      const code = error.code ? `${error.code}: ` : ''
      return `${code}${error.message || error}`.replace(/\s+/g, ' ').trim() || 'Dubias 未能启动。'
    }

    function notify(ctx, sessionId, level, text) {
      try {
        const sessions = ctx.get('sessions')
        const actx = sessions && typeof sessions.scope === 'function' ? sessions.scope(sessionId) : undefined
        const conversation = actx && actx.get('conversation')
        if (conversation && conversation.input) conversation.input.for(actx).notify(level, text)
      } catch {
        // The composer notice is best-effort; the session may already be closing.
      }
    }

    async function mountRemote(ctx) {
      const unmount = await ctx.remote.$mount({ package: PACKAGE, descriptors })
      const body = ctx.inject([`remote.${NAMESPACE}`], (inner) => {
        callStart = (request) => inner.remote[NAMESPACE][METHOD](request)
      })
      try {
        await body
      } catch (error) {
        callStart = null
        if (body && typeof body.dispose === 'function') await body.dispose()
        await unmount()
        throw error
      }
      return async () => {
        callStart = null
        try {
          await body.dispose()
        } finally {
          await unmount()
        }
      }
    }

    async function requestStart(sessionId, instructions) {
      if (callStart === null) throw new Error('Dubias 尚未就绪，请稍后重试。')
      const request = { sessionId }
      const extra = typeof instructions === 'string' ? instructions.trim() : ''
      if (extra !== '') request.instructions = extra
      const result = await callStart(request)
      if (!result || result.ok !== true) throw new Error(errorText(result && result.error))
      return result.value
    }

    function startBare(ctx, sessionId) {
      void requestStart(sessionId).then(
        () => notify(ctx, sessionId, 'info', '已开始 Dubias 降智检测。'),
        error => notify(ctx, sessionId, 'error', errorText(error)),
      )
    }

    function createArgumentSource(ctx) {
      const claimFor = sessionId => ({
        name: 'dubias',
        token: '/dubias ',
        hint: '[可选的补充说明]',
        async submit(args, _actx, attachments) {
          if (attachments && attachments.length > 0) {
            return { kind: 'error', text: 'Dubias 不支持随指令发送附件。' }
          }
          try {
            await requestStart(sessionId, args)
            return { kind: 'success' }
          } catch (error) {
            return { kind: 'error', text: errorText(error) }
          }
        },
      })

      return {
        trigger: '/',
        name: 'dubias-arguments',
        showGroupTitle: false,
        async candidates() {
          return []
        },
        onPick() {
          return undefined
        },
        matchSpace(session, token) {
          if (token !== '/dubias') return undefined
          return { claim: claimFor(session.sessionId) }
        },
        matchClaim(session, token) {
          if (token !== '/dubias') return undefined
          return claimFor(session.sessionId)
        },
        matchEnter(session, line, _signal, envelope) {
          const match = /^\/dubias(?:\s+([\s\S]*))?$/.exec(line)
          if (match === null) return undefined
          const extra = (match[1] ?? '').trim()
          if (extra === '') return undefined
          if (envelope && envelope.attachments > 0) throw new Error('Dubias 不支持随指令发送附件。')
          return { claim: claimFor(session.sessionId) }
        },
      }
    }

    async function apply(ctx) {
      const disposeRemote = await mountRemote(ctx)

      ctx.effect(() => ctx.commandUi.register({
        name: 'dubias',
        label: () => '降智检测',
        description: () => '测试当前模型并汇总 Dubias 指纹排名',
        icon: DubiasIcon,
        available: () => true,
        ui: {
          kind: 'action',
          run: session => startBare(ctx, session.sessionId),
        },
      }), 'dubias command presentation')

      ctx.effect(() => ctx.inputTriggers.registerSource(createArgumentSource(ctx)), 'dubias command arguments')

      return disposeRemote
    }

    return { inject: ['commandUi', 'remote', 'inputTriggers', 'sessions'], apply }
  },
})
