import { Component } from 'react'
import { RotateCcw } from 'lucide-react'

/** Граница ошибок: сбой в одном блоке не гасит всё приложение */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    console.error('SquadHub: ошибка в интерфейсе', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="rounded-3xl border border-danger/40 bg-surface/90 p-8 text-center">
        <p className="text-xl font-bold">Этот блок не смог отобразиться</p>
        <p className="mt-2 text-sm text-muted">Остальная часть приложения работает. Попробуйте открыть блок заново.</p>
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="mt-5 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface-2 px-5 text-base font-semibold transition-colors hover:border-muted active:scale-[0.97]"
        >
          <RotateCcw className="h-5 w-5" /> Перезапустить блок
        </button>
      </div>
    )
  }
}
