import { build } from 'vite'
import { chmodSync, copyFileSync, writeFileSync } from 'node:fs'
const root = '.cloudbase-build/personal-gravity-api'
// Inline runtime dependencies: the CLI excludes node_modules from its zip.
// CommonJS preserves SDK dynamic require compatibility on Node20.
await build({ configFile: false, ssr: { noExternal: true }, build: {
  ssr: 'server/shareServer.ts', outDir: root, emptyOutDir: true,
  rolldownOptions: { output: { format: 'cjs', entryFileNames: 'shareServer.cjs', codeSplitting: false } },
} })
writeFileSync(`${root}/package.json`, JSON.stringify({ name: 'personal-gravity-api', private: true, type: 'commonjs' }, null, 2))
copyFileSync('deploy/cloudbase/scf_bootstrap', `${root}/scf_bootstrap`)
chmodSync(`${root}/scf_bootstrap`, 0o755)
console.log('CloudBase HTTP function ready; SDK inlined, no frontend assets or credentials bundled.')
