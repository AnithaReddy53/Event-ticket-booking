const mongoose = require("mongoose");
const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/Event", () => ({
  findOneAndUpdate: jest.fn(),
  findById: jest.fn(),
  updateOne: jest.fn(),
}));

jest.mock("../models/Booking", () => ({
  create: jest.fn(),
  find: jest.fn(),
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
    Booking.create.mockImplementation(async ([booking]) => [
      { _id: bookingId, ...booking },
    ]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("POST /api/events/:id/book", () => {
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
          eventDate: { $gte: expect.any(Date) },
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
});
