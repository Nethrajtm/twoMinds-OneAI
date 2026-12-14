const mongoose = require('mongoose');

let listenersRegistered = false;

/**
 * Registers Mongoose connection lifecycle listeners once so runtime
 * connection issues and disconnections are visible in logs without
 * leaking sensitive credential strings.
 */
const registerConnectionListeners = () => {
  if (listenersRegistered) {
    return;
  }

  mongoose.connection.on('error', (error) => {
    console.error(`MongoDB runtime error: ${error.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB connection disconnected');
  });

  listenersRegistered = true;
};

/**
 * Connects to MongoDB using the URI stored in environment variables.
 * Fails fast when credentials/URI are missing or the database is unreachable.
 */
const connectDatabase = async () => {
  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;

  if (!mongoUri || !mongoUri.trim()) {
    throw new Error(
      'Missing database connection string: set MONGO_URI in your environment variables.'
    );
  }

  // Fail within 5 seconds on unreachable hosts instead of hanging indefinitely.
  const connection = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 5000,
  });

  registerConnectionListeners();

  // Log only host and database name; never log the full URI containing credentials.
  console.log(
    `MongoDB connected: ${connection.connection.host}/${connection.connection.name}`
  );

  return connection;
};

/**
 * Cleanly closes the active Mongoose connection during graceful shutdown.
 */
const disconnectDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
