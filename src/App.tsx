import { Routes, Route } from 'react-router'
import Dashboard from './pages/Dashboard'

function NotFound() {
  return (
    <div className="scanlines depth-bg flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="led led-crit" />
      <p className="font-mono text-sm uppercase tracking-[0.2em] text-foreground">
        404 · sector not found
      </p>
      <p className="max-w-[46ch] text-sm text-muted-foreground">
        This console only monitors one sector: cost intelligence. Head back to the telemetry view.
      </p>
      <a
        href="/"
        className="flex min-h-[44px] cursor-pointer items-center border border-live/50 bg-live/10 px-5 font-mono text-xs uppercase tracking-[0.14em] text-live transition-colors duration-150 hover:bg-live/20"
      >
        return to console
      </a>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
