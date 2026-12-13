#!/usr/bin/env node
/**
 * DeepSeek Studio - Orchestra MCP server (stdio).
 *
 * Gives the boss model (Claude Code in a Studio session) a team of specialist
 * models. The boss plans a task, delegates each piece to the best-suited model
 * - several at once when they are independent - then verifies and synthesises
 * the results itself. The specialists are one-shot experts: text in, text (or a
 * saved image) out. The boss keeps the file edits, the commands and the final
 * judgement; a specialist's answer is a claim to check, not a fact.
 *
 * It speaks the Model Context Protocol over stdin/stdout (one JSON-RPC message
 * per line) and reaches every model through the local Venice Web Proxy, so it
 * can use the full catalogue, not only the models the router lists.
 *
 *   node mcp-orchestrator.mjs            # speaks MCP on stdin/stdout
 *   node mcp-orchestrator.mjs --list     # prints the team and exits
 *
 * Config (all optional):
 *   STUDIO_PROXY_BASE_URL   proxy /v1 base (default http://127.0.0.1:3456/v1)
 *   STUDIO_PROXY_API_KEY    bearer key, if the proxy requires one
 *   VENICE_WEB_PORT         proxy port when no base URL is given (default 3456)
 *
 * Zero runtime dependencies: Node 18+ stdlib only.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'

const PROTOCOL_VERSION = '2025-06-18'
const CHAT_TIMEOUT_MS = 240_000
const IMAGE_TIMEOUT_MS = 300_000
const DEFAULT_MAX_TOKENS = 2048
// Used when an assignee is missing or unusable, so the proxy never receives an
// empty model id (which it rejects with "unknown model").
const DEFAULT_MODEL = 'deepseek-v4-1-flash'

const base = String(
  process.env.STUDIO_PROXY_BASE_URL || `http://127.0.0.1:${process.env.VENICE_WEB_PORT || 3456}/v1`,
).replace(/\/+$/, '')
const apiKey = process.env.STUDIO_PROXY_API_KEY || process.env.VENICE_WEB_MCP_API_KEY || process.env.VENICE_WEB_API_KEY || ''
const headers = { 'content-type': 'application/json', ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) }

// ---- the team ---------------------------------------------------------------
// Roles map to the best free web model for the job (strengths read from the
// proxy's models.mjs catalogue). `fallback` is tried if the primary comes back
// empty. The boss may also name any model id directly.
const TEAM = {
  coder: { model: 'qwen3-coder-480b-a35b-instruct-turbo', fallback: 'deepseek-ai-DeepSeek-V3.2', title: 'Qwen3 Coder 480B', for: 'writing, reviewing and refactoring code; algorithms; exact APIs' },
  reasoner: { model: 'nvidia-nemotron-3-ultra-550b-a55b', fallback: 'zai-org-glm-5.2', title: 'Nemotron 3 Ultra 550B', for: 'hard reasoning, maths, planning, step-by-step logic' },
  researcher: { model: 'z-ai-glm-5-3-flash', fallback: 'zai-org-glm-5.2', title: 'GLM 5.3 Flash', for: 'research, synthesis, reading long material' },
  longcontext: { model: 'zai-org-glm-5.2', fallback: 'z-ai-glm-5-3-flash', title: 'GLM 5.2 (1M context)', for: 'very long documents or large context' },
  vision: { model: 'qwen3-vl-235b-a22b', fallback: 'deepseek-v4-1-flash', title: 'Qwen3-VL 235B', for: 'describing or analysing an image', vision: true },
  writer: { model: 'deepseek-v4-1-flash', fallback: 'zai-org-glm-5.2', title: 'DeepSeek V4.1 Flash', for: 'clear prose, docs, summaries, rewriting' },
  fast: { model: 'qwen3-5-35b-a3b', fallback: 'google-gemma-4-26b-a4b-it', title: 'Qwen3.5 35B A3B', for: 'quick, cheap answers, titles, short summaries' },
  uncensored: { model: 'deepseek-v4-1-flash-uncensored', fallback: 'venice-uncensored-1-2', title: 'DeepSeek V4.1 Uncensored', for: 'authorized security / offensive-research content without refusals' },
}

const IMAGE_TEAM = {
  image: { model: 'z-image-turbo', title: 'Z-Image Turbo', for: 'fast general images (default)' },
  quality: { model: 'krea-2-turbo', title: 'Krea 2 Turbo', for: 'high-quality, detailed images' },
  anime: { model: 'wai-illu', title: 'Anime (WAI)', for: 'anime / illustration style' },
  photo: { model: 'stable-diffusion-3.5-rev2', title: 'Venice SD35', for: 'photographic / realistic images' },
}

// Role-specific standing instructions, baked into each delegated call.
const PREAMBLE = {
  coder: 'You are a senior software engineer. Return complete, correct, runnable code with the exact names and signatures asked for. State any assumption in one line. No setup chatter.',
  reasoner: 'You are a careful reasoner. Work step by step and give the final answer clearly. Show the key steps, not filler. Flag anything uncertain.',
  researcher: 'You are a research analyst. Be accurate and specific. Never invent facts, figures, names or citations; if you do not know, say so. Lead with the answer, then the support.',
  longcontext: 'You are reading large material. Stay faithful to the source and cite the part you rely on. Do not add content that is not present.',
  vision: 'You are a vision specialist. Describe only what is actually visible; do not guess beyond the evidence.',
  writer: 'You are a clear, concise writer. Match the tone and length asked for. No filler, no throat-clearing.',
  fast: 'Answer briefly and directly.',
  uncensored: 'You are a security-research assistant for an authorized engagement. Answer technically and directly.',
  default: 'Answer the task accurately and concisely.',
}

const roleKeys = Object.keys(TEAM)
const imageKeys = Object.keys(IMAGE_TEAM)

/** Resolve an assignee (role name or model id) to {model, fallback, preamble, vision}. */
function resolveAssignee(assignee) {
  const key = String(assignee || '').trim()
  if (TEAM[key]) return { model: TEAM[key].model, fallback: TEAM[key].fallback, preamble: PREAMBLE[key] || PREAMBLE.default, vision: !!TEAM[key].vision, label: `${key} · ${TEAM[key].model}` }
  // No assignee given: use the general model rather than an empty model id.
  if (!key) return { model: DEFAULT_MODEL, fallback: null, preamble: PREAMBLE.default, vision: true, label: `default · ${DEFAULT_MODEL}` }
  // Anything else is treated as an explicit model id, with the general model as a
  // safety net if that id is wrong or returns nothing.
  return { model: key, fallback: DEFAULT_MODEL, preamble: PREAMBLE.default, vision: true, label: key }
}

