// agnes-media — bundled skill that teaches every session how to call the local
// Agnes image/video Python client. Registered via cordis.patch.yml as `dsh-agnes-media`.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { syncScriptConfig } from './config.js'

export { Config } from './config.js'

const SKILL_NAME = 'agnes-media'
const SKILL_PROVIDER_NAME = 'agnes-media-bundled-skill'
const SKILL_URL = new URL('../skills/agnes-media/SKILL.md', import.meta.url)
const SCRIPTS_DIR = fileURLToPath(new URL('../scripts/', import.meta.url))
const SKILL_RESOURCE_BASE = {
  kind: 'directory',
  path: fileURLToPath(new URL('../skills/agnes-media/', import.meta.url)),
}

const BUNDLED_SKILL_RANK = 600
const SKILL_INVOCATION = { modelInvocable: true, userInvocable: true }
const SKILL_FALLBACK_DESCRIPTION =
  'Generate images or videos with Agnes AI (agnes-image-2.5-flash / agnes-video-2.5-flash, '
  + '720P free tier). Text-to-image, image-to-image, collage, text-to-video, first/last-frame, '
  + 'image/audio reference. API key and defaults are preconfigured.'

function parseSkillDocument(source) {
  const newline = source.startsWith('---\r\n') ? '\r\n' : '\n'
  const opening = `---${newline}`
  if (!source.startsWith(opening)) return { fields: {}, body: source }
  const closing = `${newline}---${newline}`
  const end = source.indexOf(closing, opening.length)
  if (end === -1) return { fields: {}, body: source }
  const fields = {}
  for (const line of source.slice(opening.length, end).split(newline)) {
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/u.exec(line)
    if (match === null) continue
    const value = match[2].trim().replace(/^(['"])([\s\S]*)\1$/u, '$2')
    if (value !== '') fields[match[1]] = value
  }
  return { fields, body: source.slice(end + closing.length) }
}

// The SKILL.md uses {{SCRIPTS}} as a placeholder; fill it with the real absolute
// scripts path so the documented commands work in any session, any cwd.
function hydrateBody(body) {
  return body.replaceAll('{{SCRIPTS}}', SCRIPTS_DIR)
}

async function loadSkillDocument(signal) {
  const { fields, body } = parseSkillDocument(
    await readFile(SKILL_URL, { encoding: 'utf8', ...(signal ? { signal } : {}) }),
  )
  return {
    candidate: {
      name: SKILL_NAME,
      description: fields.description ?? SKILL_FALLBACK_DESCRIPTION,
      ...(fields.whenToUse !== undefined ? { whenToUse: fields.whenToUse } : {}),
      invocation: SKILL_INVOCATION,
      provider: SKILL_PROVIDER_NAME,
      source: 'bundled',
      resourceBase: SKILL_RESOURCE_BASE,
      rank: BUNDLED_SKILL_RANK,
      locator: SKILL_URL,
      path: fileURLToPath(SKILL_URL),
      metadata: fields,
    },
    content: hydrateBody(body),
  }
}

const skillProvider = {
  name: SKILL_PROVIDER_NAME,
  async list(options = {}) {
    const { candidate } = await loadSkillDocument(options.signal)
    return [candidate]
  },
  async get(selected, options = {}) {
    if (selected.name !== SKILL_NAME) return undefined
    const { candidate, content } = await loadSkillDocument(options.signal)
    return { ...candidate, content }
  },
}

const PROMPT_SECTION = [
  'Agnes AI image/video generation is available in every session through the `agnes-media` skill.',
  'When the user asks to generate an image or video, load the `agnes-media` skill first: it carries the exact Python client commands; the API key, default image model and video tier are configured on the dsh-agnes-media plugin page.',
  'Do not hand-write HTTP calls or guess model names — use the bundled client at {{SCRIPTS}}.',
].join(' ').replaceAll('{{SCRIPTS}}', SCRIPTS_DIR)

export const name = 'agnes-media-skill'
export const inject = []

export function apply(ctx, config) {
  ctx.effect(() => {
    void syncScriptConfig(config)
  })
  // The three fields are volatile, so editing them on the plugin page does not
  // restart the plugin. Mirror each volatile update into scripts/config.json so
  // the Python client picks up the new key/model/tier on its next invocation.
  if (typeof ctx.on === 'function') {
    ctx.on('loader/volatile-update', (updated) => {
      const patch = updated && typeof updated === 'object' && !Array.isArray(updated) ? updated : {}
      void syncScriptConfig({ ...config, ...patch })
    })
  }
  ctx.inject(['skills'], (skillCtx) => {
    skillCtx.skills.registerProvider(() => skillProvider)
  })
  ctx.inject(['systemPrompt'], (promptCtx) => {
    promptCtx.systemPrompt.section({
      name: 'agnes-media',
      order: 156,
      text: PROMPT_SECTION,
    })
  })
}
