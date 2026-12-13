const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/Booking", () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
}));

jest.mock("../models/User", () => ({
  findById: jest.fn(),
  find: jest.fn(),
}));

process.env.JWT_SECRET = "test-only-secret-for-admin-bookings-suite";

const app = require("../app");
const Booking = require("../models/Booking");
const User = require("../models/User");

const adminId = "507f1f77bcf86cd799439011";
const customerId = "507f1f77bcf86cd799439012";
const eventId = "507f1f77bcf86cd799439013";
const bookingId = "507f1f77bcf86cd799439014";

const tokenFor = (id, role) =>
  jwt.sign({ sub: id, role }, process.env.JWT_SECRET);
const adminToken = tokenFor(adminId, "admin");
const customerToken = tokenFor(customerId, "customer");

const populatedBooking = {
  _id: bookingId,
  user: {
    _id: customerId,
    name: "Jordan Customer",
    email: "jordan@example.com",
    password: "must-not-be-returned",
    role: "customer",
  },
  event: {
    _id: eventId,
    eventName: "Summer Concert",
    eventCode: "SUMMER-01",
    venue: "City Arena",
    eventDate: new Date("2030-07-14T00:00:00.000Z"),
    ticketPrice: 999,
  },
  tickets: 2,
  ticketPriceAtBooking: 800,
  totalPrice: 1600,
  bookingDate: new Date("2030-01-02T12:00:00.000Z"),
  status: "confirmed",
};

const createBookingQuery = (bookings) => {
  const query = {
    populate: jest.fn(),
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
  };
  query.populate.mockReturnValue(query);
  query.sort.mockReturnValue(query);
  query.skip.mockReturnValue(query);
  query.limit.mockResolvedValue(bookings);
  return query;
};

describe("GET /api/admin/bookings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockImplementation(async (id) => ({
      _id: id,
      role: id === adminId ? "admin" : "customer",
    }));
    Booking.find.mockReturnValue(createBookingQuery([populatedBooking]));
    Booking.countDocuments.mockResolvedValue(1);
  });

  test("allows admins to view all bookings with safe populated customer and event details", async () => {
    const response = await request(app)
      .get("/api/admin/bookings")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      bookings: [
        {
          _id: bookingId,
          user: {
            name: "Jordan Customer",
            email: "jordan@example.com",
          },
          event: {
            eventName: "Summer Concert",
            eventCode: "SUMMER-01",
            venue: "City Arena",
            eventDate: "2030-07-14T00:00:00.000Z",
          },
          tickets: 2,
          ticketPriceAtBooking: 800,
          totalPrice: 1600,
          status: "confirmed",
        },
      ],
      pagination: {
        page: 1,
        limit: 10,
        totalBookings: 1,
        totalPages: 1,
      },
    });
    expect(response.body.bookings[0].user).not.toHaveProperty("password");
    expect(response.body.bookings[0].user).not.toHaveProperty("role");
    expect(response.body.bookings[0].event).not.toHaveProperty("ticketPrice");
    expect(Booking.find).toHaveBeenCalledWith({});

    const query = Booking.find.mock.results[0].value;
    expect(query.populate).toHaveBeenNthCalledWith(1, "user", "name email");
    expect(query.populate).toHaveBeenNthCalledWith(
      2,
      "event",
      "eventName eventCode venue eventDate"
    );
    expect(query.sort).toHaveBeenCalledWith({ bookingDate: -1 });
  });

  test("rejects requests without authentication", async () => {
    const response = await request(app).get("/api/admin/bookings");

    expect(response.status).toBe(401);
    expect(Booking.find).not.toHaveBeenCalled();
  });

  test("forbids customers from accessing all bookings", async () => {
    const response = await request(app)
      .get("/api/admin/bookings")
      .set("Authorization", `Bearer ${customerToken}`);

    expect(response.status).toBe(403);
    expect(Booking.find).not.toHaveBeenCalled();
  });

  test("returns an empty result with pagination when no bookings exist", async () => {
    Booking.find.mockReturnValue(createBookingQuery([]));
    Booking.countDocuments.mockResolvedValue(0);

    const response = await request(app)
      .get("/api/admin/bookings")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toEqual([]);
    expect(response.body.pagination).toMatchObject({
      totalBookings: 0,
      totalPages: 0,
    });
  });

  test("applies pagination and reports total pages", async () => {
    Booking.find.mockReturnValue(createBookingQuery([populatedBooking]));
    Booking.countDocuments.mockResolvedValue(21);

    const response = await request(app)
      .get("/api/admin/bookings?page=2&limit=5")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(Booking.find.mock.results[0].value.skip).toHaveBeenCalledWith(5);
    expect(Booking.find.mock.results[0].value.limit).toHaveBeenCalledWith(5);
    expect(response.body.pagination).toMatchObject({
      page: 2,
      limit: 5,
      totalBookings: 21,
      totalPages: 5,
    });
  });

  test("filters by customer name or email, event, and status", async () => {
    const customerQuery = { select: jest.fn() };
    customerQuery.select.mockResolvedValue([{ _id: customerId }]);
    User.find.mockReturnValue(customerQuery);

    const response = await request(app)
      .get(
        `/api/admin/bookings?search=Jordan%20%28VIP%29&eventId=${eventId}&status=confirmed`
      )
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(User.find).toHaveBeenCalledWith({
      role: "customer",
      $or: [
        { name: { $regex: "Jordan \\(VIP\\)", $options: "i" } },
        { email: { $regex: "Jordan \\(VIP\\)", $options: "i" } },
      ],
    });
    expect(customerQuery.select).toHaveBeenCalledWith("_id");
    expect(Booking.find).toHaveBeenCalledWith({
      user: { $in: [customerId] },
      event: eventId,
      status: "confirmed",
    });
  });

  test.each([
    ["status=unknown", /status/i],
    ["eventId=not-an-id", /event/i],
    ["page=0", /pagination/i],
    ["unsupported=value", /unsupported/i],
  ])("rejects invalid filters: %s", async (query, expectedMessage) => {
    const response = await request(app)
      .get(`/api/admin/bookings?${query}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(expectedMessage);
    expect(Booking.find).not.toHaveBeenCalled();
  });
});
