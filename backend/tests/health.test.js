const request = require("supertest");
const app = require("../app");

describe("GET /api/health", () => {
  test("returns an operational response", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Event Ticket Booking API is running",
    });
  });
});
