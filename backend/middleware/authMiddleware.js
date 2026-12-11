const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

const authenticate = async (req, res, next) => {
  const authorization = req.get("authorization");

  if (!authorization) {
    return res.status(401).json({
      success: false,
      message: "Authentication token is required",
    });
  }

  const tokenMatch = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!tokenMatch) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  if (!process.env.JWT_SECRET) {
    return next(new Error("JWT_SECRET is required to verify authentication tokens"));
  }

  let payload;
  try {
    payload = jwt.verify(tokenMatch[1], process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  if (
    typeof payload !== "object" ||
    typeof payload.sub !== "string" ||
    !mongoose.isValidObjectId(payload.sub)
  ) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  const userData = typeof user.toObject === "function" ? user.toObject() : user;
  const { password, ...safeUser } = userData;
  req.user = safeUser;

  return next();
};

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication is required",
    });
  }

  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "You do not have permission to access this resource",
    });
  }

  return next();
};

module.exports = { authenticate, authorize };
