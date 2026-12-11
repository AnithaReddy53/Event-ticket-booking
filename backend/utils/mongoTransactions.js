const mongoose = require("mongoose");

const isTransactionUnavailable = (error) => {
  const message = error && typeof error.message === "string" ? error.message : "";

  return (
    (error &&
      error.code === 20 &&
      /transaction numbers are only allowed/i.test(message)) ||
    /transactions are not supported by this deployment/i.test(message)
  );
};

const runMongoTransaction = async (operation) => {
  let session;
  try {
    session = await mongoose.startSession();
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      return { supported: false };
    }
    throw error;
  }

  let result;
  let transactionUnavailable = false;
  try {
    await session.withTransaction(async () => {
      result = await operation(session);
    });
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      transactionUnavailable = true;
    } else {
      throw error;
    }
  } finally {
    await session.endSession();
  }

  return transactionUnavailable
    ? { supported: false }
    : { supported: true, result };
};

module.exports = { runMongoTransaction };
