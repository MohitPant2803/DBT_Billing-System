import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import { app } from './app.js'
import { connectMongoDB } from './db.js'

const port = Number(process.env.PORT || 4000)

const distDir = path.resolve(import.meta.dirname, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.get('{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

async function start() {
  await connectMongoDB()
  app.listen(port, () => {
    console.log(`DEVBHOOMI TRADERS API listening on http://localhost:${port}`)
  })
}

start().catch((err) => {
  console.error('Failed to start MongoDB backend server:', err)
  process.exit(1)
})
