const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/Event", () => ({
  create: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findByIdAndDelete: jest.fn(),
}));

jest.mock("../models/Booking", () => ({
  exists: jest.fn(),
}));

jest.mock("../models/User", () => ({
  findById: jest.fn(),
}));

process.env.JWT_SECRET = "test-only-secret-for-event-suite";

const app = require("../app");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const User = require("../models/User");

const adminId = "507f1f77bcf86cd799439011";
const customerId = "507f1f77bcf86cd799439012";
const eventId = "507f1f77bcf86cd799439013";

const createToken = (id, role) =>
  jwt.sign({ sub: id, role }, process.env.JWT_SECRET);

const adminToken = createToken(adminId, "admin");
const customerToken = createToken(customerId, "customer");

const eventInput = {
  eventCode: "CONF-2030-001",
  eventName: "Future Conference",
  venue: "Convention Hall",
  category: "Conference",
  eventDate: "2030-01-15",
  eventTime: "10:30",
  ticketPrice: 500,
  totalSeats: 100,
};

const existingEvent = {
  _id: eventId,
  ...eventInput,
  eventDate: new Date("2030-01-15T00:00:00.000Z"),
  availableSeats: 70,
};

const createFindQuery = (rows) => {
  const query = {
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
  };
  query.sort.mockReturnValue(query);
  query.skip.mockReturnValue(query);
  query.limit.mockResolvedValue(rows);
  return query;
};

