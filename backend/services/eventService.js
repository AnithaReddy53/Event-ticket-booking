const mongoose = require("mongoose");
const Event = require("../models/Event");
const Booking = require("../models/Booking");
const {
  addCalendarDays,
  getEventStartInstant,
  getKolkataDateAndTime,
  getUpcomingEventFilter,
} = require("../utils/dateUtils");

const CATEGORIES = ["Concert", "Conference", "Sports", "Theatre"];
const CREATE_FIELDS = [
  "eventCode",
  "eventName",
  "venue",
  "category",
  "eventDate",
  "eventTime",
  "ticketPrice",
  "totalSeats",
];
const MAX_PAGE_SIZE = 100;
const SEARCH_QUERY_FIELDS = new Set([
  "eventName",
  "venue",
  "category",
  "startDate",
  "endDate",
  "minPrice",
  "maxPrice",
  "page",
  "limit",
]);

const createEventError = (statusCode, message) =>
  Object.assign(new Error(message), { statusCode });

const isDuplicateEventCode = (error) =>
  error.code === 11000 &&
  (!error.keyPattern || Boolean(error.keyPattern.eventCode)) &&
  (!error.keyValue || Boolean(error.keyValue.eventCode));

const validateEventFields = (input, { partial = false } = {}) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw createEventError(400, "A valid event object is required");
  }

  if (Object.prototype.hasOwnProperty.call(input, "availableSeats")) {
    if (partial) {
      throw createEventError(
        400,
        "availableSeats is managed by the system and cannot be updated directly"
      );
    }

    if (
      !Number.isSafeInteger(input.availableSeats) ||
      input.availableSeats < 0 ||
      (Number.isSafeInteger(input.totalSeats) &&
        input.availableSeats !== input.totalSeats)
    ) {
      throw createEventError(
        400,
        "availableSeats must equal totalSeats when creating an event"
      );
    }
  }

  const allowedFields = new Set([...CREATE_FIELDS, "availableSeats"]);
  const unknownFields = Object.keys(input).filter(
    (field) => !allowedFields.has(field)
  );
  if (unknownFields.length > 0) {
    throw createEventError(400, `Unsupported event field: ${unknownFields[0]}`);
  }

  if (!partial) {
    const missingFields = CREATE_FIELDS.filter(
      (field) =>
        !Object.prototype.hasOwnProperty.call(input, field) ||
        input[field] === null ||
        input[field] === undefined ||
        input[field] === ""
    );
    if (missingFields.length > 0) {
      throw createEventError(
        400,
        `Required event fields are missing: ${missingFields.join(", ")}`
      );
    }
  } else if (Object.keys(input).length === 0) {
    throw createEventError(400, "At least one event field must be provided");
  }

  const fields = {};

  if (input.eventCode !== undefined) {
    if (typeof input.eventCode !== "string" || !input.eventCode.trim()) {
      throw createEventError(400, "Event code must be a non-empty string");
    }
    fields.eventCode = input.eventCode.trim().toUpperCase();
  }

  if (input.eventName !== undefined) {
    if (
      typeof input.eventName !== "string" ||
      !input.eventName.trim() ||
      input.eventName.trim().length > 150
    ) {
      throw createEventError(
        400,
        "Event name must be a non-empty string of at most 150 characters"
      );
    }
    fields.eventName = input.eventName.trim();
  }

  if (input.venue !== undefined) {
    if (
      typeof input.venue !== "string" ||
      !input.venue.trim() ||
      input.venue.trim().length > 200
    ) {
      throw createEventError(
        400,
        "Venue must be a non-empty string of at most 200 characters"
      );
    }
    fields.venue = input.venue.trim();
  }

  if (input.category !== undefined) {
    if (!CATEGORIES.includes(input.category)) {
      throw createEventError(
        400,
        `Category must be one of: ${CATEGORIES.join(", ")}`
      );
    }
    fields.category = input.category;
  }

  if (input.eventDate !== undefined) {
    if (
      typeof input.eventDate !== "string" ||
      Number.isNaN(Date.parse(input.eventDate))
    ) {
      throw createEventError(400, "Event date must be a valid date string");
    }
    fields.eventDate = new Date(input.eventDate);
  }

  if (input.eventTime !== undefined) {
    if (
      typeof input.eventTime !== "string" ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.eventTime)
    ) {
      throw createEventError(400, "Event time must use the 24-hour HH:mm format");
    }
    fields.eventTime = input.eventTime;
  }

  if (input.ticketPrice !== undefined) {
    if (!Number.isFinite(input.ticketPrice) || input.ticketPrice < 0) {
      throw createEventError(400, "Ticket price must be a non-negative number");
    }
    fields.ticketPrice = input.ticketPrice;
  }

  if (input.totalSeats !== undefined) {
    if (!Number.isSafeInteger(input.totalSeats) || input.totalSeats < 1) {
      throw createEventError(400, "Total seats must be a positive whole number");
    }
    fields.totalSeats = input.totalSeats;
  }

  return fields;
};

