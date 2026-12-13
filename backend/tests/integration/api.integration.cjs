const { randomBytes, randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const { after, before, beforeEach, describe, it } = require("node:test");
const request = require("supertest");

process.env.JWT_SECRET = randomBytes(32).toString("hex");

const app = require("../../app");
const Booking = require("../../models/Booking");
const Event = require("../../models/Event");
const User = require("../../models/User");
const {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
} = require("./mongoHarness");

const authHeader = (token) => ({ Authorization: `Bearer ${token}` });

const createCredentials = (role) => {
  const uniqueId = randomUUID();
  return {
    name: `Integration ${role}`,
    email: `${role}-${uniqueId}@example.test`,
    password: randomBytes(24).toString("base64url"),
  };
};

const registerCustomer = async () => {
  const credentials = createCredentials("customer");
  const registration = await request(app)
    .post("/api/auth/register")
    .send(credentials);
  assert.equal(registration.status, 201);

  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  assert.equal(login.status, 200);

  return {
    credentials,
    token: login.body.token,
    userId: login.body.user.id,
  };
};

const createAdminSession = async () => {
  const credentials = createCredentials("admin");
  const user = await User.create({
    ...credentials,
    password: await bcrypt.hash(credentials.password, 4),
    role: "admin",
  });
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  assert.equal(login.status, 200);

  return { token: login.body.token, userId: user._id.toString() };
};

const createEvent = async (adminToken, overrides = {}) => {
  const suffix = randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  const response = await request(app)
    .post("/api/events")
    .set(authHeader(adminToken))
    .send({
      eventCode: `IT-${suffix}`,
      eventName: `Integration Event ${suffix}`,
      venue: "Integration Venue",
      category: "Conference",
      eventDate: "2099-12-31",
      eventTime: "23:59",
      ticketPrice: 125,
      totalSeats: 10,
      ...overrides,
    });

  assert.equal(response.status, 201);
  return response.body.event;
};

const bookTickets = (eventId, customerToken, tickets = 1) =>
  request(app)
    .post(`/api/events/${eventId}/book`)
    .set(authHeader(customerToken))
    .send({ tickets });

describe("isolated MongoDB API integration", () => {
  before(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  after(async () => {
    try {
      await stopTestDatabase();
    } finally {
      delete process.env.JWT_SECRET;
    }
  });

  it("registers and logs in a customer using persisted user data", async () => {
    const credentials = createCredentials("customer");
    const registration = await request(app)
      .post("/api/auth/register")
      .send(credentials);

    assert.equal(registration.status, 201);
    assert.equal("password" in registration.body.user, false);
    assert.ok(await User.exists({ email: credentials.email }));

    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: credentials.email, password: credentials.password });

    assert.equal(login.status, 200);
    assert.equal(typeof login.body.token, "string");
    assert.equal(login.body.user.email, credentials.email);
    assert.equal("password" in login.body.user, false);
  });

  it("authenticates admins, rejects customer admin access, and creates/retrieves events", async () => {
    const customer = await registerCustomer();
    const denied = await request(app)
      .post("/api/events")
      .set(authHeader(customer.token))
      .send({ eventName: "Not authorized" });
    assert.equal(denied.status, 403);

    const admin = await createAdminSession();
    const event = await createEvent(admin.token);
    const retrieved = await request(app).get(`/api/events/${event._id}`);

    assert.equal(retrieved.status, 200);
    assert.equal(retrieved.body.event._id, event._id);
    assert.equal(retrieved.body.event.eventName, event.eventName);
    assert.equal(await Event.countDocuments({ _id: event._id }), 1);
  });

  it("books tickets and decrements the persisted seat count", async () => {
    const admin = await createAdminSession();
    const customer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 5 });

    const response = await bookTickets(event._id, customer.token, 2);
    assert.equal(response.status, 201);

    const persistedEvent = await Event.findById(event._id);
    const persistedBooking = await Booking.findById(response.body.booking._id);
    assert.equal(persistedEvent.availableSeats, 3);
    assert.ok(persistedBooking);
    assert.equal(persistedBooking.totalPrice, 250);
    assert.equal(persistedBooking.ticketPriceAtBooking, 125);
  });

  it("cancels a booking and restores persisted seats", async () => {
    const admin = await createAdminSession();
    const customer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 4 });
    const booked = await bookTickets(event._id, customer.token, 2);
    assert.equal(booked.status, 201);

    const cancelled = await request(app)
      .post(`/api/bookings/${booked.body.booking._id}/cancel`)
      .set(authHeader(customer.token));

    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.booking.status, "cancelled");
    assert.equal((await Event.findById(event._id)).availableSeats, 4);
    assert.equal(
      (await Booking.findById(booked.body.booking._id)).status,
      "cancelled"
    );
  });

  it("prevents customers from cancelling another customer's booking", async () => {
    const admin = await createAdminSession();
    const owner = await registerCustomer();
    const otherCustomer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 4 });
    const booked = await bookTickets(event._id, owner.token, 2);
    assert.equal(booked.status, 201);

    const rejected = await request(app)
      .post(`/api/bookings/${booked.body.booking._id}/cancel`)
      .set(authHeader(otherCustomer.token));

    assert.equal(rejected.status, 403);
    assert.equal((await Event.findById(event._id)).availableSeats, 2);
    assert.equal(
      (await Booking.findById(booked.body.booking._id)).status,
      "confirmed"
    );
  });

  it("rejects duplicate cancellation without restoring seats twice", async () => {
    const admin = await createAdminSession();
    const customer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 3 });
    const booked = await bookTickets(event._id, customer.token, 1);
    assert.equal(booked.status, 201);
    const url = `/api/bookings/${booked.body.booking._id}/cancel`;

    const first = await request(app).post(url).set(authHeader(customer.token));
    const duplicate = await request(app).post(url).set(authHeader(customer.token));

    assert.equal(first.status, 200);
    assert.equal(duplicate.status, 409);
    assert.equal((await Event.findById(event._id)).availableSeats, 3);
  });

  it("serializes concurrent cancellations and restores seats once", async () => {
    const admin = await createAdminSession();
    const customer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 2 });
    const booked = await bookTickets(event._id, customer.token, 2);
    assert.equal(booked.status, 201);
    const url = `/api/bookings/${booked.body.booking._id}/cancel`;

    const responses = await Promise.all([
      request(app).post(url).set(authHeader(customer.token)),
      request(app).post(url).set(authHeader(customer.token)),
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [200, 409]
    );
    assert.equal((await Event.findById(event._id)).availableSeats, 2);
    assert.equal(
      await Booking.countDocuments({
        _id: booked.body.booking._id,
        status: "cancelled",
      }),
      1
    );
  });

  it("prevents concurrent bookings from overselling available seats", async () => {
    const admin = await createAdminSession();
    const firstCustomer = await registerCustomer();
    const secondCustomer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 2 });

    const responses = await Promise.all([
      bookTickets(event._id, firstCustomer.token, 2),
      bookTickets(event._id, secondCustomer.token, 2),
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [201, 409]
    );
    assert.equal((await Event.findById(event._id)).availableSeats, 0);
    assert.equal(await Booking.countDocuments({ event: event._id }), 1);
  });

  it("rolls back the seat decrement when booking insertion fails in a transaction", async () => {
    const admin = await createAdminSession();
    const customer = await registerCustomer();
    const event = await createEvent(admin.token, { totalSeats: 3 });
    const originalCreate = Booking.create;
    Booking.create = async () => {
      throw new Error("Injected integration-test insert failure");
    };

    let response;
    try {
      response = await bookTickets(event._id, customer.token, 1);
    } finally {
      Booking.create = originalCreate;
    }

    assert.equal(response.status, 500);
    assert.equal((await Event.findById(event._id)).availableSeats, 3);
    assert.equal(await Booking.countDocuments({ event: event._id }), 0);
  });

  it("returns admin bookings with populated customer and event details", async () => {
    const admin = await createAdminSession();
    const customer = await registerCustomer();
    const event = await createEvent(admin.token);
    const booking = await bookTickets(event._id, customer.token, 1);
    assert.equal(booking.status, 201);

    const response = await request(app)
      .get("/api/admin/bookings")
      .set(authHeader(admin.token));

    assert.equal(response.status, 200);
    assert.equal(response.body.bookings.length, 1);
    assert.deepEqual(response.body.bookings[0].user, {
      name: customer.credentials.name,
      email: customer.credentials.email,
    });
    assert.equal(response.body.bookings[0].event.eventName, event.eventName);
    assert.equal(response.body.bookings[0].event.eventCode, event.eventCode);
    assert.equal(response.body.bookings[0].event.venue, event.venue);
  });

  it("reports dashboard statistics and the five most recent populated bookings", async () => {
    const admin = await createAdminSession();
    const firstCustomer = await registerCustomer();
    const secondCustomer = await registerCustomer();
    const firstEvent = await createEvent(admin.token, { ticketPrice: 100 });
    const secondEvent = await createEvent(admin.token, { ticketPrice: 200 });
    const customers = [firstCustomer, secondCustomer];
    const events = [firstEvent, secondEvent];
    const bookingFixtures = Array.from({ length: 6 }, (_, index) => {
      const status = [0, 2, 4, 5].includes(index) ? "confirmed" : "cancelled";
      const ticketPriceAtBooking = events[index % 2].ticketPrice;
      return {
        user: customers[index % 2].userId,
        event: events[index % 2]._id,
        tickets: 1,
        ticketPriceAtBooking,
        totalPrice: ticketPriceAtBooking,
        bookingDate: new Date(Date.UTC(2030, 0, index + 1)),
        status,
      };
    });
    const bookings = await Booking.create(bookingFixtures);

    const response = await request(app)
      .get("/api/admin/dashboard")
      .set(authHeader(admin.token));

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.statistics, {
      totalEvents: 2,
      totalBookings: 6,
      totalCustomers: 2,
      confirmedBookings: 4,
      cancelledBookings: 2,
      confirmedBookingRevenue: 500,
    });
    assert.equal(response.body.latestBookings.length, 5);
    assert.equal(
      response.body.latestBookings[0]._id,
      bookings[5]._id.toString()
    );
    assert.equal(
      response.body.latestBookings[0].user.name,
      secondCustomer.credentials.name
    );
    assert.equal(
      response.body.latestBookings[0].event.eventName,
      secondEvent.eventName
    );
  });
});
