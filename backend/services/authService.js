const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;
const SALT_ROUNDS = 12;

const createAuthError = (statusCode, message) =>
  Object.assign(new Error(message), { statusCode });

const isValidEmail = (email) => EMAIL_PATTERN.test(email);

const toSafeUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
});

const register = async ({ name, email, password }) => {
  if (
    typeof name !== "string" ||
    typeof email !== "string" ||
    typeof password !== "string" ||
    !name.trim() ||
    !email.trim() ||
    !password
  ) {
    throw createAuthError(400, "Name, email, and password are required");
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = name.trim();

  if (!isValidEmail(normalizedEmail)) {
    throw createAuthError(400, "A valid email address is required");
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    throw createAuthError(
      400,
      `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`
    );
  }

  if (await User.findOne({ email: normalizedEmail })) {
    throw createAuthError(409, "An account with this email already exists");
  }

  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const user = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      password: hashedPassword,
      role: "customer",
    });

    return toSafeUser(user);
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email) {
      throw createAuthError(409, "An account with this email already exists");
    }

    throw error;
  }
};

const login = async ({ email, password }) => {
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    throw createAuthError(400, "Email and password are required");
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (!isValidEmail(normalizedEmail)) {
    throw createAuthError(400, "A valid email address is required");
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw createAuthError(401, "Invalid email or password");
  }

  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required to issue authentication tokens");
  }

  const token = jwt.sign(
    { sub: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

  return { token, user: toSafeUser(user) };
};

module.exports = { register, login, createAuthError };