const validateEventId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw createEventError(400, "A valid event ID is required");
  }
};

const createEvent = async (input) => {
  const fields = validateEventFields(input);
  const eventStart = getEventStartInstant(fields);
  if (!eventStart) {
    throw createEventError(400, "Event date and time must be valid");
  }
  if (eventStart.getTime() <= Date.now()) {
    throw createEventError(400, "Event date and time must be in the future");
  }
  fields.availableSeats = fields.totalSeats;

  try {
    return await Event.create(fields);
  } catch (error) {
    if (isDuplicateEventCode(error)) {
      throw createEventError(
        409,
        "An event with this event code already exists"
      );
    }
    throw error;
  }
};

const parsePaginationValue = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw createEventError(400, "Pagination values must be positive integers");
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw createEventError(400, "Pagination values must be positive integers");
  }

  return parsed;
};

const getPagination = (query) => {
  const page = parsePaginationValue(query.page, 1);
  const limit = parsePaginationValue(query.limit, 10);

  if (limit > MAX_PAGE_SIZE) {
    throw createEventError(
      400,
      `Page size cannot exceed ${MAX_PAGE_SIZE} events`
    );
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw createEventError(400, "Requested page is too large");
  }

  return { page, limit, skip };
};

const findEvents = async (filter, query) => {
  const { page, limit, skip } = getPagination(query);
  const [events, totalEvents] = await Promise.all([
    Event.find(filter)
      .sort({ eventDate: 1, eventTime: 1 })
      .skip(skip)
      .limit(limit),
    Event.countDocuments(filter),
  ]);

  return {
    events,
    pagination: {
      page,
      limit,
      totalEvents,
      totalPages: Math.ceil(totalEvents / limit),
    },
  };
};

const parseSearchDate = (value, fieldName) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw createEventError(400, `${fieldName} must use YYYY-MM-DD format`);
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (date.toISOString().slice(0, 10) !== value) {
    throw createEventError(400, `${fieldName} must be a valid calendar date`);
  }

  return date;
};

