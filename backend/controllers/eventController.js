const eventService = require("../services/eventService");

const createEvent = async (req, res) => {
  const event = await eventService.createEvent(req.body);
  res.status(201).json({ success: true, event });
};

const listUpcomingEvents = async (req, res) => {
  const result = await eventService.listUpcomingEvents(req.query);
  res.status(200).json({ success: true, ...result });
};

const searchEvents = async (req, res) => {
  const result = await eventService.searchUpcomingEvents(req.query);
  res.status(200).json({ success: true, ...result });
};

const getEventById = async (req, res) => {
  const event = await eventService.getEventById(req.params.id);
  res.status(200).json({ success: true, event });
};

const updateEvent = async (req, res) => {
  const event = await eventService.updateEvent(req.params.id, req.body);
  res.status(200).json({ success: true, event });
};

const deleteEvent = async (req, res) => {
  await eventService.deleteEvent(req.params.id);
  res.status(200).json({
    success: true,
    message: "Event deleted successfully",
  });
};

const addSeats = async (req, res) => {
  const event = await eventService.addSeats(req.params.id, req.body?.seats);
  res.status(200).json({ success: true, event });
};

module.exports = {
  createEvent,
  listUpcomingEvents,
  searchEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  addSeats,
};
