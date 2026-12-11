import mongoose from 'mongoose'

declare global {
  var __devbhoomiMongoPromise: Promise<typeof mongoose> | undefined
}

export async function connectMongoDB(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return
  }

  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) {
    throw new Error('MONGODB_URI is not configured in environment variables')
  }

  if (!globalThis.__devbhoomiMongoPromise) {
    globalThis.__devbhoomiMongoPromise = mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    })
  }

  try {
    await globalThis.__devbhoomiMongoPromise
  } catch (err) {
    globalThis.__devbhoomiMongoPromise = undefined
    throw err
  }
}

export function getMongoConnectionState(): string {
  const states: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  }
  return states[mongoose.connection.readyState] ?? 'unknown'
}
