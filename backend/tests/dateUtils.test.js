const {
  getEventStartInstant,
  getKolkataDateAndTime,
  getUpcomingEventFilter,
  isEventStartAfter,
} = require("../utils/dateUtils");

describe("Asia/Kolkata event time utilities", () => {
  const now = new Date("2030-05-15T08:30:00.000Z");
  const todayKey = new Date("2030-05-15T00:00:00.000Z");

  test("converts an event's local date and time to its correct instant", () => {
    expect(
      getEventStartInstant({
        eventDate: todayKey,
        eventTime: "14:00",
      })
    ).toEqual(now);
  });

  test.each([
    ["a past date", "2030-05-14", "19:00", false],
    ["an earlier time today", "2030-05-15", "13:59", false],
    ["the exact start time", "2030-05-15", "14:00", false],
    ["a future time today", "2030-05-15", "14:01", true],
    ["a future date", "2030-05-16", "00:00", true],
  ])("returns eligibility for %s", (_description, date, time, expected) => {
    expect(
      isEventStartAfter(
        { eventDate: new Date(`${date}T00:00:00.000Z`), eventTime: time },
        now
      )
    ).toBe(expected);
  });

  test("uses the Kolkata calendar date and wall-clock time for the current instant", () => {
    expect(getKolkataDateAndTime(now)).toEqual({
      dateKey: todayKey,
      time: "14:00",
    });
  });

  test("builds an upcoming filter that excludes earlier events today", () => {
    expect(getUpcomingEventFilter(now)).toEqual({
      $or: [
        { eventDate: { $gt: todayKey } },
        { eventDate: todayKey, eventTime: { $gt: "14:00" } },
      ],
    });
  });
});
