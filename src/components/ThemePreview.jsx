import { expandColors } from '../utils/color'

/**
 * Мини-превью темы: фон, полоса второй поверхности и карточка с текстом и акцентной кнопкой.
 * Хватает четырёх основных цветов — остальное выведется.
 */
export default function ThemePreview({ theme, accent = null, size = 'sm', className = '' }) {
  const colors = expandColors(theme.colors)
  if (!colors) return null
  const large = size === 'lg'

  return (
    <div
      aria-hidden
      className={`overflow-hidden rounded-xl border ${large ? 'min-h-44' : ''} ${className}`}
      style={{ backgroundColor: colors.bg, borderColor: colors.line }}
    >
      <div className={large ? 'h-4' : 'h-3'} style={{ backgroundColor: colors.surface2 }} />
      <div className={large ? 'p-3' : 'p-2'}>
        <div
          className={`rounded-lg ${large ? 'space-y-2 p-4' : 'space-y-1.5 p-2.5'}`}
          style={{ backgroundColor: colors.surface }}
        >
          <div
            className={`${large ? 'h-3 w-3/4' : 'h-2 w-3/4'} rounded-full`}
            style={{ backgroundColor: colors.fg, opacity: 0.9 }}
          />
          <div
            className={`${large ? 'h-3 w-1/2' : 'h-2 w-1/2'} rounded-full`}
            style={{ backgroundColor: colors.fg, opacity: 0.4 }}
          />
          <div className={`flex items-center ${large ? 'mt-4 gap-3' : 'mt-2 gap-1.5'}`}>
            <div
              className={`${large ? 'h-9 w-28' : 'h-5 w-16'} rounded-md`}
              style={{ backgroundColor: accent ?? colors.accent }}
            />
            <div
              className={`${large ? 'h-3 w-14' : 'h-2 w-8'} rounded-full`}
              style={{ backgroundColor: colors.muted }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
