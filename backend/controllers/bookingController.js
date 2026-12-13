const bookingService = require("../services/bookingService");

const bookTickets = async (req, res) => {
  const booking = await bookingService.bookTickets(
    req.params.id,
    req.user._id,
    req.body?.tickets
  );

  res.status(201).json({
    success: true,
    message: "Tickets booked successfully",
    booking,
  });
};

const getMyBookings = async (req, res) => {
  const bookings = await bookingService.getCustomerBookings(req.user._id);
  res.status(200).json({ success: true, bookings });
};

const getAllBookings = async (req, res) => {
  const result = await bookingService.getAllBookings(req.query);
  res.status(200).json({ success: true, ...result });
};

const getAdminDashboard = async (req, res) => {
  const result = await bookingService.getAdminDashboard();
  res.status(200).json({ success: true, ...result });
};

const cancelBooking = async (req, res) => {
  const booking = await bookingService.cancelBooking(
    req.params.id,
    req.user._id
  );

  res.status(200).json({
    success: true,
    message: "Booking cancelled successfully",
    booking,
  });
};

module.exports = {
  bookTickets,
  getMyBookings,
  getAllBookings,
  getAdminDashboard,
  cancelBooking,
};
