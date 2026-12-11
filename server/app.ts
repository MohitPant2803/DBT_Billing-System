import dotenv from 'dotenv'
import cors from 'cors'
import express, { type NextFunction, type Request, type Response } from 'express'
import { connectMongoDB } from './db.js'
import { apiRouter } from './routes/api.js'

dotenv.config()

export const app = express()

app.use(cors())
app.use(express.json({ limit: '5mb' }))

app.use('/api', async (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('Expires', '0')
  try {
    await connectMongoDB()
    next()
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'MongoDB connection unavailable',
    })
  }
})

app.use('/api', apiRouter)
