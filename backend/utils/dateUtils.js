const EVENT_TIME_ZONE = "Asia/Kolkata";
const EVENT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EVENT_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const toDateKey = (plainDate) =>
  new Date(`${plainDate.toString()}T00:00:00.000Z`);

const getEventDateString = (eventDate) => {
  if (eventDate instanceof Date) {
    if (Number.isNaN(eventDate.getTime())) {
      return null;
    }
    return eventDate.toISOString().slice(0, 10);
  }

  if (typeof eventDate !== "string") {
    return null;
  }

  const dateString = eventDate.slice(0, 10);
  return EVENT_DATE_PATTERN.test(dateString) ? dateString : null;
};

const getEventStartInstant = (event) => {
  const dateString = getEventDateString(event?.eventDate);
  if (!dateString || !EVENT_TIME_PATTERN.test(event?.eventTime || "")) {
    return null;
  }

  try {
    const date = Temporal.PlainDate.from(dateString);
    const time = Temporal.PlainTime.from(event.eventTime);
    const instant = date
      .toZonedDateTime({ timeZone: EVENT_TIME_ZONE, plainTime: time })
      .toInstant();
    return new Date(Number(instant.epochMilliseconds));
  } catch (error) {
    if (error instanceof RangeError) {
      return null;
    }
    throw error;
  }
};

const getKolkataDateAndTime = (now = new Date()) => {
  const instant = Temporal.Instant.fromEpochMilliseconds(now.getTime());
  const localNow = instant.toZonedDateTimeISO(EVENT_TIME_ZONE);

  return {
    dateKey: toDateKey(localNow.toPlainDate()),
    time: localNow.toPlainTime().toString({ smallestUnit: "minute" }),
  };
};

const getUpcomingEventFilter = (now = new Date()) => {
  const { dateKey, time } = getKolkataDateAndTime(now);

  return {
    $or: [
      { eventDate: { $gt: dateKey } },
      { eventDate: dateKey, eventTime: { $gt: time } },
    ],
  };
};

const addCalendarDays = (date, days) => {
  const dateString =
    date instanceof Date ? date.toISOString().slice(0, 10) : String(date);
  const nextDate = Temporal.PlainDate.from(dateString).add({ days });
  return toDateKey(nextDate);
};

const isEventStartAfter = (event, now = new Date()) => {
  const eventStart = getEventStartInstant(event);
  return Boolean(eventStart && eventStart.getTime() > now.getTime());
};

module.exports = {
  EVENT_TIME_ZONE,
  addCalendarDays,
  getEventStartInstant,
  getKolkataDateAndTime,
  getUpcomingEventFilter,
  isEventStartAfter,
};
