const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const { MongoMemoryReplSet } = require("mongodb-memory-server");
const Booking = require("../../models/Booking");
const Event = require("../../models/Event");
const User = require("../../models/User");

const TEST_DATABASE_PREFIX = "event_ticket_booking_it_";
const TEST_HOST = "127.0.0.1";
const models = [User, Event, Booking];

let replicaSet;
let testDatabaseName;

const isOwnedTestConnection = () =>
  mongoose.connection.readyState !== 0 &&
  mongoose.connection.name === testDatabaseName &&
  mongoose.connection.host === TEST_HOST;

const assertSafeTestConnection = () => {
  if (!isOwnedTestConnection()) {
    throw new Error("Refusing to use a MongoDB connection outside this test database");
  }
};

const startTestDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    throw new Error("Refusing to start integration tests with an existing MongoDB connection");
  }

  testDatabaseName = `${TEST_DATABASE_PREFIX}${process.pid}_${randomUUID().replace(/-/g, "")}`;
  replicaSet = await MongoMemoryReplSet.create({
    binary: { version: "8.0.0" },
    instanceOpts: [{ ip: TEST_HOST }],
    replSet: { count: 1 },
  });

  try {
    const uri = replicaSet.getUri(testDatabaseName);
    const parsedUri = new URL(uri);
    const uriDatabaseName = parsedUri.pathname.replace(/^\/|\/$/g, "");
    if (parsedUri.hostname !== TEST_HOST || uriDatabaseName !== testDatabaseName) {
      throw new Error("The in-memory MongoDB endpoint failed its isolation checks");
    }

    await mongoose.connect(uri, {
      dbName: testDatabaseName,
      serverSelectionTimeoutMS: 10000,
    });
    assertSafeTestConnection();
    await Promise.all(models.map((model) => model.init()));
  } catch (error) {
    if (isOwnedTestConnection()) {
      await mongoose.disconnect();
    }
    if (replicaSet) {
      await replicaSet.stop();
      replicaSet = undefined;
    }
    throw error;
  }
};

const clearTestDatabase = async () => {
  assertSafeTestConnection();
  await Promise.all(models.map((model) => model.deleteMany({})));
};

const stopTestDatabase = async () => {
  let cleanupError;

  try {
    if (mongoose.connection.readyState !== 0) {
      assertSafeTestConnection();
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  } catch (error) {
    cleanupError = error;
  } finally {
    if (replicaSet) {
      try {
        await replicaSet.stop();
      } catch (error) {
        cleanupError = cleanupError || error;
      }
      replicaSet = undefined;
    }
    testDatabaseName = undefined;
  }

  if (cleanupError) {
    throw cleanupError;
  }
};

module.exports = {
  clearTestDatabase,
  startTestDatabase,
  stopTestDatabase,
};
