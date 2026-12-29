// Publishes what server/rappen can take instead of building. GitHub runs it after every check of main went well, see .github/workflows/check.yml.
//   node scripts/images.mjs build NAME VERSION KIND       every image, for the kind of processor this computer has
//   node scripts/images.mjs join NAME VERSION KIND …      one name for all kinds. Only from then on can a server find them.
import { run } from './lib.mjs'

// The part of server/Dockerfile behind each service of server/compose.yaml.
const TARGETS = { db: 'db', migrate: 'build', api: 'api', web: 'web', backup: 'backup' }
const [what, name, version, ...kinds] = process.argv.slice(2)
if (!['build', 'join'].includes(what) || !/^[0-9a-f]{40}$/.test(version ?? '') || !kinds.length) throw new Error('Use: build | join NAME VERSION KIND …')
for (const [service, target] of Object.entries(TARGETS)) {
  const image = `${name}:${service}-${version}`
  if (what === 'build') {
    run('docker', ['build', '-f', 'server/Dockerfile', '--target', target, '--label', 'org.opencontainers.image.source=https://github.com/lucio-orlando/rappenspalter', '-t', `${image}-${kinds[0]}`, '.'])
    run('docker', ['push', `${image}-${kinds[0]}`])
  } else run('docker', ['buildx', 'imagetools', 'create', '-t', image, ...kinds.map((kind) => `${image}-${kind}`)])
}
