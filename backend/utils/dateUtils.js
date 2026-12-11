const EVENT_TIMEZONE_OFFSET_MINUTES = 330;

const getUtcStartOfToday = () => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
};

const getUtcEventStart = (event) => {
  const eventDate = new Date(event.eventDate);
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(event.eventTime);

  if (Number.isNaN(eventDate.getTime()) || !time) {
    return null;
  }

  return new Date(
    Date.UTC(
      eventDate.getUTCFullYear(),
      eventDate.getUTCMonth(),
      eventDate.getUTCDate(),
      Number(time[1]),
      Number(time[2])
    ) -
      EVENT_TIMEZONE_OFFSET_MINUTES * 60 * 1000
  );
};

module.exports = { getUtcStartOfToday, getUtcEventStart };