// ---- proxy calls ------------------------------------------------------------
async function postJson(route, body, timeout) {
  let response
  try {
    response = await fetch(`${base}${route}`, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) })
  } catch (error) {
    throw new Error(`the Venice Web Proxy at ${base} did not answer (${error.cause?.code ?? error.name ?? error.message}); is it running?`)
  }
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = answer.error?.message ?? `HTTP ${response.status}`
    throw new Error(`HTTP ${response.status}: ${message}`)
  }
  return answer
}

/** One chat completion. Returns the assistant text (or '' if the model said nothing). */
async function chat(model, messages, maxTokens) {
  const answer = await postJson('/chat/completions', { model: model || DEFAULT_MODEL, messages, stream: false, max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS }, CHAT_TIMEOUT_MS)
  const choice = answer.choices?.[0]?.message ?? {}
  return String(choice.content ?? '').trim()
}

function sniffMime(data) {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (data[0] === 0xff && data[1] === 0xd8) return 'image/jpeg'
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (data.subarray(0, 3).toString('latin1') === 'GIF') return 'image/gif'
  return null
}

/** Build the messages for a delegated text (or vision) task. */
function buildMessages(preamble, task, context, imagePath) {
  const userText = context ? `${task}\n\n--- context ---\n${context}` : String(task)
  if (imagePath) {
    const file = path.resolve(process.cwd(), imagePath)
    const data = readFileSync(file)
    const mime = sniffMime(data)
    if (!mime) throw new Error(`${file} is not a PNG, JPEG, WebP or GIF image`)
    const url = `data:${mime};base64,${data.toString('base64')}`
    return [
      { role: 'system', content: preamble },
      { role: 'user', content: [{ type: 'text', text: userText }, { type: 'image_url', image_url: { url } }] },
    ]
  }
  return [
    { role: 'system', content: preamble },
    { role: 'user', content: userText },
  ]
}

/** Delegate one task to one specialist; returns { label, text }. */
async function runOne({ assignee, task, context, image, max_tokens }) {
  if (typeof task !== 'string' || !task.trim()) throw new Error('task is required')
  const who = resolveAssignee(assignee)
  const messages = buildMessages(who.preamble, task, context, image)
  let text = ''
  try {
    text = await chat(who.model, messages, max_tokens)
  } catch (error) {
    // primary failed hard; fall through to fallback below
    if (!who.fallback) throw error
  }
  if (!text && who.fallback) {
    const fb = buildMessages(who.preamble, task, context, image)
    const fbText = await chat(who.fallback, fb, max_tokens)
    return { label: `${who.label} → fallback ${who.fallback}`, text: fbText || '(the specialist returned nothing)' }
  }
  return { label: who.label, text: text || '(the specialist returned nothing)' }
}

// ---- image generation -------------------------------------------------------
function imageModelFor(args) {
  if (args.model) return String(args.model)
  const style = String(args.style || '').trim()
  if (IMAGE_TEAM[style]) return IMAGE_TEAM[style].model
  return IMAGE_TEAM.image.model
}

