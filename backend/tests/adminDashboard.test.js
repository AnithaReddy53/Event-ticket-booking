const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/Booking", () => ({
  find: jest.fn(),
  countDocuments: jest.fn(),
  aggregate: jest.fn(),
}));

jest.mock("../models/Event", () => ({
  countDocuments: jest.fn(),
}));

jest.mock("../models/User", () => ({
  findById: jest.fn(),
  countDocuments: jest.fn(),
}));

process.env.JWT_SECRET = "test-only-secret-for-admin-dashboard-suite";

const app = require("../app");
const Booking = require("../models/Booking");
const Event = require("../models/Event");
const User = require("../models/User");

const adminId = "507f1f77bcf86cd799439011";
const customerId = "507f1f77bcf86cd799439012";
const eventId = "507f1f77bcf86cd799439013";
const bookingId = "507f1f77bcf86cd799439014";

const tokenFor = (id, role) =>
  jwt.sign({ sub: id, role }, process.env.JWT_SECRET);
const adminToken = tokenFor(adminId, "admin");
const customerToken = tokenFor(customerId, "customer");

const latestBooking = {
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

const createRecentBookingsQuery = (bookings) => {
  const query = {
    populate: jest.fn(),
    sort: jest.fn(),
    limit: jest.fn(),
  };
  query.populate.mockReturnValue(query);
  query.sort.mockReturnValue(query);
  query.limit.mockResolvedValue(bookings);
  return query;
};

describe("GET /api/admin/dashboard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockImplementation(async (id) => ({
      _id: id,
      role: id === adminId ? "admin" : "customer",
    }));
    Event.countDocuments.mockResolvedValue(12);
    Booking.countDocuments.mockImplementation(async (filter = {}) => {
      if (filter.status === "confirmed") return 7;
      if (filter.status === "cancelled") return 3;
      return 10;
    });
    User.countDocuments.mockResolvedValue(8);
    Booking.aggregate.mockResolvedValue([{ _id: null, totalRevenue: 5600 }]);
    Booking.find.mockReturnValue(createRecentBookingsQuery([latestBooking]));
  });

  test("returns database-backed statistics and the latest safe customer bookings to admins", async () => {
    const response = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      statistics: {
        totalEvents: 12,
        totalBookings: 10,
        totalCustomers: 8,
        confirmedBookings: 7,
        cancelledBookings: 3,
        confirmedBookingRevenue: 5600,
      },
      latestBookings: [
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
          totalPrice: 1600,
          status: "confirmed",
        },
      ],
    });
    expect(response.body.latestBookings[0].user).not.toHaveProperty("password");
    expect(response.body.latestBookings[0].user).not.toHaveProperty("role");
    expect(response.body.latestBookings[0].event).not.toHaveProperty("ticketPrice");
    expect(Event.countDocuments).toHaveBeenCalledWith({});
    expect(Booking.countDocuments).toHaveBeenCalledWith({});
    expect(Booking.countDocuments).toHaveBeenCalledWith({ status: "confirmed" });
    expect(Booking.countDocuments).toHaveBeenCalledWith({ status: "cancelled" });
    expect(User.countDocuments).toHaveBeenCalledWith({ role: "customer" });
    expect(Booking.aggregate).toHaveBeenCalledWith([
      { $match: { status: "confirmed" } },
      { $group: { _id: null, totalRevenue: { $sum: "$totalPrice" } } },
    ]);

    const query = Booking.find.mock.results[0].value;
    expect(Booking.find).toHaveBeenCalledWith({});
    expect(query.populate).toHaveBeenNthCalledWith(1, "user", "name email");
    expect(query.populate).toHaveBeenNthCalledWith(
      2,
      "event",
      "eventName eventCode venue eventDate"
    );
    expect(query.sort).toHaveBeenCalledWith({ bookingDate: -1 });
    expect(query.limit).toHaveBeenCalledWith(5);
  });

  test("requires authentication", async () => {
    const response = await request(app).get("/api/admin/dashboard");

    expect(response.status).toBe(401);
    expect(Event.countDocuments).not.toHaveBeenCalled();
    expect(Booking.find).not.toHaveBeenCalled();
  });

  test("forbids customers", async () => {
    const response = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${customerToken}`);

    expect(response.status).toBe(403);
    expect(Event.countDocuments).not.toHaveBeenCalled();
    expect(Booking.find).not.toHaveBeenCalled();
  });

  test("returns zero confirmed revenue and no latest bookings when there is no data", async () => {
    Event.countDocuments.mockResolvedValue(0);
    Booking.countDocuments.mockResolvedValue(0);
    User.countDocuments.mockResolvedValue(0);
    Booking.aggregate.mockResolvedValue([]);
    Booking.find.mockReturnValue(createRecentBookingsQuery([]));

    const response = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body.statistics).toMatchObject({
      totalEvents: 0,
      totalBookings: 0,
      totalCustomers: 0,
      confirmedBookings: 0,
      cancelledBookings: 0,
      confirmedBookingRevenue: 0,
    });
    expect(response.body.latestBookings).toEqual([]);
  });
});
