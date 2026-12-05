import { execFileSync } from 'node:child_process'
// Dedicated build output: Vercel keeps its same-origin /api proxy unchanged.
execFileSync('npm', ['run', 'build', '--', '--outDir', 'dist-cloudbase'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_PAIRING_API_ORIGIN: 'https://eniaui-d3gnq236m526c2046-1308309903.ap-shanghai.app.tcloudbase.com' },
})
