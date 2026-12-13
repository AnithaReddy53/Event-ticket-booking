const mongoose = require("mongoose");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const User = require("../models/User");
const {
  getEventStartInstant,
  getUpcomingEventFilter,
} = require("../utils/dateUtils");
const { runMongoTransaction } = require("../utils/mongoTransactions");

const createBookingError = (statusCode, message, cause) => {
  const error = Object.assign(new Error(message), { statusCode });
  if (cause) {
    error.cause = cause;
  }
  return error;
};

const validateId = (id, resourceName) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createBookingError(400, `A valid ${resourceName} ID is required`);
  }
};

const validateBookingRequest = (eventId, tickets) => {
  validateId(eventId, "event");
  if (!Number.isSafeInteger(tickets) || tickets < 1) {
    throw createBookingError(400, "Tickets must be a positive whole number");
  }
};

const reserveSeats = async (eventId, tickets, session) => {
  const now = new Date();
  const filter = {
    _id: eventId,
    availableSeats: { $gte: tickets },
    ...getUpcomingEventFilter(now),
  };
  const options = { new: true };
  if (session) {
    options.session = session;
  }

  const event = await Event.findOneAndUpdate(
    filter,
    { $inc: { availableSeats: -tickets } },
    options
  );

  if (event) {
    return event;
  }

  const currentEvent = session
    ? await Event.findById(eventId, null, { session })
    : await Event.findById(eventId);

  if (!currentEvent) {
    throw createBookingError(404, "Event not found");
  }
  const eventStart = getEventStartInstant(currentEvent);
  if (!eventStart) {
    throw createBookingError(500, "The event has an invalid date or time");
  }
  if (eventStart.getTime() <= now.getTime()) {
    throw createBookingError(400, "Past events cannot be booked");
  }

  throw createBookingError(409, "Not enough available seats for this booking");
};

const createBookingRecord = (userId, event, tickets) => ({
  user: userId,
  event: event._id,
  tickets,
  ticketPriceAtBooking: event.ticketPrice,
  totalPrice: event.ticketPrice * tickets,
  bookingDate: new Date(),
  status: "confirmed",
});

const runBookingWithCompensation = async (eventId, userId, tickets) => {
  const event = await reserveSeats(eventId, tickets);

  try {
    const [booking] = await Booking.create([
      createBookingRecord(userId, event, tickets),
    ]);
    return booking;
  } catch (bookingError) {
    try {
      const rollback = await Event.updateOne(
        { _id: eventId },
        { $inc: { availableSeats: tickets } }
      );
      if (!rollback || rollback.matchedCount !== 1) {
        throw new Error("Could not find the event while restoring reserved seats");
      }
    } catch (rollbackError) {
      throw createBookingError(
        500,
        "Booking failed and reserved seats could not be restored",
        { bookingError, rollbackError }
      );
    }

    throw createBookingError(
      500,
      "Booking could not be completed; reserved seats were restored",
      bookingError
    );
  }
};

const bookTickets = async (eventId, userId, tickets) => {
  validateBookingRequest(eventId, tickets);

  try {
    const result = await runMongoTransaction(async (session) => {
      const event = await reserveSeats(eventId, tickets, session);
      const [booking] = await Booking.create(
        [createBookingRecord(userId, event, tickets)],
        { session }
      );
      return booking;
    });
    if (result.supported) {
      return result.result;
    }

    return await runBookingWithCompensation(eventId, userId, tickets);
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createBookingError(
      500,
      "Booking could not be completed; no seats were reserved",
      error
    );
  }
};

const getCustomerBookings = async (userId) =>
  Booking.find({ user: userId })
    .populate(
      "event",
      "eventName eventCode venue eventDate eventTime ticketPrice availableSeats"
    )
    .sort({ bookingDate: -1 });

const ADMIN_BOOKING_QUERY_FIELDS = new Set([
  "page",
  "limit",
  "search",
  "eventId",
  "status",
]);
const MAX_ADMIN_BOOKING_PAGE_SIZE = 100;

