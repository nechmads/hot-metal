/**
 * Stands in for Anthropic's API in the tests, one level below the SDK, so the request the SDK builds and the stream it
 * reads are the real ones. The email under review says how to behave: "FAIL braun" makes Braun's calls fail.
 */

interface ModelRequest {
  model: string
  stream?: boolean
  system: { text: string; cache_control?: unknown }[]
  messages: { content: { text: string }[] }[]
  output_config?: { effort?: string; format?: unknown }
  tool_choice?: unknown
}

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })

// Typed loosely: miniflare's Request and Response are its own.
export async function scriptedAnthropic(request: { url: string; json(): Promise<unknown> }): Promise<never> {
  return (await answer(request)) as never
}

async function answer(request: { url: string; json(): Promise<unknown> }): Promise<Response> {
  if (!request.url.startsWith('https://api.anthropic.com/')) return json({ error: 'The tests reach no other service' }, 500)
  const body = (await request.json()) as ModelRequest
  const system = body.system.map((part) => part.text).join('\n')
  const name = /^name:\s*cold-email-(\w+)/m.exec(system)?.[1] ?? 'unknown'
  const material = JSON.parse(body.messages[0]!.content[0]!.text)
  const text = JSON.stringify(material)

  // What current Claude models refuse, they refuse here too.
  if (body.tool_choice !== undefined || body.output_config?.format === undefined) return json({ type: 'error', error: { type: 'invalid_request_error', message: 'forced tools' } }, 400)
  if (text.includes(`FAIL ${name}`)) return json({ type: 'error', error: { type: 'invalid_request_error', message: 'scripted failure' } }, 400)
  if (text.includes(`GARBLE ${name}`)) return stream(body.model, '{"rule_results": [')
  return stream(body.model, JSON.stringify(name === 'council' ? council(material) : expert(system, material)))
}

function expert(system: string, material: { mode: string; original_email: { body: string } | null }) {
  const ids = [...system.matchAll(/^\| ([A-Z]{2}-\d{2}) \|/gm)].map((match) => match[1]!)
  const email = { subject: 'Re: Your returns portal', body: 'Hi Max,\n\nWould an outline help? It takes 7 minutes.\n\nRae' }
  return {
    ...(material.mode === 'review' ? {} : { approach: 'Lead with the question.', email, alternatives: [{ subject: 'Fwd: Returns', hypothesis: 'Shorter' }], assumptions: ['They run the portal'] }),
    rule_results: [...ids.map((rule_id, index) => ({ rule_id, status: index === 0 ? 'fail' : 'pass', note: 'A note.' })), { rule_id: 'ZZ-99', status: 'fail', note: 'Made up.' }],
    findings: [
      { rule_id: ids[0], severity: 'high', excerpt: material.original_email?.body.split('\n')[0] ?? 'Would an outline help?', reason: 'Generic.', suggestion: 'Be specific.', action: 'replace', replacement: 'Hi Max,' },
      { rule_id: ids[1], severity: 'low', excerpt: 'words that are not in the email', reason: 'Invented.', suggestion: 'None.', action: 'cut', replacement: 'x' },
      { rule_id: 'ZZ-99', severity: 'low', excerpt: '', reason: 'Not a rule.', suggestion: 'None.', action: 'ask', replacement: '' },
    ],
    strengths: ['Short'],
    assessment: 'It is short.',
    missing_context: [],
    critical_flags: [],
  }
}

function council(material: { mode: string; reviews: { reviewer: string; findings: { ruleId: string }[] }[]; original_email: { body: string } | null }) {
  const excerpt = material.original_email?.body.split('\n')[0] ?? ''
  const change = { priority: 'high', title: 'Name the portal', excerpt, reason: 'It is generic.', suggestion: 'Say it.', action: 'replace', replacement: 'Hi Max,', rule_ids: [material.reviews[0]!.findings[0]!.ruleId, 'ZZ-99'] }
  return {
    verdict: 'Almost there.',
    change_level: 'light',
    strengths: ['Short'],
    priority_changes: [change, { ...change, title: 'The same words again' }],
    tradeoffs: [
      { issue: 'Length', positions: [...material.reviews.slice(0, 2).map(({ reviewer }) => ({ reviewer, view: 'A view.' })), { reviewer: 'nobody', view: 'Invented.' }], decision: 'Short.', reason: 'First touch.' },
      { issue: 'Only one side', positions: [{ reviewer: material.reviews[0]!.reviewer, view: 'A view.' }, { reviewer: 'nobody', view: 'Invented.' }], decision: '-', reason: '-' },
    ],
    critical_flags: [],
    missing_context: [],
    email: material.mode === 'review' ? null : { subject: 'RE: FW: Returns portal', body: 'Hi Max,\n\nWe cut returns by 42% for one shop.\n\nRae' },
    changes_explained: [],
    alternative_subjects: ['Re: Two portals'],
    test_variant: { email: { subject: 'B', body: 'Another.' }, changed: 'The ask', hypothesis: 'Easier' },
    verify_before_sending: [],
  }
}

function stream(model: string, text: string): Response {
  const events: object[] = [
    { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, cache_read_input_tokens: 5_000, cache_creation_input_tokens: 0, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...(text.match(/[\s\S]{1,400}/g) ?? []).map((part) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: part } })),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 1_000 } },
    { type: 'message_stop' },
  ]
  return new Response(events.map((event) => `event: ${(event as { type: string }).type}\ndata: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } })
}
