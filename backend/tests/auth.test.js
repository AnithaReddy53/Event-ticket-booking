const express = require("express");
const request = require("supertest");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

jest.mock("../models/User", () => ({
  create: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
}));

process.env.JWT_SECRET = "test-only-secret-for-auth-suite";

const app = require("../app");
const User = require("../models/User");
const { authenticate, authorize } = require("../middleware/authMiddleware");

const existingUser = {
  _id: "507f1f77bcf86cd799439011",
  name: "Test Customer",
  email: "customer@example.com",
  role: "customer",
};

const createAuthorizationApp = () => {
  const authorizationApp = express();
  authorizationApp.get(
    "/admin",
    authenticate,
    authorize("admin"),
    (req, res) => res.status(200).json({ success: true })
  );
  authorizationApp.get(
    "/customer",
    authenticate,
    authorize("customer"),
    (req, res) => res.status(200).json({ success: true })
  );
  return authorizationApp;
};

describe("POST /api/auth/register", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("creates a customer with a hashed password and safe response", async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (data) => ({
      ...existingUser,
      ...data,
      _id: existingUser._id,
    }));

    const response = await request(app).post("/api/auth/register").send({
      name: " Test Customer ",
      email: " CUSTOMER@example.com ",
      password: "StrongPassword123!",
      role: "admin",
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      success: true,
      message: "Registration successful",
      user: {
        id: "507f1f77bcf86cd799439011",
        name: "Test Customer",
        email: "customer@example.com",
        role: "customer",
      },
    });
    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Test Customer",
        email: "customer@example.com",
        role: "customer",
      })
    );
    const storedPassword = User.create.mock.calls[0][0].password;
    expect(storedPassword).not.toBe("StrongPassword123!");
    await expect(bcrypt.compare("StrongPassword123!", storedPassword)).resolves.toBe(
      true
    );
    expect(response.body.user).not.toHaveProperty("password");
  });

  test("rejects missing registration fields", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ name: "Test Customer" });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Name, email, and password are required");
    expect(User.create).not.toHaveBeenCalled();
  });

  test("rejects an invalid email address", async () => {
    const response = await request(app).post("/api/auth/register").send({
      name: "Test Customer",
      email: "not-an-email",
      password: "StrongPassword123!",
    });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("A valid email address is required");
    expect(User.create).not.toHaveBeenCalled();
  });

  test("rejects a duplicate email address", async () => {
    User.findOne.mockResolvedValue(existingUser);

    const response = await request(app).post("/api/auth/register").send({
      name: "Test Customer",
      email: "customer@example.com",
      password: "StrongPassword123!",
    });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe("An account with this email already exists");
    expect(User.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("returns a JWT and safe user details for valid credentials", async () => {
    const password = await bcrypt.hash("StrongPassword123!", 4);
    User.findOne.mockResolvedValue({
      ...existingUser,
      password,
    });

    const response = await request(app).post("/api/auth/login").send({
      email: "CUSTOMER@example.com",
      password: "StrongPassword123!",
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(typeof response.body.token).toBe("string");
    expect(jwt.verify(response.body.token, process.env.JWT_SECRET)).toMatchObject({
      sub: "507f1f77bcf86cd799439011",
      role: "customer",
    });
    expect(response.body.user).toEqual({
      id: "507f1f77bcf86cd799439011",
      name: "Test Customer",
      email: "customer@example.com",
      role: "customer",
    });
    expect(response.body.user).not.toHaveProperty("password");
  });

  test("rejects an incorrect password with a generic credentials error", async () => {
    User.findOne.mockResolvedValue({
      ...existingUser,
      password: await bcrypt.hash("DifferentPassword123!", 4),
    });

    const response = await request(app).post("/api/auth/login").send({
      email: "customer@example.com",
      password: "WrongPassword123!",
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid email or password");
  });

  test("rejects an email that is not registered", async () => {
    User.findOne.mockResolvedValue(null);

    const response = await request(app).post("/api/auth/login").send({
      email: "unknown@example.com",
      password: "StrongPassword123!",
    });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid email or password");
  });

  test("rejects missing login fields", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "customer@example.com" });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Email and password are required");
  });
});

describe("authentication and role middleware", () => {
  let authorizationApp;

  beforeEach(() => {
    jest.clearAllMocks();
    authorizationApp = createAuthorizationApp();
  });

  test("rejects a request without a token", async () => {
    const response = await request(authorizationApp).get("/customer");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Authentication token is required");
  });

  test("rejects an invalid token", async () => {
    const response = await request(authorizationApp)
      .get("/customer")
      .set("Authorization", "Bearer invalid-token");

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired authentication token");
  });

  test("rejects a validly signed token with a malformed user id", async () => {
    const token = jwt.sign(
      { sub: "not-an-object-id" },
      process.env.JWT_SECRET
    );

    const response = await request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired authentication token");
    expect(User.findById).not.toHaveBeenCalled();
  });

  test("rejects a token when the user no longer exists", async () => {
    User.findById.mockResolvedValue(null);
    const token = jwt.sign(
      { sub: existingUser._id },
      process.env.JWT_SECRET
    );

    const response = await request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid or expired authentication token");
  });

  test("forbids a customer from accessing an admin route", async () => {
    User.findById.mockResolvedValue(existingUser);
    const token = jwt.sign(
      { sub: existingUser._id, role: existingUser.role },
      process.env.JWT_SECRET
    );

    const response = await request(authorizationApp)
      .get("/admin")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.message).toBe("You do not have permission to access this resource");
  });

  test("allows a user whose role matches the route requirement", async () => {
    const admin = { ...existingUser, role: "admin" };
    User.findById.mockResolvedValue(admin);
    const token = jwt.sign(
      { sub: admin._id, role: admin.role },
      process.env.JWT_SECRET
    );

    const response = await request(authorizationApp)
      .get("/admin")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
  });

  test("allows a customer to access a customer route", async () => {
    User.findById.mockResolvedValue(existingUser);
    const token = jwt.sign(
      { sub: existingUser._id, role: existingUser.role },
      process.env.JWT_SECRET
    );

    const response = await request(authorizationApp)
      .get("/customer")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
  });
});