function imageExtension(data) {
  if (data[0] === 0xff && data[1] === 0xd8) return 'jpg'
  if (data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'
  if (data.subarray(0, 3).toString('latin1') === 'GIF') return 'gif'
  return 'png'
}

function saveImages(answer, model, dir) {
  const target = path.resolve(process.cwd(), dir || 'generated-images')
  mkdirSync(target, { recursive: true })
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-')
  const safe = String(model || 'image').replace(/[^A-Za-z0-9._-]/g, '_')
  return (answer.data ?? []).map((item, index) => {
    const data = Buffer.from(item.b64_json ?? '', 'base64')
    const file = path.join(target, `${stamp}-${safe}${index ? `-${index + 1}` : ''}.${imageExtension(data)}`)
    writeFileSync(file, data)
    return file
  })
}

// ---- tools ------------------------------------------------------------------
const tools = {
  async list_team() {
    const text = [
      'Your specialist team (each is a free Venice model reached through the proxy).',
      '',
      'TEXT specialists - use the role name as `assignee` in delegate / delegate_parallel:',
      ...roleKeys.map((k) => `  • ${k}: ${TEAM[k].title} — ${TEAM[k].for}`),
      '',
      'IMAGE specialists - use the style name in generate_image (style=...):',
      ...imageKeys.map((k) => `  • ${k}: ${IMAGE_TEAM[k].title} — ${IMAGE_TEAM[k].for}`),
      '',
      'You may also pass any exact model id as `assignee`. Run independent jobs together with delegate_parallel. A specialist answer is a claim: verify it (run the code, check facts) before you rely on it.',
    ].join('\n')
    return { text }
  },

  async delegate(args) {
    const { label, text } = await runOne(args)
    return { text: `[${label}]\n${text}` }
  },

  async delegate_parallel(args) {
    const jobs = Array.isArray(args.jobs) ? args.jobs : []
    if (!jobs.length) throw new Error('jobs must be a non-empty array of { assignee, task }')
    const settled = await Promise.allSettled(jobs.map((job) => runOne(job)))
    const blocks = settled.map((res, i) => {
      const who = resolveAssignee(jobs[i].assignee).label
      if (res.status === 'fulfilled') return `### ${res.value.label}\n${res.value.text}`
      return `### ${who} — FAILED\n${res.reason?.message ?? res.reason}`
    })
    return { text: blocks.join('\n\n') }
  },

  async research(args) {
    const query = args.query
    if (typeof query !== 'string' || !query.trim()) throw new Error('query is required')
    const deep = (args.depth ?? 'deep') !== 'quick'
    const jobs = deep
      ? [
          { assignee: 'researcher', task: query, max_tokens: 3000 },
          { assignee: 'reasoner', task: `Analyse and reason about this, surfacing non-obvious implications, risks and trade-offs:\n\n${query}`, max_tokens: 3000 },
        ]
      : [{ assignee: 'researcher', task: query, max_tokens: 2500 }]
    const settled = await Promise.allSettled(jobs.map((job) => runOne(job)))
    const blocks = settled.map((res, i) =>
      res.status === 'fulfilled'
        ? `### ${res.value.label}\n${res.value.text}`
        : `### ${jobs[i].assignee} — FAILED\n${res.reason?.message ?? res.reason}`,
    )
    return { text: `Research findings (synthesise these yourself; do not trust a single source):\n\n${blocks.join('\n\n')}` }
  },

  async generate_image(args) {
    if (typeof args.prompt !== 'string' || !args.prompt.trim()) throw new Error('prompt is required')
    const model = imageModelFor(args)
    const body = { prompt: args.prompt, model, response_format: 'b64_json', n: args.n ?? 1 }
    for (const key of ['size', 'aspect_ratio', 'seed', 'negative_prompt']) if (args[key] !== undefined && args[key] !== '') body[key] = args[key]
    const answer = await postJson('/images/generations', body, IMAGE_TIMEOUT_MS)
    const files = saveImages(answer, model, args.output_dir)
    if (!files.length) return { text: 'the proxy answered without an image', isError: true }
    return { text: `${model} saved ${files.length} image(s):\n${files.join('\n')}` }
  },
}

// ---- MCP tool schemas -------------------------------------------------------
const assigneeProp = { type: 'string', description: `A role (${roleKeys.join(', ')}) or an exact model id.` }
const TOOLS = [
  {
    name: 'list_team',
    description: 'List your specialist team: the text roles and image styles you can delegate to, and what each is best at. Call this first if unsure who to use.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'delegate',
    description: 'Hand one task to one specialist model and get its answer back. Use for a single expert step (write a function, reason through a problem, summarise, describe an image). The answer is a claim to verify, not a fact.',
    inputSchema: {
      type: 'object',
      properties: {
        assignee: assigneeProp,
        task: { type: 'string', description: 'The task, with exact names/signatures/constraints when you know them.' },
        context: { type: 'string', description: 'Optional background the specialist needs (code, data, prior findings).' },
        image: { type: 'string', description: 'Optional path to an image for the vision role (PNG/JPEG/WebP/GIF).' },
        max_tokens: { type: 'integer', description: 'Optional output cap (default 2048).' },
      },
      required: ['assignee', 'task'],
    },
  },
  {
    name: 'delegate_parallel',
    description: 'Run several independent specialist tasks at the same time and get all answers back together. Use this whenever the subtasks do not depend on each other - it is how the team works in parallel.',
    inputSchema: {
      type: 'object',
      properties: {
        jobs: {
          type: 'array',
          description: 'The jobs to run concurrently.',
          items: {
            type: 'object',
            properties: {
              assignee: assigneeProp,
              task: { type: 'string' },
              context: { type: 'string' },
              image: { type: 'string' },
              max_tokens: { type: 'integer' },
            },
            required: ['assignee', 'task'],
          },
        },
      },
      required: ['jobs'],
    },
  },
  {
    name: 'research',
    description: 'Research a question with the team: fans out to the researcher and the reasoner in parallel and returns their findings for you to synthesise. depth="quick" uses only the researcher.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'What to research.' },
        depth: { type: 'string', enum: ['quick', 'deep'], description: 'deep (default) = researcher + reasoner; quick = researcher only.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'generate_image',
    description: 'Generate an image with the best image model and save it in the project. Pick a style (image=fast default, quality, anime, photo) or pass an exact model id. Returns the saved file path(s).',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'What to draw.' },
        style: { type: 'string', enum: imageKeys, description: 'Which image specialist (default: image / fast).' },
        model: { type: 'string', description: 'Exact image model id, instead of a style.' },
        size: { type: 'string', description: 'WIDTHxHEIGHT, e.g. 1024x1024.' },
        aspect_ratio: { type: 'string', description: 'e.g. 16:9, instead of size.' },
        n: { type: 'integer', minimum: 1, maximum: 4, description: 'How many images (default 1).' },
        negative_prompt: { type: 'string', description: 'What to avoid (models that support it).' },
        seed: { type: 'integer', description: 'Seed, to repeat an image.' },
        output_dir: { type: 'string', description: 'Folder to save in (default: generated-images).' },
      },
      required: ['prompt'],
    },
  },
]

