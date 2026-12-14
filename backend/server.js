const http = require('http');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

// Load environment variables from .env before importing database or socket config.
dotenv.config({ quiet: true });

const { validateCorsOrigin } = require('./config/cors');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const { initSocket, closeSocket } = require('./config/socket');
const noteRoutes = require('./routes/noteRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
app.disable('x-powered-by');

// Apply baseline security headers across all HTTP responses.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Configure CORS for React frontend communication.
app.use(
  cors({
    origin: validateCorsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Parse incoming JSON and URL-encoded request bodies.
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Health-check endpoint to verify the API service is reachable.
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'NoteNest API is running',
  });
});

// Mount modular feature routes.
app.use('/api/notes', noteRoutes);

// Centralized 404 and error-handling middleware must remain last.
app.use(notFound);
app.use(errorHandler);

/**
 * Creates an HTTP server bound to the Express app with Socket.IO attached.
 */
const createServer = () => {
  const httpServer = http.createServer(app);
  initSocket(httpServer);
  return httpServer;
};

/**
 * Connects to MongoDB first, attaches Socket.IO to the Express HTTP server,
 * starts listening, and handles graceful shutdown signals.
 */
const startServer = async () => {
  const parsedPort = process.env.PORT !== undefined ? Number(process.env.PORT) : 5000;
  const port = Number.isNaN(parsedPort) ? 5000 : parsedPort;

  await connectDatabase();

  const server = createServer();

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      server.removeListener('error', reject);
      const env = process.env.NODE_ENV || 'development';
      const activePort = server.address()?.port ?? port;
      console.log(`NoteNest backend running in ${env} mode on port ${activePort}`);
      resolve();
    });
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down gracefully...`);
    try {
      await closeSocket();
      await disconnectDatabase();
      process.exit(0);
    } catch (shutdownError) {
      console.error(`Error during graceful shutdown: ${shutdownError.message}`);
      process.exit(1);
    }
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));

  return server;
};

// Only start listening when server.js is executed directly.
if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Failed to start NoteNest backend: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { app, createServer, startServer };
