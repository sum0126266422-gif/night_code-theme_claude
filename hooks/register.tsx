import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Range, Tab } from '../types'
import { makeColors } from './make-colors.js'
import { SCENE } from './scene.js'

// ---- the look -------------------------------------------------------------

const { theme, problems } = makeColors({
  label: 'Night code',
  only: 'dark',
  roles: { accent: '#4f9cf5', success: '#4fc98f', warning: '#e8b04b', danger: '#ef6b6b', pro: '#a78bfa' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0a0d14',
        'surface-1': '#0f131c',
        'surface-2': '#141925',
        'surface-3': '#171d29',
        'text-primary': '#e6ebf2',
        'text-secondary': '#bcc5d3',
        'text-muted': '#8f9aab',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: 'night-code' },
}

// ---- usage records, kept across sessions -----------------------------------

type Day = {
  m: number // messages sent
  s: number // sessions started
  t: number // all tokens
  ta: number // tokens of subagents
  cr: number // input tokens read from cache
  ci: number // all input tokens
  mo: Record<string, number> // tokens by model
}
type Stats = { sessions: number[]; days: Record<string, Day> }

const KEY = 'stats-v1'
const PANE = 'night-code-overview'
const range = atom({ plugin: 'night-code', key: 'range' } as const, 'all' as Range)
const rev = atom({ plugin: 'night-code', key: 'rev' } as const, 0)
const tab = atom({ plugin: 'night-code', key: 'tab' } as const, 'overview' as Tab)

function emptyDay(): Day {
  return { m: 0, s: 0, t: 0, ta: 0, cr: 0, ci: 0, mo: {} }
}

function dateKey(ms: number): string {
  const d = new Date(ms)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')

  return `${d.getFullYear()}-${mm}-${dd}`
}

async function load($: EngineInterface): Promise<Stats> {
  const value = (await $.store.get(KEY)) as Stats | undefined

  return value ?? { sessions: [], days: {} }
}

// Read, change and write back, retrying if another session wrote meanwhile.
async function mutate($: EngineInterface, change: (stats: Stats, today: Day) => void): Promise<void> {
  const today = dateKey(await $.clock.now())
  for (let attempt = 0; attempt < 5; attempt++) {
    const held = await $.store.get(KEY, { isVersioned: true })
    const stats: Stats = (held.value as Stats | undefined) ?? { sessions: [], days: {} }
    const day = stats.days[today] ?? emptyDay()
    stats.days[today] = day
    change(stats, day)
    const { isSet } = await $.store.set(KEY, stats, { ifVersion: held.version })
    if (isSet) {
      await update($, rev, n => n + 1)

      return
    }
  }
}

// ---- figures for the pane -------------------------------------------------

function prettyModel(id: string): string {
  const m = /claude-([a-z]+)-(\d+)(?:-(\d+))?/.exec(id)
  if (m === null) {
    return id
  }
  const name = (m[1] ?? '').charAt(0).toUpperCase() + (m[1] ?? '').slice(1)

  return m[3] === undefined ? `${name} ${m[2]}` : `${name} ${m[2]}.${m[3]}`
}

function short(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`

  return String(n)
}

function summarize(stats: Stats, which: Range, now: number) {
  const span = which === '7d' ? 7 : which === '30d' ? 30 : Infinity
  const cutoff = span === Infinity ? '' : dateKey(now - (span - 1) * 86400000)
  const days = Object.entries(stats.days).filter(([d]) => d >= cutoff)
  const sum = { m: 0, s: 0, t: 0, ta: 0, cr: 0, ci: 0, active: 0 }
  const models: Record<string, number> = {}
  for (const [, day] of days) {
    sum.m += day.m
    sum.s += day.s
    sum.t += day.t
    sum.ta += day.ta
    sum.cr += day.cr
    sum.ci += day.ci
    if (day.m > 0 || day.t > 0) sum.active += 1
    for (const [model, t] of Object.entries(day.mo)) {
      models[model] = (models[model] ?? 0) + t
    }
  }
  const favorite = Object.entries(models).sort((a, b) => b[1] - a[1])[0]?.[0]

  return { ...sum, favorite, models }
}

const WEEKS = 20
const CELL = 12
const STEP = 15
const SHADES = ['#1a2131', '#1d3a5f', '#2563a8', '#3b82f6', '#8cc8ff']

function heatmap(stats: Stats, now: number): string {
  const today = new Date(now)
  const end = now + (6 - today.getDay()) * 86400000 // the Saturday of this week
  const start = end - (WEEKS * 7 - 1) * 86400000
  let max = 0
  for (const day of Object.values(stats.days)) max = Math.max(max, day.t)
  const cells: string[] = []
  for (let i = 0; i < WEEKS * 7; i++) {
    const ms = start + i * 86400000
    if (ms > now) continue
    const t = stats.days[dateKey(ms)]?.t ?? 0
    const level = t === 0 || max === 0 ? 0 : Math.min(4, 1 + Math.floor((t / max) * 3.999))
    const x = Math.floor(i / 7) * STEP
    const y = (i % 7) * STEP
    cells.push(`<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill="${SHADES[level]}"/>`)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WEEKS * STEP} ${7 * STEP}">${cells.join('')}</svg>`
}

// ---- hooks ----------------------------------------------------------------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const set = await $.theme.set(LOOK)
    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }

    // Count this session once, even across reloads of the mod.
    const { startedAt } = await $.session.usage()
    const stats = await load($)
    if (!stats.sessions.includes(startedAt)) {
      await mutate($, (all, day) => {
        if (!all.sessions.includes(startedAt)) {
          all.sessions = [...all.sessions, startedAt].slice(-500)
          day.s += 1
        }
      })
    }

    await $.command.register({ name: 'overview', description: 'Show the usage overview pane' })
    void $.ui.open({ id: PANE, title: 'Overview' })

    return next(e)
  })

  on('command.run', { command: 'overview' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Overview' })

    return { text: 'Overview opened.' }
  })

  on('prompt.submit', async ($, e, next) => {
    await mutate($, (_all, day) => {
      day.m += 1
    })

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    const response = yield* next(e)
    const usage = response.usage
    if (usage !== null) {
      const input = usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens
      const all = input + usage.output_tokens
      const isAgent = e.agentId !== undefined
      await mutate($, (_all, day) => {
        day.t += all
        day.ci += input
        day.cr += usage.cache_read_input_tokens
        if (isAgent) day.ta += all
        day.mo[usage.model] = (day.mo[usage.model] ?? 0) + all
      })
    }

    return response
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'night-code') {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)

    return (
      <Shader module="./glow.ts">
        <Svg source={SCENE} alt="A night sky with slow rows of code, an aurora and a snowy ridge" isInteractive />
      </Shader>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    let heat = null
    if (e.surface === 'desktop' || e.surface === 'mobile') {
      const { Svg } = $.ui.resolve(e)
      heat = <Svg source={heatmap(await load($), await $.clock.now())} alt="Token use per day over the last 20 weeks" />
    }
    await read($, rev) // redraw whenever the figures change
    const which = await read($, range)
    const view = await read($, tab)
    const now = await $.clock.now()
    const stats = await load($)
    const s = summarize(stats, which, now)
    const hit = s.ci === 0 ? '—' : `${((s.cr / s.ci) * 100).toFixed(1)}%`
    const mainShare = s.t === 0 ? 0 : Math.round(((s.t - s.ta) / s.t) * 100)
    const tao = s.t / 7600 // the Tao Te Ching, roughly, in tokens

    const card = (label: string, value: string, sub?: string) => (
      <Box key={label} flexDirection="column" borderStyle="round" paddingX="sm" paddingY="xs" flexGrow={1} flexShrink={1} width="33%">
        <Text dimColor>{label}</Text>
        <Text bold>{value}</Text>
        {sub !== undefined && <Text dimColor>{sub}</Text>}
      </Box>
    )
    const chip = <T extends string>(id: T, current: T, label: string, pick: () => unknown) =>
      id === current ? (
        <Box key={id} borderStyle="round" paddingX="sm">
          <Text bold>{label}</Text>
        </Box>
      ) : (
        <Button key={id} label={label} onPress={pick} />
      )

    let body
    if (view === 'models') {
      const rows = Object.entries(s.models).sort((a, b) => b[1] - a[1])
      body = (
        <Box flexDirection="column" gap="xs">
          {rows.length === 0 && <Text dimColor>No model calls yet.</Text>}
          {rows.map(([model, t]) => (
            <Box key={model} justifyContent="space-between">
              <Text>{prettyModel(model)}</Text>
              <Text dimColor>
                {short(t)} · {s.t === 0 ? 0 : Math.round((t / s.t) * 100)}%
              </Text>
            </Box>
          ))}
        </Box>
      )
    } else if (view === 'quotas') {
      const limits = (await $.session.usage()).rateLimits
      const names: Record<string, string> = { five_hour: '5-hour window', seven_day: '7-day window', spend_limit: 'Spend limit' }
      body = (
        <Box flexDirection="column" gap="sm">
          {limits.length === 0 && <Text dimColor>No quota reading yet. It shows after the next reply.</Text>}
          {limits.map(limit => (
            <Box key={limit.kind} flexDirection="column">
              <Box justifyContent="space-between">
                <Text>{names[limit.kind] ?? limit.kind}</Text>
                <Text dimColor>{limit.percentUsed}% used</Text>
              </Box>
              <Box backgroundColor="promptBorder" height={0.3}>
                <Box backgroundColor="suggestion" width={`${Math.min(100, Math.round(limit.percentUsed))}%`} height={0.3} />
              </Box>
              {limit.resetsAt !== undefined && (
                <Text dimColor>Resets {new Date(limit.resetsAt).toLocaleString()}</Text>
              )}
            </Box>
          ))}
        </Box>
      )
    } else {
      body = (
        <Box flexDirection="column" gap="sm">
          <Box gap="sm">
            {card('Sessions', String(s.s))}
            {card('Messages', String(s.m))}
            {card('Total tokens', short(s.t), s.t === 0 ? undefined : `Main ${mainShare}% · Agents ${100 - mainShare}%`)}
          </Box>
          <Box gap="sm">
            {card('Active days', String(s.active))}
            {card('Cache Hit Rate', hit, 'Local only')}
            {card('Favorite model', s.favorite === undefined ? '—' : prettyModel(s.favorite))}
          </Box>
          {heat}
          <Text dimColor>
            {s.t === 0
              ? 'Counting starts now.'
              : `You've used ~${tao >= 10 ? Math.round(tao) : tao.toFixed(1)}× the tokens in Tao Te Ching.`}
          </Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="sm">
        <Box justifyContent="space-between" alignItems="center">
          <Box gap="xs" alignItems="center">
            {chip('overview', view, 'Overview', () => update($, tab, () => 'overview'))}
            {chip('models', view, 'Models', () => update($, tab, () => 'models'))}
            {chip('quotas', view, 'Quotas', () => update($, tab, () => 'quotas'))}
          </Box>
          <Box gap="xs" alignItems="center">
            {chip('all', which, 'All', () => update($, range, () => 'all'))}
            {chip('30d', which, '30d', () => update($, range, () => '30d'))}
            {chip('7d', which, '7d', () => update($, range, () => '7d'))}
          </Box>
        </Box>
        {body}
      </Box>
    )
  })
}
