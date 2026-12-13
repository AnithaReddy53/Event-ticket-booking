import { useEffect, useState } from 'react'
import { getEventStartTimestamp } from '../utils/eventTiming'

const MAX_TIMEOUT = 2147483647

export function useEventHasStarted(event) {
  const eventStart = getEventStartTimestamp(event)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    let timeoutId
    const updateTime = () => {
      const currentTime = Date.now()
      setNow(currentTime)
      const timeUntilStart = eventStart - currentTime
      if (timeUntilStart > 0) {
        timeoutId = window.setTimeout(
          updateTime,
          Math.min(timeUntilStart, MAX_TIMEOUT),
        )
      }
    }

    if (eventStart !== null) {
      updateTime()
    }

    const handleVisibilityChange = () => {
      if (!document.hidden && eventStart !== null) {
        window.clearTimeout(timeoutId)
        updateTime()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      window.clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [eventStart])

  return eventStart === null || eventStart <= now
}
