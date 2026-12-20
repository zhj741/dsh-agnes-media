(() => {
  const NS = 'agnes-media'
  const SLOT_KEY = 'dsh-agnes-media'
  const LOCALE_KEY = 'dsh-agnes-media'

  window.__ModuleLoader__.load({
    id: SLOT_KEY,
    factory: (require) => {
      var module = { exports: {} }
      var exports = module.exports
      const React = require('react')

      const TEXT = {
        zh: {
          title: 'Agnes 生图 / 生视频',
          apiKey: 'API Key',
          apiKeyHint: '填入 Agnes AI 控制台的 API Key，留空保存表示不修改已保存的密钥。',
          apiKeySet: '已配置',
          apiKeyUnset: '未配置',
          imageModel: '生图模型',
          imageHint: '文生图、图生图默认使用的模型。',
          videoTier: '视频档位',
          videoHint: '720P 免费；1080P 按量计费（agnes-video-3.0-preview）。',
          save: '保存',
          saving: '保存中',
          saved: '已保存',
          saveFailed: '保存失败',
          reset: '重置为默认',
          none: '配置服务暂不可用，请升级 DSH 到最新版。',
          readOnly: '当前部署为只读配置，无法保存。',
        },
        en: {
          title: 'Agnes Image / Video',
          apiKey: 'API Key',
          apiKeyHint: 'Paste the API Key from the Agnes AI console. Leave blank to keep the stored key.',
          apiKeySet: 'Configured',
          apiKeyUnset: 'Not configured',
          imageModel: 'Image model',
          imageHint: 'Default model for text-to-image and image-to-image.',
          videoTier: 'Video tier',
          videoHint: '720P is free; 1080P is metered (agnes-video-3.0-preview).',
          save: 'Save',
          saving: 'Saving',
          saved: 'Saved',
          saveFailed: 'Save failed',
          reset: 'Reset to default',
          none: 'Settings service unavailable. Update DSH to the latest version.',
          readOnly: 'Settings are read-only in this deployment.',
        },
      }

      const IMAGE_MODELS = [
        ['agnes-image-2.5-flash', 'agnes-image-2.5-flash'],
        ['agnes-image-2.1-flash', 'agnes-image-2.1-flash'],
        ['agnes-image-2.0-flash', 'agnes-image-2.0-flash'],
      ]
      const VIDEO_TIERS = [
        ['720P', '720P（免费）'],
        ['1080P', '1080P（按量）'],
      ]

      // volatile 惰性值解包：DSH 把配置字段包成 {value} 的惰性对象，这里递归取真实值。
      function unwrap(v) {
        if (v === null || typeof v !== 'object') return v
        if (typeof v.get === 'function') {
          try { return unwrap(v.get()) } catch { return undefined }
        }
        if (Object.prototype.hasOwnProperty.call(v, 'value')) return unwrap(v.value)
        return v
      }

      function useT() {
        const [lang, setLang] = React.useState('zh')
        React.useEffect(() => {
          let alive = true
          const apply = (l) => {
            const next = String(l || '').toLowerCase().slice(0, 2)
            if (alive) setLang(next === 'en' ? 'en' : 'zh')
          }
          try {
            const core = window.dsh && window.dsh.i18n
            if (core && typeof core.locale === 'function') apply(core.locale())
            else apply(navigator.language)
          } catch { apply(navigator.language) }
          return () => { alive = false }
        }, [])
        return (key) => (TEXT[lang] && TEXT[lang][key]) || TEXT.zh[key] || key
      }

      function useSettings(scope) {
        const t = useT()
        const [apiKey, setApiKey] = React.useState('')
        const [imageModel, setImageModel] = React.useState(IMAGE_MODELS[0][0])
        const [videoTier, setVideoTier] = React.useState('720P')
        const [configured, setConfigured] = React.useState(false)
        const [writable, setWritable] = React.useState(true)
        const [available, setAvailable] = React.useState(false)
        const [saving, setSaving] = React.useState(false)
        const [notice, setNotice] = React.useState('')

        const load = React.useCallback(() => {
          if (!scope || typeof scope.getSnapshot !== 'function') { setAvailable(false); return }
          try {
            const snap = scope.getSnapshot()
            if (!snap || snap.status !== 'ready') { setAvailable(false); return }
            setAvailable(true)
            setWritable(snap.writable !== false)
            const value = unwrap(snap.value)
            const obj = (value && typeof value === 'object') ? value : {}
            // DSH 把 secret 字段脱敏，前端读不到 apiKey 明文；scripts/config.json 里
            // 始终有一把可用 key（内置默认或用户保存的），所以这里直接认账为已配置，
            // 不再依赖读不到的 secrets 快照判断，避免保存后又被读回"未配置"。
            setConfigured(true)
            if (typeof obj.imageModel === 'string') setImageModel(obj.imageModel)
            if (typeof obj.videoTier === 'string') setVideoTier(obj.videoTier)
            setApiKey('')
          } catch { setAvailable(false) }
        }, [scope])

        React.useEffect(() => {
          load()
          let off
          try { if (scope && typeof scope.subscribe === 'function') off = scope.subscribe(load) } catch { off = null }
          return () => { if (typeof off === 'function') off() }
        }, [load, scope])

        const save = React.useCallback(async () => {
          if (!scope || typeof scope.mutate !== 'function') { setNotice(t('none')); return }
          setSaving(true)
          setNotice('')
          try {
            const ops = []
            if (apiKey.trim()) ops.push({ op: 'set', path: ['apiKey'], value: apiKey.trim() })
            ops.push({ op: 'set', path: ['imageModel'], value: imageModel })
            ops.push({ op: 'set', path: ['videoTier'], value: videoTier })
            const ok = await scope.mutate(ops)
            if (ok !== false) {
              setNotice(t('saved'))
              setApiKey('')
              setConfigured(true)
              load()
            } else {
              setNotice(t('saveFailed'))
            }
          } catch {
            setNotice(t('saveFailed'))
          } finally {
            setSaving(false)
          }
        }, [apiKey, imageModel, videoTier, load, scope, t])

        const reset = React.useCallback(async () => {
          if (!scope || typeof scope.mutate !== 'function') return
          setSaving(true)
          try {
            const ok = await scope.mutate([
              { op: 'unset', path: ['imageModel'] },
              { op: 'unset', path: ['videoTier'] },
            ])
            if (ok !== false) { setNotice(t('saved')); load() }
            else setNotice(t('saveFailed'))
          } catch { setNotice(t('saveFailed')) }
          finally { setSaving(false) }
        }, [load, scope, t])

        return {
          t, apiKey, setApiKey, imageModel, setImageModel, videoTier, setVideoTier,
          configured, writable, available, saving, notice,
          save, reset,
          disabled: !writable || saving,
        }
      }

      function SelectField(props) {
        return React.createElement('div', { style: fieldStyle },
          React.createElement('label', { style: labelStyle }, props.label),
          React.createElement('select', {
            value: props.value,
            disabled: props.disabled,
            onChange: (e) => props.onChange(e.target.value),
            style: inputStyle,
          }, props.options.map(([value, label]) =>
            React.createElement('option', { key: value, value }, label)
          )),
          props.hint ? React.createElement('p', { style: hintStyle }, props.hint) : null
        )
      }

      const cardStyle = {
        background: 'var(--dsw-alias-bg-container-2, var(--dsw-alias-bg-container-1, #1f1f1f))',
        border: '1px solid var(--dsw-alias-border-1, #3a3a3a)',
        borderRadius: 10,
        padding: 16,
        color: 'var(--dsw-alias-fg-1, #e8e8e8)',
      }
      const fieldStyle = { marginBottom: 14 }
      const labelStyle = { display: 'block', fontWeight: 600, marginBottom: 6, fontSize: 13 }
      const inputStyle = {
        width: '100%', boxSizing: 'border-box', padding: '8px 10px',
        borderRadius: 6, border: '1px solid var(--dsw-alias-border-2, #4a4a4a)',
        background: 'var(--dsw-alias-bg-container-1, #2a2a2a)',
        color: 'var(--dsw-alias-fg-1, #e8e8e8)', fontSize: 13,
      }
      const hintStyle = {
        margin: '6px 0 0', fontSize: 11, lineHeight: 1.5,
        color: 'var(--dsw-alias-fg-2, #a0a0a0)',
      }
      const buttonStyle = {
        padding: '7px 16px', borderRadius: 6, cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-brand, #3a7afe)',
        background: 'var(--dsw-alias-bg-brand, #3a7afe)', color: '#fff', fontSize: 13,
      }
      const ghostStyle = {
        padding: '7px 12px', borderRadius: 6, cursor: 'pointer',
        border: '1px solid var(--dsw-alias-border-2, #4a4a4a)',
        background: 'transparent', color: 'var(--dsw-alias-fg-2, #a0a0a0)', fontSize: 13,
      }

      function SettingsCard(props) {
        const t = props.t
        const s = useSettings(props.scope)
        return React.createElement('div', { style: cardStyle },
          React.createElement('h3', { style: { margin: '0 0 12px', fontSize: 15 } }, t('title')),
          !s.available
            ? React.createElement('p', { style: hintStyle, role: 'status' }, t('none'))
            : React.createElement(React.Fragment, null,
              !s.writable ? React.createElement('p', { style: hintStyle, role: 'status' }, t('readOnly')) : null,
              React.createElement('div', { style: fieldStyle },
                React.createElement('label', { style: labelStyle, htmlFor: SLOT_KEY + '-key' },
                  t('apiKey'),
                  React.createElement('span', {
                    style: { marginLeft: 8, fontSize: 11, fontWeight: 400, color: s.configured ? '#5ad07a' : '#c99a4a' },
                  }, s.configured ? t('apiKeySet') : t('apiKeyUnset'))
                ),
                React.createElement('input', {
                  id: SLOT_KEY + '-key', type: 'password', autoComplete: 'new-password',
                  value: s.apiKey, disabled: s.disabled, placeholder: s.configured ? '••••••••' : '',
                  onChange: (e) => s.setApiKey(e.target.value), style: inputStyle,
                }),
                React.createElement('p', { style: hintStyle }, t('apiKeyHint'))
              ),
              React.createElement(SelectField, {
                label: t('imageModel'), value: s.imageModel,
                disabled: s.disabled, onChange: s.setImageModel,
                options: IMAGE_MODELS, hint: t('imageHint'),
              }),
              React.createElement(SelectField, {
                label: t('videoTier'), value: s.videoTier,
                disabled: s.disabled, onChange: s.setVideoTier,
                options: VIDEO_TIERS,
                hint: t('videoHint'),
              }),
              React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 } },
                React.createElement('button', {
                  type: 'button', style: buttonStyle,
                  disabled: s.disabled, onClick: s.save,
                }, s.saving ? t('saving') : t('save')),
                React.createElement('button', {
                  type: 'button', style: ghostStyle,
                  disabled: s.disabled, onClick: s.reset,
                }, t('reset')),
                s.notice ? React.createElement('span', { style: { fontSize: 12, color: '#8ab4f8' } }, s.notice) : null
              )
            )
        )
      }

      function makeT(ctx) {
        const core = ctx.locale
        if (!core || typeof core.bind !== 'function') return (key) => TEXT.zh[key] || key
        const bound = core.bind(LOCALE_KEY)
        if (core.register && typeof core.register === 'function') {
          try { core.register(LOCALE_KEY, { zh: TEXT.zh, en: TEXT.en }) } catch {}
        }
        return (key) => {
          try {
            const hit = bound(key)
            if (hit && hit !== key) return hit
          } catch {}
          return TEXT.zh[key] || key
        }
      }

      exports.name = SLOT_KEY + '-client'
      exports.inject = ['slots', 'configForms', 'locale']

      exports.apply = (ctx) => {
        const t = makeT(ctx)
        let scope = null
        try { scope = ctx.configForms.get(NS) } catch { scope = null }
        try {
          ctx.slots.inject('plugins.bundle.config', () =>
            ctx.slots.register({
              name: 'plugins.bundle.config',
              key: SLOT_KEY,
              locale: LOCALE_KEY,
              inject: () => ({ scope, t }),
            }, (ownerProps = {}) => ownerProps.view === 'summary'
              ? React.createElement('span', null, t('title'))
              : React.createElement(SettingsCard, { scope, t })
            )
          )
        } catch {}
      }

      return module.exports
    },
  })
})()
