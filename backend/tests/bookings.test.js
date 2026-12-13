const mongoose = require("mongoose");
const request = require("supertest");
const jwt = require("jsonwebtoken");
const { getEventStartInstant } = require("../utils/dateUtils");

jest.mock("../models/Event", () => ({
  findOneAndUpdate: jest.fn(),
  findById: jest.fn(),
  updateOne: jest.fn(),
}));

jest.mock("../models/Booking", () => ({
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  findOneAndUpdate: jest.fn(),
  updateOne: jest.fn(),
}));

jest.mock("../models/User", () => ({
  findById: jest.fn(),
}));

process.env.JWT_SECRET = "test-only-secret-for-booking-suite";

const app = require("../app");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const User = require("../models/User");

const customerId = "507f1f77bcf86cd799439011";
const adminId = "507f1f77bcf86cd799439012";
const eventId = "507f1f77bcf86cd799439013";
const bookingId = "507f1f77bcf86cd799439014";
const otherCustomerId = "507f1f77bcf86cd799439015";

const tokenFor = (id, role) =>
  jwt.sign({ sub: id, role }, process.env.JWT_SECRET);
const customerToken = tokenFor(customerId, "customer");
const adminToken = tokenFor(adminId, "admin");

const upcomingEvent = {
  _id: eventId,
  eventName: "Upcoming Concert",
  eventCode: "CONCERT-2030",
  venue: "City Arena",
  eventDate: new Date("2030-05-15T00:00:00.000Z"),
  eventTime: "19:00",
  ticketPrice: 500,
  totalSeats: 10,
  availableSeats: 10,
};

const confirmedBooking = {
  _id: bookingId,
  user: customerId,
  event: eventId,
  tickets: 2,
  ticketPriceAtBooking: 500,
  totalPrice: 1000,
  bookingDate: new Date("2030-01-01T00:00:00.000Z"),
  status: "confirmed",
};

const createSession = () => ({
  withTransaction: jest.fn(async (callback) => callback()),
  endSession: jest.fn().mockResolvedValue(undefined),
});

const createBookingQuery = (bookings) => {
  const query = {
    populate: jest.fn(),
    sort: jest.fn(),
  };
  query.populate.mockReturnValue(query);
  query.sort.mockResolvedValue(bookings);
  return query;
};

