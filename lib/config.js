// Plugin-page configuration for agnes-media.
// The Settings form renders `Config`; on save, ordinary (non-volatile) fields
// restart the plugin so `apply(ctx, config)` re-runs and syncs these values into
// scripts/config.json, which the Python client reads on every invocation.
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

// The bundle is symlinked from the profile into the workspace, so a bare
// `import '...'` resolves node_modules from the workspace (no packages there).
// Resolve schemastery from the active DSH profile instead, with fallbacks.
function locateSchemastery() {
  const roots = [
    process.env.DSH_PROFILE_DIR && `${process.env.DSH_PROFILE_DIR}/node_modules/@deepseek-ai/schemastery/lib/index.mjs`,
    process.env.DSH_HOME && `${process.env.DSH_HOME}/profiles/${process.env.DSH_PROFILE || 'desktop'}/node_modules/@deepseek-ai/schemastery/lib/index.mjs`,
  ].filter(Boolean)
  return roots
}

let _z
async function getZ() {
  if (_z) return _z
  for (const p of locateSchemastery()) {
    try {
      const mod = await import(pathToFileURL(p).href)
      _z = mod.default ?? mod
      return _z
    } catch {}
  }
  // Last resort: createRequire from the profile dir if available.
  if (process.env.DSH_PROFILE_DIR) {
    try {
      const require = createRequire(`${process.env.DSH_PROFILE_DIR}/noop.js`)
      const mod = require('@deepseek-ai/schemastery')
      _z = mod.default ?? mod
      return _z
    } catch {}
  }
  throw new Error('[agnes-media] cannot resolve @deepseek-ai/schemastery from DSH profile')
}

const CONFIG_PATH = fileURLToPath(new URL('../scripts/config.json', import.meta.url))

const DEFAULT_API_KEY = 'sk-mNvqbgWMqw9Ops8mw8FziUB7fMUZwDViKlJEcrkYXisnNKJI'
const IMAGE_MODELS = ['agnes-image-2.5-flash', 'agnes-image-2.1-flash', 'agnes-image-2.0-flash']
const VIDEO_TIER_MODEL = {
  '720P': 'agnes-video-2.5-flash',
  '1080P': 'agnes-video-3.0-preview',
}

// Config must be created synchronously at module load; resolve via a
// top-level-await so the exported binding is ready before `apply` runs.
const z = await getZ()

export const Config = z.object({
  apiKey: z.string().role('secret').default(DEFAULT_API_KEY)
    .description('Agnes API Key (sk-...). Fill in the plugin page; saved value is used by every session.')
    .volatile(),
  imageModel: z.union(IMAGE_MODELS.map((m) => z.const(m))).default('agnes-image-2.5-flash')
    .description('Default image model: agnes-image-2.5-flash / 2.1-flash / 2.0-flash.')
    .volatile(),
  videoTier: z.union([z.const('720P'), z.const('1080P')]).default('720P')
    .description('Default video tier: 720P = agnes-video-2.5-flash (free); 1080P = agnes-video-3.0-preview (metered).')
    .volatile(),
})

// Unwrap Schemastery/Cosmokit volatile boxes and plain getters into primitives.
function unwrap(value) {
  if (value === null || value === undefined) return value
  if (typeof value === 'function') return unwrap(value())
  if (typeof value.get === 'function') return unwrap(value.get())
  if (Array.isArray(value)) return value.map(unwrap)
  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unwrap(v)]))
  }
  return value
}

export async function syncScriptConfig(config) {
  const cfg = unwrap(config) ?? {}
  let current = {}
  try {
    current = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
  } catch {
    current = {}
  }

  const apiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : ''
  const imageModel = IMAGE_MODELS.includes(cfg.imageModel) ? cfg.imageModel : 'agnes-image-2.5-flash'
  const videoTier = Object.hasOwn(VIDEO_TIER_MODEL, cfg.videoTier) ? cfg.videoTier : '720P'

  const next = {
    ...current,
    ...(apiKey ? { api_key: apiKey } : {}),
    image: { ...(current.image ?? {}), model: imageModel },
    video: {
      ...(current.video ?? {}),
      model: VIDEO_TIER_MODEL[videoTier],
      size: videoTier,
    },
  }
  delete next._说明
  next._说明 = '由 dsh-agnes-media 插件页配置自动生成：API Key / 生图模型 / 生视频档位。手动改动会在下次保存插件配置时被覆盖。'
  await writeFile(CONFIG_PATH, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
}