const parseAdminBookingPaginationValue = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw createBookingError(400, "Pagination values must be positive integers");
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw createBookingError(400, "Pagination values must be positive integers");
  }

  return parsed;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const toAdminBookingDto = (booking) => ({
  _id: booking._id.toString(),
  user: booking.user
    ? {
        name: booking.user.name,
        email: booking.user.email,
      }
    : null,
  event: booking.event
    ? {
        eventName: booking.event.eventName,
        eventCode: booking.event.eventCode,
        venue: booking.event.venue,
        eventDate: booking.event.eventDate,
      }
    : null,
  tickets: booking.tickets,
  ticketPriceAtBooking: booking.ticketPriceAtBooking,
  totalPrice: booking.totalPrice,
  bookingDate: booking.bookingDate,
  status: booking.status,
});

const getAllBookings = async (query) => {
  const unsupportedField = Object.keys(query).find(
    (field) => !ADMIN_BOOKING_QUERY_FIELDS.has(field)
  );
  if (unsupportedField) {
    throw createBookingError(
      400,
      `Unsupported booking filter: ${unsupportedField}`
    );
  }

  const page = parseAdminBookingPaginationValue(query.page, 1);
  const limit = parseAdminBookingPaginationValue(query.limit, 10);
  if (limit > MAX_ADMIN_BOOKING_PAGE_SIZE) {
    throw createBookingError(
      400,
      `Page size cannot exceed ${MAX_ADMIN_BOOKING_PAGE_SIZE} bookings`
    );
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw createBookingError(400, "Requested page is too large");
  }

  const filter = {};
  if (query.search !== undefined) {
    if (typeof query.search !== "string" || query.search.length > 100) {
      throw createBookingError(
        400,
        "Customer search must be a string of at most 100 characters"
      );
    }

    const search = query.search.trim();
    if (search) {
      const expression = {
        $regex: escapeRegex(search),
        $options: "i",
      };
      const customers = await User.find({
        role: "customer",
        $or: [{ name: expression }, { email: expression }],
      }).select("_id");

      filter.user = { $in: customers.map((customer) => customer._id) };
    }
  }

  if (query.eventId !== undefined) {
    if (
      typeof query.eventId !== "string" ||
      !mongoose.isValidObjectId(query.eventId)
    ) {
      throw createBookingError(400, "A valid event ID is required");
    }
    filter.event = query.eventId;
  }

  if (query.status !== undefined) {
    if (
      typeof query.status !== "string" ||
      !["confirmed", "cancelled"].includes(query.status)
    ) {
      throw createBookingError(
        400,
        "Status must be either confirmed or cancelled"
      );
    }
    filter.status = query.status;
  }

  const [bookings, totalBookings] = await Promise.all([
    Booking.find(filter)
      .populate("user", "name email")
      .populate("event", "eventName eventCode venue eventDate")
      .sort({ bookingDate: -1 })
      .skip(skip)
      .limit(limit),
    Booking.countDocuments(filter),
  ]);

  return {
    bookings: bookings.map(toAdminBookingDto),
    pagination: {
      page,
      limit,
      totalBookings,
      totalPages: Math.ceil(totalBookings / limit),
    },
  };
};

const getAdminDashboard = async () => {
  const [
    totalEvents,
    totalBookings,
    totalCustomers,
    confirmedBookings,
    cancelledBookings,
    revenueResults,
    latestBookings,
  ] = await Promise.all([
    Event.countDocuments({}),
    Booking.countDocuments({}),
    User.countDocuments({ role: "customer" }),
    Booking.countDocuments({ status: "confirmed" }),
    Booking.countDocuments({ status: "cancelled" }),
    Booking.aggregate([
      { $match: { status: "confirmed" } },
      { $group: { _id: null, totalRevenue: { $sum: "$totalPrice" } } },
    ]),
    Booking.find({})
      .populate("user", "name email")
      .populate("event", "eventName eventCode venue eventDate")
      .sort({ bookingDate: -1 })
      .limit(5),
  ]);

  return {
    statistics: {
      totalEvents,
      totalBookings,
      totalCustomers,
      confirmedBookings,
      cancelledBookings,
      confirmedBookingRevenue: revenueResults[0]?.totalRevenue ?? 0,
    },
    latestBookings: latestBookings.map(toAdminBookingDto),
  };
};