describe("ticket booking APIs", () => {
  let session;

  beforeEach(() => {
    jest.clearAllMocks();
    session = createSession();
    jest.spyOn(mongoose, "startSession").mockResolvedValue(session);
    jest.spyOn(console, "error").mockImplementation(() => {});

    User.findById.mockImplementation(async (id) => ({
      _id: id,
      role: id === adminId ? "admin" : "customer",
    }));
    Event.findOneAndUpdate.mockResolvedValue({
      ...upcomingEvent,
      availableSeats: 8,
    });
    Event.findById.mockResolvedValue(upcomingEvent);
    Booking.create.mockImplementation(async ([booking]) => [
      { _id: bookingId, ...booking },
    ]);
    Booking.findById.mockResolvedValue(confirmedBooking);
    Booking.findOneAndUpdate.mockResolvedValue({
      ...confirmedBooking,
      status: "cancelled",
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  test("interprets event time in Asia/Kolkata", () => {
    expect(
      getEventStartInstant({
        eventDate: new Date("2030-05-15T00:00:00.000Z"),
        eventTime: "19:00",
      })
    ).toEqual(new Date("2030-05-15T13:30:00.000Z"));
  });

  describe("POST /api/events/:id/book", () => {
    test.each([
      ["a past date", "2030-05-14", "19:00", 400],
      ["an earlier time today", "2030-05-15", "13:59", 400],
      ["the exact start time", "2030-05-15", "14:00", 400],
      ["a future time today", "2030-05-15", "14:01", 201],
    ])("handles booking for %s", async (_description, date, time, status) => {
      jest.useFakeTimers().setSystemTime(new Date("2030-05-15T08:30:00.000Z"));
      const event = {
        ...upcomingEvent,
        eventDate: new Date(`${date}T00:00:00.000Z`),
        eventTime: time,
      };
      Event.findById.mockResolvedValue(event);
      Event.findOneAndUpdate.mockImplementation(async (filter) => {
        const isFutureDate =
          event.eventDate.getTime() > new Date("2030-05-15T00:00:00.000Z").getTime();
        const isFutureTimeToday =
          event.eventDate.getTime() ===
            new Date("2030-05-15T00:00:00.000Z").getTime() &&
          event.eventTime > "14:00";

        expect(filter.$or).toEqual([
          { eventDate: { $gt: new Date("2030-05-15T00:00:00.000Z") } },
          {
            eventDate: new Date("2030-05-15T00:00:00.000Z"),
            eventTime: { $gt: "14:00" },
          },
        ]);

        if (isFutureDate || isFutureTimeToday) {
          return { ...event, availableSeats: 9 };
        }
        return null;
      });

      try {
        const response = await request(app)
          .post(`/api/events/${eventId}/book`)
          .set("Authorization", `Bearer ${customerToken}`)
          .send({ tickets: 1 });

        expect(response.status).toBe(status);
        if (status === 201) {
          expect(Booking.create).toHaveBeenCalledTimes(1);
        } else {
          expect(Booking.create).not.toHaveBeenCalled();
          expect(Event.updateOne).not.toHaveBeenCalled();
        }
      } finally {
        jest.useRealTimers();
      }
    });

    test("creates a booking, snapshots the price, and returns confirmation", async () => {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 2, totalPrice: 1 });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.booking).toMatchObject({
        _id: bookingId,
        user: customerId,
        event: eventId,
        tickets: 2,
        ticketPriceAtBooking: 500,
        totalPrice: 1000,
        status: "confirmed",
      });
      expect(response.body.booking.bookingDate).toBeTruthy();
      expect(Event.findOneAndUpdate).toHaveBeenCalledWith(
        {
          _id: eventId,
          availableSeats: { $gte: 2 },
          $or: [
            { eventDate: { $gt: expect.any(Date) } },
            { eventDate: expect.any(Date), eventTime: { $gt: expect.any(String) } },
          ],
        },
        { $inc: { availableSeats: -2 } },
        { new: true, session }
      );
      expect(Booking.create).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            user: customerId,
            event: eventId,
            tickets: 2,
            ticketPriceAtBooking: 500,
            totalPrice: 1000,
            status: "confirmed",
            bookingDate: expect.any(Date),
          }),
        ],
        { session }
      );
      expect(session.endSession).toHaveBeenCalledTimes(1);
    });

    test("requires authentication", async () => {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .send({ tickets: 1 });

      expect(response.status).toBe(401);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("allows customers but forbids admins from booking", async () => {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ tickets: 1 });

      expect(response.status).toBe(403);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("rejects an invalid event ID", async () => {
      const response = await request(app)
        .post("/api/events/not-an-id/book")
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 1 });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/event id/i);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("returns not found when the event does not exist", async () => {
      Event.findOneAndUpdate.mockResolvedValue(null);
      Event.findById.mockResolvedValue(null);

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 1 });

      expect(response.status).toBe(404);
      expect(Booking.create).not.toHaveBeenCalled();
    });

    test("rejects a missing ticket quantity", async () => {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({});

      expect(response.status).toBe(400);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test.each([0, -1, 1.5, "2"])(
      "rejects invalid ticket quantity %p",
      async (tickets) => {
        const response = await request(app)
          .post(`/api/events/${eventId}/book`)
          .set("Authorization", `Bearer ${customerToken}`)
          .send({ tickets });

        expect(response.status).toBe(400);
        expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
      }
    );

    test("rejects a request exceeding available seats", async () => {
      Event.findOneAndUpdate.mockResolvedValue(null);
      Event.findById.mockResolvedValue({ ...upcomingEvent, availableSeats: 1 });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/available seats/i);
      expect(Booking.create).not.toHaveBeenCalled();
    });

    test("rejects booking a sold-out event", async () => {
      Event.findOneAndUpdate.mockResolvedValue(null);
      Event.findById.mockResolvedValue({ ...upcomingEvent, availableSeats: 0 });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 1 });

      expect(response.status).toBe(409);
      expect(Booking.create).not.toHaveBeenCalled();
    });

    test("rejects booking an event whose date has passed", async () => {
      Event.findOneAndUpdate.mockResolvedValue(null);
      Event.findById.mockResolvedValue({
        ...upcomingEvent,
        eventDate: new Date("2020-05-15T00:00:00.000Z"),
      });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 1 });

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/past event/i);
      expect(Booking.create).not.toHaveBeenCalled();
    });

    test("leaves seats unchanged when booking creation fails in a transaction", async () => {
      let availableSeats = 10;
      Event.findOneAndUpdate.mockImplementation(async (filter, update) => {
        availableSeats += update.$inc.availableSeats;
        return { ...upcomingEvent, availableSeats };
      });
      session.withTransaction.mockImplementation(async (callback) => {
        const seatsBeforeTransaction = availableSeats;
        try {
          return await callback();
        } catch (error) {
          availableSeats = seatsBeforeTransaction;
          throw error;
        }
      });
      Booking.create.mockRejectedValue(new Error("Database write failed"));

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(500);
      expect(response.body.message).toMatch(/booking could not be completed/i);
      expect(availableSeats).toBe(10);
      expect(Event.updateOne).not.toHaveBeenCalled();
    });

    test("rolls seats back if booking creation fails without transaction support", async () => {
      let availableSeats = 10;
      session.withTransaction.mockRejectedValue({
        code: 20,
        message:
          "Transaction numbers are only allowed on a replica set member or mongos",
      });
      Event.findOneAndUpdate.mockImplementation(async (filter, update) => {
        availableSeats += update.$inc.availableSeats;
        return { ...upcomingEvent, availableSeats };
      });
      Event.updateOne.mockImplementation(async (filter, update) => {
        availableSeats += update.$inc.availableSeats;
        return { matchedCount: 1 };
      });
      Booking.create.mockRejectedValue(new Error("Database write failed"));

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(500);
      expect(response.body.message).toMatch(/booking could not be completed/i);
      expect(Event.updateOne).toHaveBeenCalledWith(
        { _id: eventId },
        { $inc: { availableSeats: 2 } }
      );
      expect(availableSeats).toBe(10);
    });

    test("completes booking through the fallback when transactions are unavailable", async () => {
      session.withTransaction.mockRejectedValue({
        code: 20,
        message:
          "Transaction numbers are only allowed on a replica set member or mongos",
      });

      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${customerToken}`)
        .send({ tickets: 2 });

      expect(response.status).toBe(201);
      expect(response.body.booking.totalPrice).toBe(1000);
      expect(Event.updateOne).not.toHaveBeenCalled();
    });

    test("does not oversell when concurrent requests compete for seats", async () => {
      let availableSeats = 3;
      Event.findOneAndUpdate.mockImplementation(async (filter, update) => {
        if (availableSeats < filter.availableSeats.$gte) {
          return null;
        }

        availableSeats += update.$inc.availableSeats;
        return { ...upcomingEvent, availableSeats };
      });
      Event.findById.mockImplementation(async () => ({
        ...upcomingEvent,
        availableSeats,
      }));
      mongoose.startSession.mockImplementation(async () => createSession());

      const responses = await Promise.all([
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set("Authorization", `Bearer ${customerToken}`)
          .send({ tickets: 2 }),
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set("Authorization", `Bearer ${customerToken}`)
          .send({ tickets: 2 }),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 409,
      ]);
      expect(availableSeats).toBe(1);
      expect(Booking.create).toHaveBeenCalledTimes(1);
    });
  });

  describe("GET /api/bookings/me", () => {
    test("returns only the authenticated customer's bookings with event details", async () => {
      const booking = {
        _id: bookingId,
        user: customerId,
        event: {
          _id: eventId,
          eventName: "Upcoming Concert",
          venue: "City Arena",
        },
        tickets: 2,
        ticketPriceAtBooking: 500,
        totalPrice: 1000,
        status: "confirmed",
      };
      const query = createBookingQuery([booking]);
      Booking.find.mockReturnValue(query);

      const response = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.bookings).toEqual([expect.objectContaining(booking)]);
      expect(Booking.find).toHaveBeenCalledWith({ user: customerId });
      expect(query.populate).toHaveBeenCalledWith(
        "event",
        "eventName eventCode venue eventDate eventTime ticketPrice availableSeats"
      );
      expect(query.sort).toHaveBeenCalledWith({ bookingDate: -1 });
    });

    test("returns an empty list when the customer has no bookings", async () => {
      Booking.find.mockReturnValue(createBookingQuery([]));

      const response = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.bookings).toEqual([]);
    });

    test("requires authentication and customer role", async () => {
      const unauthenticated = await request(app).get("/api/bookings/me");
      const adminResponse = await request(app)
        .get("/api/bookings/me")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(unauthenticated.status).toBe(401);
      expect(adminResponse.status).toBe(403);
      expect(Booking.find).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/bookings/:id/cancel", () => {
    test.each([
      ["before", "2030-05-15T08:29:59.999Z", 200],
      ["at", "2030-05-15T08:30:00.000Z", 409],
      ["after", "2030-05-15T08:30:00.001Z", 409],
    ])("enforces the cancellation cutoff %s the event start", async (_label, now, status) => {
      jest.spyOn(Date, "now").mockReturnValue(new Date(now).getTime());
      Event.findById.mockResolvedValue({
        ...upcomingEvent,
        eventDate: new Date("2030-05-15T00:00:00.000Z"),
        eventTime: "14:00",
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(status);
      if (status === 200) {
        expect(Event.findOneAndUpdate).toHaveBeenCalledTimes(1);
      } else {
        expect(Booking.findOneAndUpdate).not.toHaveBeenCalled();
        expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
      }
    });

    test("cancels the confirmed booking and restores its ticket quantity", async () => {
      Event.findOneAndUpdate.mockResolvedValue({
        ...upcomingEvent,
        availableSeats: 10,
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        success: true,
        message: "Booking cancelled successfully",
        booking: { _id: bookingId, status: "cancelled", tickets: 2 },
      });
      expect(Booking.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: bookingId, user: customerId, status: "confirmed" },
        { $set: { status: "cancelled" } },
        { new: true, session }
      );
      expect(Event.findOneAndUpdate).toHaveBeenCalledWith(
        {
          _id: eventId,
          $expr: {
            $lte: [
              { $add: ["$availableSeats", 2] },
              "$totalSeats",
            ],
          },
        },
        { $inc: { availableSeats: 2 } },
        { new: true, session }
      );
    });

    test("requires authentication", async () => {
      const response = await request(app).post(
        `/api/bookings/${bookingId}/cancel`
      );

      expect(response.status).toBe(401);
      expect(Booking.findById).not.toHaveBeenCalled();
    });

    test("rejects an invalid booking ID", async () => {
      const response = await request(app)
        .post("/api/bookings/not-an-id/cancel")
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toMatch(/booking id/i);
      expect(Booking.findById).not.toHaveBeenCalled();
    });

    test("returns not found for a missing booking", async () => {
      Booking.findById.mockResolvedValue(null);

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(404);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("forbids another customer from cancelling the booking", async () => {
      Booking.findById.mockResolvedValue({
        ...confirmedBooking,
        user: otherCustomerId,
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(403);
      expect(Booking.findOneAndUpdate).not.toHaveBeenCalled();
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("rejects a booking that is already cancelled", async () => {
      Booking.findById.mockResolvedValue({
        ...confirmedBooking,
        status: "cancelled",
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/already cancelled/i);
      expect(Event.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("rejects cancellation after the event has started", async () => {
      Event.findById.mockResolvedValue({
        ...upcomingEvent,
        eventDate: new Date("2020-05-15T00:00:00.000Z"),
        eventTime: "19:00",
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/event has already started/i);
      expect(Booking.findOneAndUpdate).not.toHaveBeenCalled();
    });

    test("does not restore seats beyond the event's total capacity", async () => {
      Event.findOneAndUpdate.mockResolvedValue(null);

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toMatch(/capacity/i);
      expect(Event.findOneAndUpdate).toHaveBeenCalled();
    });

    test("a repeated cancellation restores seats only once", async () => {
      let bookingStatus = "confirmed";
      let availableSeats = 8;
      Booking.findById.mockImplementation(async () => ({
        ...confirmedBooking,
        status: bookingStatus,
      }));
      Booking.findOneAndUpdate.mockImplementation(async () => {
        if (bookingStatus !== "confirmed") {
          return null;
        }
        bookingStatus = "cancelled";
        return { ...confirmedBooking, status: bookingStatus };
      });
      Event.findOneAndUpdate.mockImplementation(async (filter, update) => {
        availableSeats += update.$inc.availableSeats;
        return { ...upcomingEvent, availableSeats };
      });

      const firstResponse = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);
      const secondResponse = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(firstResponse.status).toBe(200);
      expect(secondResponse.status).toBe(409);
      expect(availableSeats).toBe(10);
      expect(Event.findOneAndUpdate).toHaveBeenCalledTimes(1);
    });

    test("concurrent cancellation requests restore seats at most once", async () => {
      let bookingStatus = "confirmed";
      let availableSeats = 8;
      Booking.findById.mockImplementation(async () => ({
        ...confirmedBooking,
        status: bookingStatus,
      }));
      Booking.findOneAndUpdate.mockImplementation(async () => {
        if (bookingStatus !== "confirmed") {
          return null;
        }
        bookingStatus = "cancelled";
        return { ...confirmedBooking, status: bookingStatus };
      });
      Event.findOneAndUpdate.mockImplementation(async (filter, update) => {
        availableSeats += update.$inc.availableSeats;
        return { ...upcomingEvent, availableSeats };
      });
      mongoose.startSession.mockImplementation(async () => createSession());

      const responses = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set("Authorization", `Bearer ${customerToken}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set("Authorization", `Bearer ${customerToken}`),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      expect(availableSeats).toBe(10);
      expect(Event.findOneAndUpdate).toHaveBeenCalledTimes(1);
    });

    test("rolls back cancellation status if seat restoration fails", async () => {
      session.withTransaction.mockRejectedValue({
        code: 20,
        message:
          "Transaction numbers are only allowed on a replica set member or mongos",
      });
      let bookingStatus = "confirmed";
      let availableSeats = 8;
      Booking.findById.mockImplementation(async () => ({
        ...confirmedBooking,
        status: bookingStatus,
      }));
      Booking.findOneAndUpdate.mockImplementation(async () => {
        bookingStatus = "cancelled";
        return { ...confirmedBooking, status: bookingStatus };
      });
      Event.findOneAndUpdate.mockRejectedValue(
        new Error("Seat update failed")
      );
      Booking.updateOne.mockImplementation(async () => {
        bookingStatus = "confirmed";
        return { matchedCount: 1 };
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(500);
      expect(bookingStatus).toBe("confirmed");
      expect(availableSeats).toBe(8);
      expect(Booking.updateOne).toHaveBeenCalledWith(
        { _id: bookingId, user: customerId, status: "cancelled" },
        { $set: { status: "confirmed" } }
      );
    });

    test("uses the compensating flow when transactions are unavailable", async () => {
      session.withTransaction.mockRejectedValue({
        code: 20,
        message:
          "Transaction numbers are only allowed on a replica set member or mongos",
      });
      Event.findOneAndUpdate.mockResolvedValue({
        ...upcomingEvent,
        availableSeats: 10,
      });

      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${customerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.booking.status).toBe("cancelled");
      expect(Booking.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: bookingId, user: customerId, status: "confirmed" },
        { $set: { status: "cancelled" } },
        { new: true }
      );
    });

    test("forbids admins from cancelling customer bookings", async () => {
      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(403);
      expect(Booking.findById).not.toHaveBeenCalled();
    });
  });
});
