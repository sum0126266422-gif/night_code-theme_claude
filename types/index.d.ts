export type Range = 'all' | '30d' | '7d'
export type Tab = 'overview' | 'models' | 'quotas'

declare module 'claude-code' {
  interface PluginState {
    'night-code': { range: Range; rev: number; tab: Tab }
  }
}