const loadCancellableBooking = async (bookingId, userId, session) => {
  const booking = session
    ? await Booking.findById(bookingId, null, { session })
    : await Booking.findById(bookingId);

  if (!booking) {
    throw createBookingError(404, "Booking not found");
  }
  if (String(booking.user?._id || booking.user) !== String(userId)) {
    throw createBookingError(403, "You can only cancel your own bookings");
  }
  if (booking.status !== "confirmed") {
    throw createBookingError(409, "Booking is already cancelled");
  }

  const eventId = booking.event?._id || booking.event;
  const event = session
    ? await Event.findById(eventId, null, { session })
    : await Event.findById(eventId);

  if (!event) {
    throw createBookingError(404, "The booked event no longer exists");
  }

  const eventStart = getEventStartInstant(event);
  if (!eventStart) {
    throw createBookingError(500, "The event has an invalid date or time");
  }
  if (eventStart.getTime() <= Date.now()) {
    throw createBookingError(409, "The event has already started");
  }

  return { booking, event };
};

const restoreEventSeats = async (eventId, tickets, session) => {
  const filter = {
    _id: eventId,
    $expr: {
      $lte: [{ $add: ["$availableSeats", tickets] }, "$totalSeats"],
    },
  };
  const options = { new: true };
  if (session) {
    options.session = session;
  }

  return Event.findOneAndUpdate(
    filter,
    { $inc: { availableSeats: tickets } },
    options
  );
};

const cancelWithinTransaction = async (bookingId, userId, session) => {
  const { booking, event } = await loadCancellableBooking(
    bookingId,
    userId,
    session
  );

  const cancelledBooking = await Booking.findOneAndUpdate(
    { _id: bookingId, user: userId, status: "confirmed" },
    { $set: { status: "cancelled" } },
    { new: true, session }
  );
  if (!cancelledBooking) {
    throw createBookingError(409, "Booking is no longer confirmed");
  }

  const restoredEvent = await restoreEventSeats(
    event._id,
    booking.tickets,
    session
  );
  if (!restoredEvent) {
    throw createBookingError(
      409,
      "Restoring these tickets would exceed the event's total capacity"
    );
  }

  return cancelledBooking;
};

const rollbackCancellation = async (bookingId, userId) => {
  const rollback = await Booking.updateOne(
    { _id: bookingId, user: userId, status: "cancelled" },
    { $set: { status: "confirmed" } }
  );

  if (!rollback || rollback.matchedCount !== 1) {
    throw new Error("Could not restore the booking's confirmed status");
  }
};

const cancelWithCompensation = async (bookingId, userId) => {
  const { booking, event } = await loadCancellableBooking(bookingId, userId);
  const cancelledBooking = await Booking.findOneAndUpdate(
    { _id: bookingId, user: userId, status: "confirmed" },
    { $set: { status: "cancelled" } },
    { new: true }
  );
  if (!cancelledBooking) {
    throw createBookingError(409, "Booking is no longer confirmed");
  }

  try {
    const restoredEvent = await restoreEventSeats(event._id, booking.tickets);
    if (!restoredEvent) {
      throw createBookingError(
        409,
        "Restoring these tickets would exceed the event's total capacity"
      );
    }
    return cancelledBooking;
  } catch (restorationError) {
    try {
      await rollbackCancellation(bookingId, userId);
    } catch (rollbackError) {
      throw createBookingError(
        500,
        "Cancellation failed and the booking status could not be restored",
        { restorationError, rollbackError }
      );
    }

    if (restorationError.statusCode) {
      throw restorationError;
    }
    throw createBookingError(
      500,
      "Cancellation could not be completed; the booking remains confirmed",
      restorationError
    );
  }
};

const cancelBooking = async (bookingId, userId) => {
  validateId(bookingId, "booking");

  try {
    const result = await runMongoTransaction((session) =>
      cancelWithinTransaction(bookingId, userId, session)
    );
    if (result.supported) {
      return result.result;
    }
    return await cancelWithCompensation(bookingId, userId);
  } catch (error) {
    if (error.statusCode) {
      throw error;
    }
    throw createBookingError(
      500,
      "Cancellation could not be completed; no changes were committed",
      error
    );
  }
};

module.exports = {
  bookTickets,
  getCustomerBookings,
  getAllBookings,
  getAdminDashboard,
  cancelBooking,
};
