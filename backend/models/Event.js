const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema(
  {
    eventCode: {
      type: String,
      required: [true, "Event code is required"],
      unique: true,
      trim: true,
      uppercase: true,
    },
    eventName: {
      type: String,
      required: [true, "Event name is required"],
      trim: true,
      maxlength: 150,
    },
    venue: {
      type: String,
      required: [true, "Venue is required"],
      trim: true,
      maxlength: 200,
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      enum: ["Concert", "Conference", "Sports", "Theatre"],
    },
    eventDate: {
      type: Date,
      required: [true, "Event date is required"],
    },
    eventTime: {
      type: String,
      required: [true, "Event time is required"],
      trim: true,
    },
    ticketPrice: {
      type: Number,
      required: [true, "Ticket price is required"],
      min: [0, "Ticket price cannot be negative"],
    },
    totalSeats: {
      type: Number,
      required: [true, "Total seats is required"],
      min: [1, "Total seats must be at least 1"],
    },
    availableSeats: {
      type: Number,
      default: function setAvailableSeats() {
        return this.totalSeats;
      },
      min: [0, "Available seats cannot be negative"],
    },
  },
  { timestamps: true }
);

eventSchema.index({ eventCode: 1 }, { unique: true });

module.exports = mongoose.model("Event", eventSchema);
