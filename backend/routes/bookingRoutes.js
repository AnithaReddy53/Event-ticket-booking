const express = require("express");
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router.get(
  "/me",
  authenticate,
  authorize("customer"),
  bookingController.getMyBookings
);

router.post(
  "/:id/cancel",
  authenticate,
  authorize("customer"),
  bookingController.cancelBooking
);

module.exports = router;