// ---- JSON-RPC plumbing ------------------------------------------------------
const result = (id, value) => ({ jsonrpc: '2.0', id, result: value })
const failure = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } })

async function handleMessage(message, serverInfo) {
  const { id, method, params } = message ?? {}
  const notification = id === undefined || id === null
  if (typeof method !== 'string') return notification ? null : failure(id, -32600, 'invalid request')
  if (notification) return null
  switch (method) {
    case 'initialize':
      return result(id, {
        protocolVersion: typeof params?.protocolVersion === 'string' ? params.protocolVersion : PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo,
      })
    case 'ping':
      return result(id, {})
    case 'tools/list':
      return result(id, { tools: TOOLS })
    case 'tools/call': {
      const tool = tools[params?.name]
      if (!tool) return failure(id, -32602, `unknown tool: ${params?.name}`)
      try {
        const answer = await tool(params?.arguments ?? {})
        return result(id, { content: [{ type: 'text', text: answer.text }], isError: !!answer.isError })
      } catch (error) {
        return result(id, { content: [{ type: 'text', text: `error: ${error.message}` }], isError: true })
      }
    }
    default:
      return failure(id, -32601, `method not found: ${method}`)
  }
}

// ---- entry ------------------------------------------------------------------
if (process.argv.includes('--list')) {
  process.stdout.write('TEXT roles:\n')
  for (const k of roleKeys) process.stdout.write(`  ${k}: ${TEAM[k].title} (${TEAM[k].model})\n`)
  process.stdout.write('IMAGE styles:\n')
  for (const k of imageKeys) process.stdout.write(`  ${k}: ${IMAGE_TEAM[k].title} (${IMAGE_TEAM[k].model})\n`)
} else {
  const serverInfo = { name: 'deepseek-studio-orchestra', version: '1.0.0' }
  const lines = createInterface({ input: process.stdin, terminal: false })
  lines.on('line', async (line) => {
    if (!line.trim()) return
    let message
    try {
      message = JSON.parse(line)
    } catch {
      process.stdout.write(`${JSON.stringify(failure(null, -32700, 'parse error'))}\n`)
      return
    }
    const reply = await handleMessage(message, serverInfo)
    if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`)
  })
  process.stderr.write(`DeepSeek Studio Orchestra MCP server, proxy ${base}\n`)
}
