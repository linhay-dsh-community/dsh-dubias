window.__ModuleLoader__.load({
  id: '@linhey/dsh-dubias',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    function DubiasIcon(props) {
      return h('svg', { ...props, viewBox: '0 0 36 36', 'aria-hidden': true },
        h('rect', { x: 5.5, y: 6.5, width: 25, height: 23, rx: 5, fill: '#152238', stroke: '#62d7c7', strokeWidth: 2 }),
        h('path', { d: 'M11 13.5h14M11 18h9M11 22.5h6', stroke: '#62d7c7', strokeWidth: 2, strokeLinecap: 'round' }),
        h('circle', { cx: 26, cy: 23, r: 3, fill: '#f4c95d' }),
      )
    }
    return {
      inject: ['commandUi'],
      apply(ctx) {
        ctx.effect(() => ctx.commandUi.register({
          name: 'dubias',
          label: () => '降智检测',
          description: () => '测试当前模型并汇总 Dubias 指纹排名',
          icon: DubiasIcon,
        }), 'dubias command presentation')
      },
    }
  },
})
