const express = require("express");
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router.get(
  "/bookings",
  authenticate,
  authorize("admin"),
  bookingController.getAllBookings
);

router.get(
  "/dashboard",
  authenticate,
  authorize("admin"),
  bookingController.getAdminDashboard
);

module.exports = router;