const parsePrice = (value, fieldName) => {
  if (
    typeof value !== "string" ||
    !/^\d+(?:\.\d+)?$/.test(value) ||
    !Number.isFinite(Number(value))
  ) {
    throw createEventError(400, `${fieldName} must be a non-negative number`);
  }

  return Number(value);
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildUpcomingEventFilter = (now) => {
  const { dateKey } = getKolkataDateAndTime(now);
  return {
    eventDate: { $gte: dateKey },
    ...getUpcomingEventFilter(now),
  };
};

const buildEventSearchFilter = (query) => {
  const unsupportedField = Object.keys(query).find(
    (field) => !SEARCH_QUERY_FIELDS.has(field)
  );
  if (unsupportedField) {
    throw createEventError(400, `Unsupported search parameter: ${unsupportedField}`);
  }

  const now = new Date();
  const filter = buildUpcomingEventFilter(now);

  if (query.eventName !== undefined) {
    if (
      typeof query.eventName !== "string" ||
      !query.eventName.trim() ||
      query.eventName.trim().length > 150
    ) {
      throw createEventError(
        400,
        "eventName must be a non-empty string of at most 150 characters"
      );
    }
    filter.eventName = {
      $regex: escapeRegex(query.eventName.trim()),
      $options: "i",
    };
  }

  if (query.venue !== undefined) {
    if (
      typeof query.venue !== "string" ||
      !query.venue.trim() ||
      query.venue.trim().length > 200
    ) {
      throw createEventError(
        400,
        "venue must be a non-empty string of at most 200 characters"
      );
    }
    filter.venue = {
      $regex: escapeRegex(query.venue.trim()),
      $options: "i",
    };
  }

  if (query.category !== undefined) {
    if (!CATEGORIES.includes(query.category)) {
      throw createEventError(
        400,
        `category must be one of: ${CATEGORIES.join(", ")}`
      );
    }
    filter.category = query.category;
  }

  let startDate;
  let endDate;
  if (query.startDate !== undefined) {
    startDate = parseSearchDate(query.startDate, "startDate");
    if (startDate > filter.eventDate.$gte) {
      filter.eventDate.$gte = startDate;
    }
  }
  if (query.endDate !== undefined) {
    endDate = parseSearchDate(query.endDate, "endDate");
    filter.eventDate.$lt = addCalendarDays(endDate, 1);
  }
  if (startDate && endDate && startDate > endDate) {
    throw createEventError(400, "startDate must be on or before endDate");
  }

  const prices = {};
  if (query.minPrice !== undefined) {
    prices.$gte = parsePrice(query.minPrice, "minPrice");
  }
  if (query.maxPrice !== undefined) {
    prices.$lte = parsePrice(query.maxPrice, "maxPrice");
  }
  if (
    prices.$gte !== undefined &&
    prices.$lte !== undefined &&
    prices.$gte > prices.$lte
  ) {
    throw createEventError(400, "minPrice must be less than or equal to maxPrice");
  }
  if (Object.keys(prices).length > 0) {
    filter.ticketPrice = prices;
  }

  return filter;
};

const listUpcomingEvents = async (query) =>
  findEvents(buildUpcomingEventFilter(new Date()), query);

const searchUpcomingEvents = async (query) =>
  findEvents(buildEventSearchFilter(query), query);

const getEventById = async (id) => {
  validateEventId(id);
  const event = await Event.findById(id);

  if (!event) {
    throw createEventError(404, "Event not found");
  }

  return event;
};

const updateEvent = async (id, input) => {
  validateEventId(id);
  const fields = validateEventFields(input, { partial: true });
  const event = await Event.findById(id);

  if (!event) {
    throw createEventError(404, "Event not found");
  }

  let filter = { _id: id };
  if (fields.totalSeats !== undefined) {
    const soldSeats = event.totalSeats - event.availableSeats;
    if (fields.totalSeats < soldSeats) {
      throw createEventError(
        400,
        "Total seats cannot be lower than the number of already-sold tickets"
      );
    }

    fields.availableSeats = fields.totalSeats - soldSeats;
    filter = {
      _id: id,
      totalSeats: event.totalSeats,
      availableSeats: event.availableSeats,
    };
  }

  try {
    const updatedEvent = await Event.findOneAndUpdate(
      filter,
      { $set: fields },
      { new: true, runValidators: true }
    );

    if (!updatedEvent && fields.totalSeats !== undefined) {
      throw createEventError(
        409,
        "Event capacity changed during this update; reload and try again"
      );
    }
    if (!updatedEvent) {
      throw createEventError(404, "Event not found");
    }

    return updatedEvent;
  } catch (error) {
    if (isDuplicateEventCode(error)) {
      throw createEventError(
        409,
        "An event with this event code already exists"
      );
    }
    throw error;
  }
};

const deleteEvent = async (id) => {
  validateEventId(id);
  const confirmedBooking = await Booking.exists({
    event: id,
    status: "confirmed",
  });

  if (confirmedBooking) {
    throw createEventError(
      409,
      "Event cannot be deleted while it has confirmed bookings"
    );
  }

  const event = await Event.findByIdAndDelete(id);
  if (!event) {
    throw createEventError(404, "Event not found");
  }

  return event;
};

const addSeats = async (id, seats) => {
  validateEventId(id);

  if (!Number.isSafeInteger(seats) || seats < 1) {
    throw createEventError(400, "Seats must be a positive whole number");
  }

  const event = await Event.findOneAndUpdate(
    { _id: id },
    { $inc: { totalSeats: seats, availableSeats: seats } },
    { new: true, runValidators: true }
  );

  if (!event) {
    throw createEventError(404, "Event not found");
  }

  return event;
};

module.exports = {
  createEvent,
  listUpcomingEvents,
  searchUpcomingEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  addSeats,
};
