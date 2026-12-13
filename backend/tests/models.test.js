const mongoose = require("mongoose");

describe("database models", () => {
  test("User rejects an invalid role", async () => {
    const User = require("../models/User");
    const user = new User({
      name: "Test Customer",
      email: "customer@example.com",
      password: "hashed-password",
      role: "owner",
    });

    await expect(user.validate()).rejects.toMatchObject({
      errors: {
        role: expect.any(Object),
      },
    });
  });

  test("Event defaults available seats and requires an event code", async () => {
    const Event = require("../models/Event");
    const event = new Event({
      eventName: "Test Conference",
      venue: "Convention Hall",
      category: "Conference",
      eventDate: new Date("2030-01-15"),
      eventTime: "10:00",
      ticketPrice: 500,
      totalSeats: 100,
    });

    await expect(event.validate()).rejects.toBeDefined();

    event.eventCode = "CONF-2030-001";
    await expect(event.validate()).resolves.toBeUndefined();
    expect(event.availableSeats).toBe(100);
  });

  test("Event declares exactly one unique eventCode index", () => {
    const Event = require("../models/Event");
    const uniqueEventCodeIndexes = Event.schema
      .indexes()
      .filter(
        ([fields, options]) => fields.eventCode === 1 && options.unique === true
      );

    expect(uniqueEventCodeIndexes).toHaveLength(1);
  });

  test("Booking stores the required references and ticket information", async () => {
    const Booking = require("../models/Booking");
    const booking = new Booking({
      user: new mongoose.Types.ObjectId(),
      event: new mongoose.Types.ObjectId(),
      tickets: 3,
      ticketPriceAtBooking: 500,
      totalPrice: 1500,
    });

    await expect(booking.validate()).resolves.toBeUndefined();
    expect(booking.status).toBe("confirmed");
  });
});
