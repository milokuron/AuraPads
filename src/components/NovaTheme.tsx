import type { ReactNode } from 'react'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import spanish from '@astryxdesign/core/locales/es-ES.generated.js'
import { defineTheme, Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral'

const messages = { 'es-ES': spanish }
const nova = defineTheme({
  name: 'festival-nova',
  extends: neutralTheme,
  tokens: {
    '--color-accent': '#ff9fe1', '--color-on-accent': '#311326', '--color-accent-muted': '#47223e',
    '--color-background-body': '#140c20', '--color-background-surface': '#211729', '--color-background-card': '#25182f',
    '--color-background-popover': '#301d39', '--color-background-muted': '#281a33',
    '--color-border': '#674866', '--color-border-emphasized': '#9b6c95', '--color-text-primary': '#fff3fc',
    '--color-text-secondary': '#d4bcd7', '--color-text-error': '#ffc0d0', '--focus-outline-color': '#ffd6f1',
    '--font-family-body': '"Segoe UI", system-ui, sans-serif', '--font-family-heading': '"Segoe UI", system-ui, sans-serif',
  },
})

export function NovaTheme({ children }: { children: ReactNode }) {
  return <Theme theme={nova} mode="dark"><InternationalizationProvider locale="es-ES" messages={messages}>
    {children}
  </InternationalizationProvider></Theme>
}
