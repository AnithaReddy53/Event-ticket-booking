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

module.exports = { bookTickets, getMyBookings };
