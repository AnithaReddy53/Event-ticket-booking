const path = require("node:path");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/User");

const SALT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const runAdminSeed = async () => {
  dotenv.config({ path: path.resolve(__dirname, "../.env") });

  const name = process.env.ADMIN_NAME;
  const configuredEmail = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) {
    throw new Error("ADMIN_NAME must be a non-empty name of at most 100 characters");
  }
  if (typeof configuredEmail !== "string" || !configuredEmail.trim()) {
    throw new Error("ADMIN_EMAIL is required");
  }
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters long");
  }

  const email = configuredEmail.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address");
  }

  try {
    await connectDB();

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      if (existingUser.role === "admin") {
        return { created: false };
      }

      throw new Error(
        "ADMIN_EMAIL already belongs to a customer; no role changes were made"
      );
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
    try {
      await User.create({
        name: name.trim(),
        email,
        password: hashedPassword,
        role: "admin",
      });
    } catch (error) {
      if (error.code === 11000) {
        throw new Error(
          "An account with ADMIN_EMAIL already exists; no admin was created"
        );
      }
      throw error;
    }

    return { created: true };
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  runAdminSeed()
    .then(({ created }) => {
      console.info(
        created
          ? "Admin account created."
          : "Admin account already exists; no changes made."
      );
    })
    .catch((error) => {
      console.error(`Admin seeding failed: ${error.message}`);
      process.exitCode = 1;
    });
}

module.exports = { runAdminSeed };
