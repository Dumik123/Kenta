import { inputClass } from './styles'

/** Текст, который не удалось скопировать в буфер автоматически — показываем выделенным, чтобы скопировали руками */
export default function CopyFallback({ text }) {
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-xs text-muted">Не удалось скопировать автоматически — скопируйте вручную:</p>
      <textarea
        readOnly
        autoFocus
        value={text}
        rows={text.includes('\n') ? 6 : 2}
        onFocus={(event) => event.currentTarget.select()}
        aria-label="Текст для копирования"
        className={`${inputClass} resize-none text-xs leading-relaxed`}
      />
    </div>
  )
}
