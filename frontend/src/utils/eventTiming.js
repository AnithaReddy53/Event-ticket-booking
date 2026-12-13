const EVENT_TIME_ZONE = 'Asia/Kolkata'
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export const getKolkataDateAndTime = (instant = new Date()) => {
  const localNow = Temporal.Instant.fromEpochMilliseconds(instant.getTime())
    .toZonedDateTimeISO(EVENT_TIME_ZONE)

  return {
    date: localNow.toPlainDate().toString(),
    time: localNow.toPlainTime().toString({ smallestUnit: 'minute' }),
  }
}

export const getEventStartTimestamp = (event) => {
  const dateValue = event?.eventDate
  const date = dateValue instanceof Date
    ? dateValue.toISOString().slice(0, 10)
    : String(dateValue || '').slice(0, 10)
  const time = event?.eventTime

  if (!DATE_PATTERN.test(date) || typeof time !== 'string' || !TIME_PATTERN.test(time)) {
    return null
  }

  try {
    const instant = Temporal.PlainDate.from(date)
      .toZonedDateTime({
        timeZone: EVENT_TIME_ZONE,
        plainTime: Temporal.PlainTime.from(time),
      })
      .toInstant()

    return Number(instant.epochMilliseconds)
  } catch (error) {
    if (error instanceof RangeError) {
      return null
    }
    throw error
  }
}
