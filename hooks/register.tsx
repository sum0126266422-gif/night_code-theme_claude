import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeSetArgs } from 'claude-code'

import type { Range, Tab } from '../types'
import { makeColors } from './make-colors.js'
import { buildScene } from './scene.js'

// ---- the look -------------------------------------------------------------

const { theme, problems } = makeColors({
  label: 'Night code',
  only: 'dark',
  roles: { accent: '#6aa8ff', success: '#4fd39a', warning: '#e8b04b', danger: '#f07178', pro: '#a990ff' },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#080c14',
        'surface-1': '#0d1320',
        'surface-2': '#121a29',
        'surface-3': '#151d2d',
        'text-primary': '#e8eef7',
        'text-secondary': '#bfcadb',
        'text-muted': '#8f9cb1',
      },
    },
  },
})

// The night stays clear across the window: the glass over it is barely there.
// The scene itself is a little darker down the middle, where the words are.
const GROUND: ThemeSetArgs = {
  colors: theme,
  overrideColorScheme: 'dark',
  backdrop: { scene: 'night-code', glass: { blur: 4, tint: '#0b1424', opacity: 0.06 } },
}

// Your messages as liquid-glass bubbles: a lit upper edge, a hairline rim,
// a soft shadow under them. Near-opaque so the words stay crisp over the scene.
// Turned on from the speaker in the session's title bar: wind over snow, a
// rare far-off chime, and soft bell cues.
const SOUND: ThemeSetArgs['sound'] = {
  ambience: {
    layers: [
      { wave: 'pink', drone: true, gain: 0.16, filter: { type: 'lowpass', hz: 520 }, tremolo: { hz: 0.07, depth: 0.55 } },
      { wave: 'white', drone: true, gain: 0.05, filter: { type: 'bandpass', hz: 1800 }, tremolo: { hz: 0.11, depth: 0.7 } },
      { wave: 'bell', notes: ['E6', 'G6', 'B6', 'D7', 'A6'], scatter: 0.05, gain: 0.07, attack: 0.01, release: 2.5 },
    ],
    reverb: 0.6,
  },
  cues: {
    send: { layers: [{ wave: 'bell', notes: ['G5', 'D6'], step: 0.07, gain: 0.3, release: 0.6 }], reverb: 0.3 },
    tool: { layers: [{ wave: 'triangle', notes: ['B6'], gain: 0.08, release: 0.06 }] },
    done: { layers: [{ wave: 'bell', notes: ['C6', 'E6', 'G6', 'C7'], step: 0.09, gain: 0.3, release: 1.2 }], reverb: 0.45 },
    ask: { layers: [{ wave: 'bell', notes: ['E6', 'A6'], step: 0.12, gain: 0.26, release: 0.8 }], reverb: 0.35 },
    error: { layers: [{ wave: 'sine', notes: ['A3', 'F3'], step: 0.12, gain: 0.3, release: 0.4 }] },
    click: { layers: [{ wave: 'triangle', notes: ['A6'], gain: 0.07, release: 0.04 }] },
  },
}

const LOOK: ThemeSetArgs = {
  ...GROUND,
  sound: SOUND,
  style: {
    Heading: { color: '#e3ecfb', fontWeight: 'semibold' },
    UserMessage: {
      color: '#eef3fb',
      backgroundColor: '#1a2335',
      fill: {
        gradient: {
          stops: [
            { at: 0, color: '#3a4c72' },
            { at: 0.18, color: '#24304a' },
            { at: 0.6, color: '#1a2336' },
            { at: 1, color: '#18203a' },
          ],
          angle: 170,
        },
      },
      borderColor: '#ffffff33',
      borderWidth: 1,
      radius: 20,
      paddingX: 16,
      paddingY: 11,
      shadow: { x: 0, y: 10, blur: 28, color: '#00000073' },
    },
    ToolUse: { color: '#b9c8dd', backgroundColor: '#121a28', radius: 10, paddingX: 10, borderColor: '#ffffff14', borderWidth: 1 },
  },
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

// The sky's code is the commands Claude has run: credentials masked first, then
// cleaned down to plain characters, kept on this machine only (the plugin's store).
const COMMANDS_KEY = 'commands-v1'
let scene = buildScene([])

async function loadCommands($: EngineInterface): Promise<string[]> {
  const list = (await $.store.get(COMMANDS_KEY)) as string[] | undefined
  return Array.isArray(list) ? list : []
}

async function remember($: EngineInterface, command: string): Promise<void> {
  const masked = await $.session.redact(command.slice(0, 4000))
  const lines = masked
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 2)
    .slice(0, 6)
  if (lines.length === 0) return
  const list = [...(await loadCommands($)), ...lines].slice(-90)
  await $.store.set(COMMANDS_KEY, list)
  scene = buildScene(list)
  $.ui.invalidate('ui.render')
}

// Whether Claude is working, for the thinking lights around the message box.
let isThinking = false

const SOUNDS = new Set(['hop', 'land', 'grab', 'toss', 'bonk', 'heart', 'wave', 'dance', 'chute', 'rocket'])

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

