const APIS = new Set(['responses', 'chat_completions', 'messages', 'gemini'])

export function prepare(raw) {
  const input = raw && typeof raw === 'object' ? raw : {}
  const mode = input.mode ?? 'score'
  if (mode !== 'score' && mode !== 'detect') throw new Error('mode must be score or detect.')
  if (mode === 'score') {
    if (!Array.isArray(input.replies) || input.replies.length < 1 || input.replies.length > 3) {
      throw new Error('replies must contain one to three items.')
    }
    const replies = input.replies.map((reply, index) => {
      const text = String(reply?.text ?? '')
      const expectedCount = Number(reply?.expected_count)
      if (!text.trim()) throw new Error(`replies[${index}].text is required.`)
      if (!Number.isSafeInteger(expectedCount) || expectedCount < 1) {
        throw new Error(`replies[${index}].expected_count must be a positive integer.`)
      }
      return { text, expected_count: expectedCount }
    })
    return { mode, replies, strict: Boolean(input.strict), targetModel: String(input.target_model ?? '').trim() }
  }
  const baseUrl = String(input.base_url ?? '').trim()
  const model = String(input.model ?? '').trim()
  const api = input.api ?? 'responses'
  if (!baseUrl || !model) throw new Error('base_url and model are required for detect mode.')
  if (!APIS.has(api)) throw new Error('api must be responses, chat_completions, messages, or gemini.')
  return {
    mode,
    baseUrl,
    model,
    api,
    effort: String(input.effort ?? ''),
    count: input.count === undefined ? 3 : Number(input.count),
    parallel: input.parallel === undefined ? 3 : Number(input.parallel),
    strict: Boolean(input.strict),
    stream: input.stream === undefined ? true : Boolean(input.stream),
    timeout: input.timeout === undefined ? 120 : Number(input.timeout),
  }
}

export function renderResult(_args, value) {
  return [{ type: 'text', text: JSON.stringify(value) }]
}
