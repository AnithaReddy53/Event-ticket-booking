jest.mock("../config/db", () => jest.fn());
jest.mock("dotenv", () => ({
  config: jest.fn(),
}));
jest.mock("../models/User", () => ({
  findOne: jest.fn(),
  create: jest.fn(),
}));
jest.mock("bcryptjs", () => ({
  hash: jest.fn(),
}));
jest.mock("mongoose", () => ({
  disconnect: jest.fn(),
}));

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");
const { runAdminSeed } = require("../scripts/seedAdmin");

describe("admin seed script", () => {
  const originalEnvironment = {
    ADMIN_NAME: process.env.ADMIN_NAME,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.ADMIN_NAME = "  Initial Admin  ";
    process.env.ADMIN_EMAIL = " ADMIN@example.com ";
    process.env.ADMIN_PASSWORD = "StrongPassword123!";
    connectDB.mockResolvedValue(undefined);
    mongoose.disconnect.mockResolvedValue(undefined);
    User.findOne.mockResolvedValue(null);
    bcrypt.hash.mockResolvedValue("hashed-admin-password");
    User.create.mockResolvedValue({ _id: "admin-id" });
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  test("creates an admin with a normalized email and hashed password", async () => {
    await expect(runAdminSeed()).resolves.toEqual({ created: true });

    expect(connectDB).toHaveBeenCalledTimes(1);
    expect(bcrypt.hash).toHaveBeenCalledWith("StrongPassword123!", 12);
    expect(User.create).toHaveBeenCalledWith({
      name: "Initial Admin",
      email: "admin@example.com",
      password: "hashed-admin-password",
      role: "admin",
    });
    expect(User.create.mock.calls[0][0].password).not.toBe(
      process.env.ADMIN_PASSWORD
    );
    expect(mongoose.disconnect).toHaveBeenCalledTimes(1);
  });

  test("does not create a duplicate admin when the email already belongs to one", async () => {
    User.findOne.mockResolvedValue({ role: "admin" });

    await expect(runAdminSeed()).resolves.toEqual({ created: false });

    expect(User.create).not.toHaveBeenCalled();
    expect(bcrypt.hash).not.toHaveBeenCalled();
    expect(mongoose.disconnect).toHaveBeenCalledTimes(1);
  });

  test("refuses to promote an existing customer to admin", async () => {
    User.findOne.mockResolvedValue({ role: "customer" });

    await expect(runAdminSeed()).rejects.toThrow(
      /already belongs to a customer/i
    );

    expect(User.create).not.toHaveBeenCalled();
    expect(mongoose.disconnect).toHaveBeenCalledTimes(1);
  });

  test("rejects a missing admin password before connecting", async () => {
    delete process.env.ADMIN_PASSWORD;

    await expect(runAdminSeed()).rejects.toThrow(/ADMIN_PASSWORD/i);

    expect(connectDB).not.toHaveBeenCalled();
    expect(User.create).not.toHaveBeenCalled();
    expect(mongoose.disconnect).not.toHaveBeenCalled();
  });

  test("handles a duplicate-email race without creating another admin", async () => {
    User.create.mockRejectedValue({
      code: 11000,
      keyPattern: { email: 1 },
    });

    await expect(runAdminSeed()).rejects.toThrow(/already exists/i);

    expect(mongoose.disconnect).toHaveBeenCalledTimes(1);
  });
});
