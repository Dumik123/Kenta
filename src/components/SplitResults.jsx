import { useRef, useState } from 'react'
import { ArrowRight, Check, Link2, Receipt, Scale, Send } from 'lucide-react'
import { buildSettlementMessage, copyText, formatMoney } from '../utils/helpers'
import { inputClass } from './styles'
import { Avatar, Button, Card, CardHeader, EmptyState } from './ui'

const COPY_RESET_MS = 2000

export default function SplitResults({ result, getShareLink }) {
  const [copyState, setCopyState] = useState('idle') // idle | text | link | failed
  // Что не удалось скопировать автоматически — показываем, чтобы скопировали руками
  const [manualText, setManualText] = useState('')
  const timer = useRef(null)

  const copy = async (kind, text) => {
    clearTimeout(timer.current)
    const ok = await copyText(text)
    setCopyState(ok ? kind : 'failed')
    setManualText(ok ? '' : text)
    if (ok) timer.current = setTimeout(() => setCopyState('idle'), COPY_RESET_MS)
  }

  const indexOf = new Map(result.perMember.map((m, index) => [m.id, index]))

  if (result.expenseCount === 0) {
    return (
      <Card>
        <CardHeader icon={Scale} title="Кто кому должен" />
        <EmptyState
          icon={Receipt}
          title="Чеков пока нет"
          hint="Добавьте траты — здесь появится готовый расчёт долгов"
        />
      </Card>
    )
  }

  return (
    <Card className="lg:sticky lg:top-24">
      <CardHeader icon={Scale} title="Кто кому должен" subtitle={`Всего потрачено ${formatMoney(result.total)}`} />

      {/* Балансы участников */}
      <ul className="space-y-2">
        {result.perMember.map((m, index) => (
          <li
            key={m.id}
            className="flex animate-fade-up items-center gap-3 rounded-2xl border border-line bg-surface-2/60 p-3"
          >
            <Avatar name={m.name} seed={index} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{m.name}</p>
              <p className="truncate text-xs text-muted">
                Взнос {formatMoney(m.paid)} · доля {formatMoney(m.share)}
              </p>
            </div>
            <span
              className={`shrink-0 text-base font-bold tabular-nums ${
                m.balance > 0 ? 'text-accent-text' : m.balance < 0 ? 'text-danger' : 'text-muted'
              }`}
            >
              {formatMoney(m.balance, { sign: true })}
            </span>
          </li>
        ))}
      </ul>

      {/* Минимальный набор переводов */}
      <div className="mt-5 rounded-2xl border border-accent/30 bg-accent-soft/60 p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted">Переводы</h3>
        {result.isSettled ? (
          <p className="mt-3 text-lg font-semibold">🎉 Все в расчёте, никто никому не должен</p>
        ) : (
          <ul className="mt-2">
            {result.settlements.map((t, index) => (
              <li
                key={`${t.from}-${t.to}-${index}`}
                className="flex animate-fade-up items-center gap-2 py-2"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <Avatar name={t.fromName} seed={indexOf.get(t.from)} size="sm" />
                <span className="min-w-0 truncate font-semibold">{t.fromName}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted" />
                <Avatar name={t.toName} seed={indexOf.get(t.to)} size="sm" />
                <span className="min-w-0 truncate font-semibold">{t.toName}</span>
                <span className="ml-auto shrink-0 font-bold tabular-nums">{formatMoney(t.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Поделиться: ссылкой открывают сам расчёт, текстом — просто пересылают итоги */}
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Button onClick={() => copy('link', getShareLink())}>
          {copyState === 'link' ? (
            <>
              <Check className="h-5 w-5" /> Скопировано
            </>
          ) : (
            <>
              <Link2 className="h-5 w-5" /> Скопировать ссылку
            </>
          )}
        </Button>
        <Button variant="ghost" onClick={() => copy('text', buildSettlementMessage(result))}>
          {copyState === 'text' ? (
            <>
              <Check className="h-5 w-5" /> Скопировано
            </>
          ) : (
            <>
              <Send className="h-5 w-5" /> Текст для Telegram
            </>
          )}
        </Button>
      </div>
      {copyState === 'failed' ? (
        <div className="mt-3">
          <p className="mb-1.5 text-xs text-muted">Не удалось скопировать автоматически — скопируйте вручную:</p>
          <textarea
            readOnly
            autoFocus
            value={manualText}
            rows={manualText.includes('\n') ? 6 : 2}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="Текст для копирования"
            className={`${inputClass} resize-none text-xs leading-relaxed`}
          />
        </div>
      ) : (
        <p className="mt-2 text-center text-xs text-muted">
          По ссылке друг откроет этот же расчёт у себя — всё лежит в самой ссылке, без сервера
        </p>
      )}
    </Card>
  )
}
