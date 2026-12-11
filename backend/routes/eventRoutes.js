const express = require("express");
const eventController = require("../controllers/eventController");
const bookingController = require("../controllers/bookingController");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router
  .route("/")
  .get(eventController.listUpcomingEvents)
  .post(authenticate, authorize("admin"), eventController.createEvent);

router.get("/search", eventController.searchEvents);

router.post(
  "/:id/book",
  authenticate,
  authorize("customer"),
  bookingController.bookTickets
);

router
  .route("/:id")
  .get(eventController.getEventById)
  .put(authenticate, authorize("admin"), eventController.updateEvent)
  .delete(authenticate, authorize("admin"), eventController.deleteEvent);

router.post(
  "/:id/add-seats",
  authenticate,
  authorize("admin"),
  eventController.addSeats
);

module.exports = router;