describe("event management APIs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockImplementation(async (id) => ({
      _id: id,
      role: id === adminId ? "admin" : "customer",
    }));
  });

  describe("POST /api/events", () => {
    test("allows an admin to create an event with all seats available", async () => {
      Event.create.mockImplementation(async (event) => ({
        _id: eventId,
        ...event,
      }));

      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(eventInput);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.event.availableSeats).toBe(100);
      expect(Event.create).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: "CONF-2030-001",
          totalSeats: 100,
          availableSeats: 100,
        })
      );
    });

    test("rejects a request without authentication", async () => {
      const response = await request(app).post("/api/events").send(eventInput);

      expect(response.status).toBe(401);
      expect(Event.create).not.toHaveBeenCalled();
    });

    test("forbids a customer from creating an event", async () => {
      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${customerToken}`)
        .send(eventInput);

      expect(response.status).toBe(403);
      expect(Event.create).not.toHaveBeenCalled();
    });

    test("rejects missing required fields", async () => {
      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ eventName: "Incomplete Event" });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/required/i);
      expect(Event.create).not.toHaveBeenCalled();
    });

    test.each([
      [{ category: "Festival" }, /category/i],
      [{ eventDate: "not-a-date" }, /event date/i],
      [{ eventTime: "25:90" }, /event time/i],
      [{ ticketPrice: "500" }, /ticket price/i],
      [{ ticketPrice: -1 }, /ticket price/i],
      [{ totalSeats: 1.5 }, /total seats/i],
    ])("rejects invalid event input %#", async (changes, message) => {
      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...eventInput, ...changes });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(message);
      expect(Event.create).not.toHaveBeenCalled();
    });

    test.each([
      ["a past date", "2030-05-14", "23:59"],
      ["an earlier time today", "2030-05-15", "13:59"],
      ["the exact start time", "2030-05-15", "14:00"],
    ])("rejects event starts at or before now for %s", async (_label, eventDate, eventTime) => {
      Event.create.mockImplementation(async (event) => ({
        _id: eventId,
        ...event,
      }));
      const clock = jest
        .spyOn(Date, "now")
        .mockReturnValue(new Date("2030-05-15T08:30:00.000Z").getTime());

      try {
        const response = await request(app)
          .post("/api/events")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ ...eventInput, eventDate, eventTime });

        expect(response.status).toBe(400);
        expect(response.body.message).toMatch(/future/i);
        expect(Event.create).not.toHaveBeenCalled();
      } finally {
        clock.mockRestore();
      }
    });

    test("allows an event later today in Asia/Kolkata", async () => {
      Event.create.mockImplementation(async (event) => ({
        _id: eventId,
        ...event,
      }));
      const clock = jest
        .spyOn(Date, "now")
        .mockReturnValue(new Date("2030-05-15T08:30:00.000Z").getTime());

      try {
        const response = await request(app)
          .post("/api/events")
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            ...eventInput,
            eventDate: "2030-05-15",
            eventTime: "14:01",
          });

        expect(response.status).toBe(201);
        expect(Event.create).toHaveBeenCalled();
      } finally {
        clock.mockRestore();
      }
    });

    test("rejects an inconsistent available seat count on creation", async () => {
      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ ...eventInput, availableSeats: 99 });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/availableSeats/i);
      expect(Event.create).not.toHaveBeenCalled();
    });

    test("rejects duplicate event codes", async () => {
      Event.create.mockRejectedValue({
        code: 11000,
        keyPattern: { eventCode: 1 },
      });

      const response = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(eventInput);

      expect(response.status).toBe(409);
      expect(response.body.message).toBe("An event with this event code already exists");
    });
  });

  describe("GET /api/events", () => {
    test("returns paginated events and filters out past dates", async () => {
      const query = createFindQuery([existingEvent]);
      Event.find.mockReturnValue(query);
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get("/api/events?page=1&limit=5");

      expect(response.status).toBe(200);
      expect(response.body.events).toHaveLength(1);
      expect(response.body.pagination).toMatchObject({
        page: 1,
        limit: 5,
        totalEvents: 1,
      });
      expect(Event.find).toHaveBeenCalledTimes(1);
      expect(Event.find.mock.calls[0][0].eventDate.$gte).toBeInstanceOf(Date);
      expect(query.sort).toHaveBeenCalledWith({ eventDate: 1, eventTime: 1 });
      expect(query.skip).toHaveBeenCalledWith(0);
      expect(query.limit).toHaveBeenCalledWith(5);
    });

    test("excludes events that have already started today", async () => {
      Event.find.mockReturnValue(createFindQuery([]));
      Event.countDocuments.mockResolvedValue(0);

      jest.useFakeTimers().setSystemTime(new Date("2030-05-15T08:30:00.000Z"));
      try {
        const response = await request(app).get("/api/events");

        expect(response.status).toBe(200);
        expect(Event.find.mock.calls[0][0].$or).toEqual([
          { eventDate: { $gt: new Date("2030-05-15T00:00:00.000Z") } },
          {
            eventDate: new Date("2030-05-15T00:00:00.000Z"),
            eventTime: { $gt: "14:00" },
          },
        ]);
      } finally {
        jest.useRealTimers();
      }
    });

    test("rejects invalid pagination values", async () => {
      const response = await request(app).get("/api/events?page=0&limit=abc");

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/pagination/i);
    });
  });

  describe("GET /api/events/search", () => {
    test("searches event names with a case-insensitive partial match", async () => {
      const query = createFindQuery([existingEvent]);
      Event.find.mockReturnValue(query);
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get(
        "/api/events/search?eventName=conference"
      );

      expect(response.status).toBe(200);
      expect(response.body.events).toHaveLength(1);
      const filter = Event.find.mock.calls[0][0];
      expect(filter.eventName).toEqual({ $regex: "conference", $options: "i" });
      expect(filter.eventDate.$gte).toBeInstanceOf(Date);
    });

    test("escapes regular expression characters in the event name", async () => {
      Event.find.mockReturnValue(createFindQuery([]));
      Event.countDocuments.mockResolvedValue(0);

      const response = await request(app).get(
        "/api/events/search?eventName=Jazz%20(2028)"
      );

      expect(response.status).toBe(200);
      expect(Event.find.mock.calls[0][0].eventName.$regex).toBe(
        "Jazz \\(2028\\)"
      );
    });

    test("filters venues by a case-insensitive partial match", async () => {
      Event.find.mockReturnValue(createFindQuery([existingEvent]));
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get(
        "/api/events/search?venue=convention"
      );

      expect(response.status).toBe(200);
      expect(Event.find.mock.calls[0][0].venue).toEqual({
        $regex: "convention",
        $options: "i",
      });
    });

    test("filters by event category", async () => {
      Event.find.mockReturnValue(createFindQuery([existingEvent]));
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get(
        "/api/events/search?category=Conference"
      );

      expect(response.status).toBe(200);
      expect(Event.find.mock.calls[0][0].category).toBe("Conference");
    });

    test("filters inclusively by date range", async () => {
      Event.find.mockReturnValue(createFindQuery([existingEvent]));
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get(
        "/api/events/search?startDate=2030-01-01&endDate=2030-01-31"
      );

      expect(response.status).toBe(200);
      const dateFilter = Event.find.mock.calls[0][0].eventDate;
      expect(dateFilter.$gte).toEqual(new Date("2030-01-01T00:00:00.000Z"));
      expect(dateFilter.$lt).toEqual(new Date("2030-02-01T00:00:00.000Z"));
    });

    test("filters by minimum and maximum ticket price", async () => {
      Event.find.mockReturnValue(createFindQuery([existingEvent]));
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get(
        "/api/events/search?minPrice=100&maxPrice=750"
      );

      expect(response.status).toBe(200);
      expect(Event.find.mock.calls[0][0].ticketPrice).toEqual({
        $gte: 100,
        $lte: 750,
      });
    });

    test("combines name, venue, category, date, and price filters", async () => {
      Event.find.mockReturnValue(createFindQuery([existingEvent]));
      Event.countDocuments.mockResolvedValue(1);

      const response = await request(app).get(
        "/api/events/search?eventName=conference&venue=hall&category=Conference&startDate=2030-01-01&endDate=2030-01-31&minPrice=100&maxPrice=750"
      );

      expect(response.status).toBe(200);
      expect(Event.find.mock.calls[0][0]).toMatchObject({
        eventName: { $regex: "conference", $options: "i" },
        venue: { $regex: "hall", $options: "i" },
        category: "Conference",
        ticketPrice: { $gte: 100, $lte: 750 },
      });
    });

    test("returns an empty result when no events match", async () => {
      Event.find.mockReturnValue(createFindQuery([]));
      Event.countDocuments.mockResolvedValue(0);

      const response = await request(app).get(
        "/api/events/search?eventName=no-such-event"
      );

      expect(response.status).toBe(200);
      expect(response.body.events).toEqual([]);
      expect(response.body.pagination.totalEvents).toBe(0);
    });

    test.each([
      ["startDate=2030-02-30", /startDate/i],
      ["startDate=2030-02-01&endDate=2030-01-31", /startDate.*endDate/i],
      ["minPrice=-1", /minPrice/i],
      ["minPrice=500&maxPrice=100", /minPrice.*maxPrice/i],
      ["category=%24ne", /category/i],
      ["unexpected=value", /unsupported/i],
    ])("rejects invalid search parameters: %s", async (queryString, message) => {
      const response = await request(app).get(
        `/api/events/search?${queryString}`
      );

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(message);
      expect(Event.find).not.toHaveBeenCalled();
    });

    test("uses the Asia/Kolkata date and time for the upcoming cutoff", async () => {
      Event.find.mockReturnValue(createFindQuery([]));
      Event.countDocuments.mockResolvedValue(0);

      jest.useFakeTimers().setSystemTime(new Date("2030-05-15T08:30:00.000Z"));
      try {
        const response = await request(app).get("/api/events/search");

        expect(response.status).toBe(200);
        expect(Event.find.mock.calls[0][0]).toMatchObject({
          eventDate: { $gte: new Date("2030-05-15T00:00:00.000Z") },
          $or: [
            { eventDate: { $gt: new Date("2030-05-15T00:00:00.000Z") } },
            {
              eventDate: new Date("2030-05-15T00:00:00.000Z"),
              eventTime: { $gt: "14:00" },
            },
          ],
        });
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("GET /api/events/:id", () => {
    test("returns event details", async () => {
      Event.findById.mockResolvedValue(existingEvent);

      const response = await request(app).get(`/api/events/${eventId}`);

      expect(response.status).toBe(200);
      expect(response.body.event.eventCode).toBe(eventInput.eventCode);
    });

    test("rejects an invalid event ID", async () => {
      const response = await request(app).get("/api/events/not-an-id");

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/id/i);
      expect(Event.findById).not.toHaveBeenCalled();
    });

    test("returns not found for a valid ID without an event", async () => {
      Event.findById.mockResolvedValue(null);

      const response = await request(app).get(`/api/events/${eventId}`);

      expect(response.status).toBe(404);
    });
  });

  describe("PUT /api/events/:id", () => {
    test("allows admins to update details and recalculates seats safely", async () => {
      Event.findById.mockResolvedValue(existingEvent);
      Event.findOneAndUpdate.mockResolvedValue({
        ...existingEvent,
        totalSeats: 120,
        availableSeats: 90,
      });

      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 120, eventName: "Updated Conference" });

      expect(response.status).toBe(200);
      expect(Event.findOneAndUpdate).toHaveBeenCalledWith(
        {
          _id: eventId,
          totalSeats: 100,
          availableSeats: 70,
        },
        {
          $set: {
            totalSeats: 120,
            eventName: "Updated Conference",
            availableSeats: 90,
          },
        },
        { new: true, runValidators: true }
      );
    });

    test("rejects reducing capacity below already-sold tickets", async () => {
      Event.findById.mockResolvedValue(existingEvent);

      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 29 });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/sold tickets/i);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("rejects capacity changes if seats changed concurrently", async () => {
      Event.findById.mockResolvedValue(existingEvent);
      Event.findOneAndUpdate.mockResolvedValue(null);

      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ totalSeats: 120 });

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/changed during this update/i);
    });

    test("rejects customer edits", async () => {
      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ eventName: "Unauthorized Update" });

      expect(response.status).toBe(403);
      expect(Event.findById).not.toHaveBeenCalled();
    });

    test("rejects duplicate event codes on update", async () => {
      Event.findById.mockResolvedValue(existingEvent);
      Event.findOneAndUpdate.mockRejectedValue({
        code: 11000,
        keyPattern: { eventCode: 1 },
      });

      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ eventCode: "CONF-2030-002" });

      expect(response.status).toBe(409);
    });

    test("does not allow clients to set available seats directly", async () => {
      const response = await request(app)
        .put(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ availableSeats: 200 });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/availableSeats/i);
    });
  });

  describe("DELETE /api/events/:id", () => {
    test("prevents deleting an event with confirmed bookings", async () => {
      Booking.exists.mockResolvedValue({ _id: "booking-id" });

      const response = await request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/confirmed bookings/i);
      expect(Event.findByIdAndDelete).not.toHaveBeenCalled();
    });

    test("allows an admin to delete an event without confirmed bookings", async () => {
      Booking.exists.mockResolvedValue(null);
      Event.findByIdAndDelete.mockResolvedValue(existingEvent);

      const response = await request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.message).toBe("Event deleted successfully");
    });
  });

  describe("POST /api/events/:id/add-seats", () => {
    test("adds the requested seats to total and available capacity", async () => {
      Event.findOneAndUpdate.mockResolvedValue({
        ...existingEvent,
        totalSeats: 150,
        availableSeats: 120,
      });

      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(response.status).toBe(200);
      expect(Event.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: eventId },
        { $inc: { totalSeats: 50, availableSeats: 50 } },
        { new: true, runValidators: true }
      );
    });

    test.each([0, -1, 1.5, "50"])("rejects invalid seat quantity %p", async (seats) => {
      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats });

      expect(response.status).toBe(400);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("rejects customers from adding seats", async () => {
      const response = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ seats: 50 });

      expect(response.status).toBe(403);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });
  });
});
