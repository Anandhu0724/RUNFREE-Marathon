'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, MapPin } from 'lucide-react'
import { CONFIG } from '@/lib/run-free-config'

const target = new Date(CONFIG.COUNTDOWN_TARGET).getTime()
const eventDayEnd = new Date('2027-01-13T00:00:00+05:30').getTime()

type CountdownParts = { days: number; hours: number; minutes: number; seconds: number }

function getRemaining(now: number): CountdownParts {
  const totalSeconds = Math.max(0, Math.floor((target - now) / 1000))
  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  }
}

function twoDigits(value: number) {
  return String(value).padStart(2, '0')
}

export default function RunFreeCountdown() {
  const [now, setNow] = useState<number | null>(null)
  const [minuteAnnouncement, setMinuteAnnouncement] = useState('')

  useEffect(() => {
    let lastAnnouncedMinute = -1
    const update = () => {
      const current = Date.now()
      setNow(current)
      const currentMinute = Math.floor(current / 60000)
      if (currentMinute !== lastAnnouncedMinute) {
        lastAnnouncedMinute = currentMinute
        const remaining = getRemaining(current)
        setMinuteAnnouncement(`${remaining.days} days, ${remaining.hours} hours, ${remaining.minutes} minutes, and ${remaining.seconds} seconds until RUN FREE flag-off.`)
      }
    }
    update()
    const interval = window.setInterval(update, 1000)
    return () => window.clearInterval(interval)
  }, [])

  const remaining = getRemaining(now ?? target)
  const eventDayOver = now !== null && now >= eventDayEnd

  return (
    <div className="hero-event-block">
      <div className="hero-event-details">
        <p><CalendarDays aria-hidden="true" /><strong>12 JANUARY 2027</strong></p>
        <p className="hero-venue"><MapPin aria-hidden="true" /><span><strong>KUTTIKKANAM TOWN → MBCCET COLLEGE</strong><small>Peermade, Idukki</small></span></p>
      </div>
      {eventDayOver ? <p className="countdown-state">Thank you for running</p> : now !== null && now >= target ? <p className="countdown-state">It&apos;s run time!</p> : now === null ? (
        <div className="countdown-loading" aria-hidden="true" />
      ) : (
        <>
          <div className="countdown-tiles" role="timer" aria-label="Countdown to RUN FREE flag-off">
            {([['DAYS', remaining.days], ['HRS', remaining.hours], ['MIN', remaining.minutes], ['SEC', remaining.seconds]] as const).map(([label, value]) => (
              <div className={`countdown-tile ${label === 'DAYS' && value > 99 ? 'countdown-tile-wide' : ''}`} key={label}>
                <span key={value} className="countdown-number">{label === 'DAYS' ? String(value).padStart(2, '0') : twoDigits(value)}</span>
                <span className="countdown-label">{label}</span>
              </div>
            ))}
            <span className="visually-hidden" aria-live="polite" aria-atomic="true">{minuteAnnouncement}</span>
          </div>
          <p className="countdown-caption">Until flag-off · 2:30 PM</p>
        </>
      )}
    </div>
  )
}