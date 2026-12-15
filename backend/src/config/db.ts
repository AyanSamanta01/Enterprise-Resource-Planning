import mongoose, { ClientSession } from 'mongoose';
import { env } from './env';
import { logger } from './logger';

let connectPromise: Promise<typeof mongoose> | null = null;

export async function connectDatabase(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (!connectPromise) {
    mongoose.set('strictQuery', true);
    connectPromise = mongoose
      .connect(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 20,
      })
      .then((conn) => {
        logger.info('Connected to MongoDB Atlas', {
          host: conn.connection.host,
          dbName: conn.connection.name,
        });
        return conn;
      })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  return connectPromise;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    connectPromise = null;
  }
}

export async function checkDatabaseHealth(): Promise<'up' | 'down'> {
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDatabase();
    }
    await mongoose.connection.db?.admin().ping();
    return 'up';
  } catch {
    return 'down';
  }
}

/**
 * Executes a callback inside a MongoDB ACID transaction session (requires Replica Set / Atlas).
 */
export async function runInTransaction<T>(
  work: (session: ClientSession) => Promise<T>
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
