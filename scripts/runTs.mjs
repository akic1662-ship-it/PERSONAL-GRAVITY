import { createServer } from 'vite'

const entry = process.argv[2]
if (!entry) {
  console.error('Usage: node scripts/runTs.mjs <path-to-ts-file>')
  process.exit(1)
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  await server.ssrLoadModule(entry)
} catch (err) {
  console.error(err)
  process.exitCode = 1
} finally {
  await server.close()
}
