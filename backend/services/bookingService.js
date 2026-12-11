const mongoose = require("mongoose");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const { getUtcStartOfToday } = require("../utils/dateUtils");

const createBookingError = (statusCode, message, cause) => {
  const error = Object.assign(new Error(message), { statusCode });
  if (cause) {
    error.cause = cause;
  }
  return error;
};

const isTransactionUnavailable = (error) =>
  (error.code === 20 &&
    /transaction numbers are only allowed/i.test(error.message || "")) ||
  /transactions are not supported by this deployment/i.test(
    error.message || ""
  );

const validateBookingRequest = (eventId, tickets) => {
  if (!mongoose.isValidObjectId(eventId)) {
    throw createBookingError(400, "A valid event ID is required");
  }
  if (!Number.isSafeInteger(tickets) || tickets < 1) {
    throw createBookingError(400, "Tickets must be a positive whole number");
  }
};

const reserveSeats = async (eventId, tickets, session) => {
  const filter = {
    _id: eventId,
    availableSeats: { $gte: tickets },
    eventDate: { $gte: getUtcStartOfToday() },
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
  if (new Date(currentEvent.eventDate) < getUtcStartOfToday()) {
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

const runTransactionalBooking = async (eventId, userId, tickets) => {
  let session;
  try {
    session = await mongoose.startSession();
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      return { supported: false };
    }
    throw error;
  }

  let booking;
  let transactionUnavailable = false;
  try {
    await session.withTransaction(async () => {
      const event = await reserveSeats(eventId, tickets, session);
      const [createdBooking] = await Booking.create(
        [createBookingRecord(userId, event, tickets)],
        { session }
      );
      booking = createdBooking;
    });
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      transactionUnavailable = true;
    } else {
      throw error;
    }
  } finally {
    await session.endSession();
  }

  return transactionUnavailable
    ? { supported: false }
    : { supported: true, booking };
};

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
    const result = await runTransactionalBooking(eventId, userId, tickets);
    if (result.supported) {
      return result.booking;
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

module.exports = { bookTickets, getCustomerBookings };
