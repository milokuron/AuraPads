import { Component, type ErrorInfo, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{
  children: ReactNode
  area: string
  exit?: () => void
}, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[AuraPads] Error en ${this.props.area}`, error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <section className="surface settings-card" role="alert">
      <h2>No se pudo mostrar {this.props.area}</h2>
      <p className="hint">Vuelve a intentar abrir esta vista. Si falla la carga de un archivo de la aplicación, recarga la página.</p>
      <div className="toolbar">
        <button className="btn primary" onClick={() => this.setState({ failed: false })}>Reintentar</button>
        {this.props.exit && <button className="btn secondary" onClick={this.props.exit}>Volver a la biblioteca</button>}
        <button className="btn secondary" onClick={() => window.location.reload()}>Recargar página</button>
      </div>
    </section>
  }
}
