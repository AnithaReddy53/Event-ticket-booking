const authService = require("../services/authService");

const register = async (req, res) => {
  const user = await authService.register(req.body || {});

  res.status(201).json({
    success: true,
    message: "Registration successful",
    user,
  });
};

const login = async (req, res) => {
  const result = await authService.login(req.body || {});

  res.status(200).json({
    success: true,
    ...result,
  });
};

module.exports = { register, login };
