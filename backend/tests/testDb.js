const mongoose = require('mongoose');

/**
 * Forces tests onto an isolated test database (`*_test`) so real user records
 * in `notenest` are never modified and parallel test files never collide.
 */
const configureTestDatabaseEnv = (dbName = 'notenest_test') => {
  const safeName = dbName.endsWith('_test') ? dbName : `${dbName}_test`;
  const uri = process.env.TEST_MONGO_URI || `mongodb://127.0.0.1:27017/${safeName}`;
  process.env.MONGO_URI = uri;
  process.env.MONGODB_URI = uri;
  return uri;
};

/**
 * Clears all collections in the isolated test database between cases/cleanup.
 * Refuses to clear any database whose name does not end with `_test`.
 */
const clearTestDatabase = async () => {
  if (mongoose.connection.readyState !== 1) return;
  const dbName = mongoose.connection.name || '';
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to clear non-test database: ${dbName}`);
  }
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
};

module.exports = {
  configureTestDatabaseEnv,
  clearTestDatabase,
};