// ---- hooks ----------------------------------------------------------------

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))
    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    // Try the whole look, then without sound, then without the message styles.
    let set
    try {
      set = await $.theme.set(LOOK)
    } catch (error) {
      $.ui.log(String(error))
      try {
        set = await $.theme.set({ ...LOOK, sound: undefined })
      } catch (again) {
        $.ui.log(String(again))
        set = await $.theme.set(GROUND)
      }
    }
    if (!set.isDrawn) {
      $.ui.status(set.reason)
    }


    scene = buildScene(await loadCommands($))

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

    // The overview opens on demand only: /overview.
    await $.command.register({ name: 'overview', description: 'Show the usage overview pane' })

    return next(e)
  })

  on('command.run', { command: 'overview' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Overview' })

    return { text: 'Overview opened.' }
  })

  // Each shell command Claude runs joins the code in the sky.
  on('tool.call', async ($, e, next) => {
    // Bash or PowerShell, whichever this machine's sessions have.
    const tool = e.tool as string
    const command = (e as { command?: unknown }).command
    if ((tool === 'Bash' || tool === 'PowerShell') && typeof command === 'string') {
      void remember($, command).catch(() => undefined)
    }

    return next(e)
  })

  // The thinking lights: on when the main conversation's turn starts, off when it ends.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && !isThinking) {
      isThinking = true
      $.ui.invalidate('ui.render')
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined && isThinking) {
      isThinking = false
      $.ui.invalidate('ui.render')
    }

    return next(e)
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

  // Clawd stands on the message box's top edge; clawd.tsx draws it and runs
  // its little world on the surface, so it answers the pointer with no round trip.
  on('ui.render', { component: 'BesidePrompt' }, ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.floatRows < 12 || e.props.floatColumns < 30) {
      return next(e)
    }
    const { Box, Client } = $.ui.resolve(e)
    // All the room the app gives a float: the full width of the chat pane, and a
    // strip above the message box (14 rows on Desktop). Blank parts pass the
    // pointer on, so the conversation stays usable.
    const columns = Math.min(e.props.floatColumns, 220)
    const rows = Math.min(e.props.floatRows, 90)

    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={0}>
          <Client key="clawd" module="./clawd.tsx" width={columns} height={rows} props={{ working: e.props.isWorking, columns, rows }} />
        </Box>
      </Box>
    )
  })

  // Clawd's sounds: it posts a name, the hooks module plays the file.
  on('ui.message', async ($, e, next) => {
    const data = e.data as { sfx?: string; then?: string } | null
    const name = data?.sfx
    if (e.module.endsWith('clawd.tsx') && name !== undefined && SOUNDS.has(name)) {
      void $.audio.play({ asset: `sounds/${name}.wav` }, { gain: 0.6 }).catch(() => undefined)
      const then = data?.then
      if (then !== undefined && SOUNDS.has(then)) {
        $.clock.after(110, () => void $.audio.play({ asset: `sounds/${then}.wav` }, { gain: 0.5 }).catch(() => undefined))
      }
      return {}
    }

    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== 'night-code') {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)

    return (
      <Shader module="./glow.ts" values={{ working: isThinking ? 1 : 0 }}>
        <Svg source={scene} alt="A night sky with drifting code, an aurora over snowy peaks and a moon" isInteractive />
      </Shader>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    await read($, rev) // redraw whenever the figures change
    const which = await read($, range)
    const view = await read($, tab)
    const now = await $.clock.now()
    const s = summarize(await load($), which, now)
    const hit = s.ci === 0 ? '—' : `${((s.cr / s.ci) * 100).toFixed(1)}%`
    const mainShare = s.t === 0 ? 0 : Math.round(((s.t - s.ta) / s.t) * 100)
    const tao = s.t / 7600 // the Tao Te Ching, roughly, in tokens
    const wide = (e.viewport?.columns ?? 80) >= 70
    const cardWidth = wide ? '31%' : '47%'

    // A card as the original has it: a small dim label over a large value.
    const card = (label: string, value: string, sub?: string) => (
      <Box key={label} flexDirection="column" borderStyle="round" paddingX="sm" paddingY="xs" width={cardWidth} flexGrow={1}>
        <Text dimColor size="caption" wrap="truncate-end">{label}</Text>
        <Text weight="semibold" size="heading" wrap="truncate-end">{value}</Text>
        {sub !== undefined && <Text dimColor size="caption" wrap="truncate-end">{sub}</Text>}
      </Box>
    )
    // A segmented control: the chosen one sits in a filled pill.
    const chip = <T extends string>(id: T, current: T, label: string, pick: () => unknown) =>
      id === current ? (
        <Box key={id} backgroundColor="#1d2638" paddingX="sm">
          <Text weight="semibold">{label}</Text>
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
          {rows.map(([model, t]) => {
            const share = s.t === 0 ? 0 : Math.round((t / s.t) * 100)
            return (
              <Box key={model} flexDirection="column">
                <Box justifyContent="space-between">
                  <Text>{prettyModel(model)}</Text>
                  <Text dimColor>{short(t)} · {share}%</Text>
                </Box>
                <Box backgroundColor="promptBorder" height={0.3}>
                  <Box backgroundColor="suggestion" width={`${share}%`} height={0.3} />
                </Box>
              </Box>
            )
          })}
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
              {limit.resetsAt !== undefined && <Text dimColor size="caption">Resets {new Date(limit.resetsAt).toLocaleString()}</Text>}
            </Box>
          ))}
        </Box>
      )
    } else {
      body = (
        <Box flexDirection="column" gap="sm">
          <Box flexDirection="row" flexWrap="wrap" gap="sm">
            {card('Sessions', String(s.s))}
            {card('Messages', String(s.m))}
            {card('Total tokens', short(s.t), s.t === 0 ? undefined : `Main ${mainShare}% · Agents ${100 - mainShare}%`)}
            {card('Active days', String(s.active))}
            {card('Cache Hit Rate', hit, 'Local only')}
            {card('Favorite model', s.favorite === undefined ? '—' : prettyModel(s.favorite))}
          </Box>
          <Text dimColor size="caption">
            {s.t === 0
              ? 'Counting starts now.'
              : `You've used ~${tao >= 10 ? Math.round(tao).toLocaleString() : tao.toFixed(1)}× the tokens in Tao Te Ching.`}
          </Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="sm">
        <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" rowGap="xs">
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
