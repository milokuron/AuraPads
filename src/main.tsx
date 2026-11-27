import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary.tsx'
import { NovaTheme } from './components/NovaTheme.tsx'
import { diagnostics, enableDiagnostics } from './audio/diagnostics.ts'
import { audio } from './audio/engine.ts'
import packageInfo from '../package.json'
import '@astryxdesign/core/astryx.css'
import './styles.css'
import './festival-nova.css'

if (new URLSearchParams(location.search).get('diagnostico') === '1') {
  enableDiagnostics()
  Object.assign(window, { aurapadsDiagnostico: {
    start: diagnostics.start, stop: diagnostics.stop,
    report: () => ({ ...diagnostics.report(), version: packageInfo.version, audio: audio.diagnosticState(),
      browser: navigator.userAgent, auroraPaused: document.querySelector('.nova-sky')?.getAttribute('data-paused') }),
  } })
}

createRoot(document.getElementById('root')!).render(<NovaTheme><ErrorBoundary area="AuraPads"><App /></ErrorBoundary></NovaTheme>)
