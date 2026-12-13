
const EVENT_TIME_ZONE = "Asia/Kolkata";
const EVENT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const EVENT_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

// Convert a date string into a UTC date object.
const toDateKey = (dateString) => {
  return new Date(`${dateString}T00:00:00.000Z`);
};

// Validate date strings.
const isValidDateString = (dateString) => {
  if (!EVENT_DATE_PATTERN.test(dateString)) {
    return false;
  }

  const date = new Date(`${dateString}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === dateString;
};

// Get event date in YYYY-MM-DD format.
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

  return isValidDateString(dateString) ? dateString : null;
};

// Convert event date and time in India to a JavaScript Date.
const getEventStartInstant = (event) => {
  const dateString = getEventDateString(event?.eventDate);
  const eventTime = event?.eventTime;

  if (!dateString || !EVENT_TIME_PATTERN.test(eventTime || "")) {
    return null;
  }

  const [year, month, day] = dateString.split("-").map(Number);
  const [hour, minute] = eventTime.split(":").map(Number);

  // India Standard Time is UTC +05:30.
  const utcMilliseconds = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute
  ) - (5 * 60 + 30) * 60 * 1000;

  return new Date(utcMilliseconds);
};

// Get the current date and time in India.
const getKolkataDateAndTime = (now = new Date()) => {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: EVENT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(now);
  const values = {};

  parts.forEach(({ type, value }) => {
    values[type] = value;
  });

  const dateString = `${values.year}-${values.month}-${values.day}`;

  return {
    dateKey: toDateKey(dateString),
    time: `${values.hour}:${values.minute}`,
  };
};

// Get upcoming events using India date and time.
const getUpcomingEventFilter = (now = new Date()) => {
  const { dateKey, time } = getKolkataDateAndTime(now);

  return {
    $or: [
      { eventDate: { $gt: dateKey } },
      {
        eventDate: dateKey,
        eventTime: { $gt: time },
      },
    ],
  };
};

// Add calendar days without depending on Temporal.
const addCalendarDays = (date, days) => {
  const dateString =
    date instanceof Date
      ? date.toISOString().slice(0, 10)
      : String(date).slice(0, 10);

  if (!isValidDateString(dateString)) {
    throw new RangeError("Invalid date supplied to addCalendarDays");
  }

  const nextDate = new Date(`${dateString}T00:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + days);

  return nextDate;
};

// Check whether an event is still upcoming.
const isEventStartAfter = (event, now = new Date()) => {
  const eventStart = getEventStartInstant(event);

  return Boolean(
    eventStart && eventStart.getTime() > now.getTime()
  );
};

module.exports = {
  EVENT_TIME_ZONE,
  addCalendarDays,
  getEventStartInstant,
  getKolkataDateAndTime,
  getUpcomingEventFilter,
  isEventStartAfter,
};
