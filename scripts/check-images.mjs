// Part of pnpm check:server. Ready-made images: published like on GitHub, but to a registry on this computer, and used by a server.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { docker, newServer, step } from './check-server-lib.mjs'
import { root } from './lib.mjs'

const PROJECT = 'rappenspalter-images-check', REGISTRY = `${PROJECT}-registry`, PORT = 4957
const IMAGES = `127.0.0.1:${PORT}/rappen`
const { api, close, folder, HOST, inFolder, must, rappen, change } = newServer({ project: PROJECT, https: 4958, http: 4959 })
const git = (...args) => execFileSync('git', args, { cwd: folder, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const imageOf = (service) => docker('inspect', '-f', '{{.Config.Image}}', `${PROJECT}-${service}-1`).trim()
const ours = () => docker('image', 'ls', '--format', '{{.Repository}}:{{.Tag}}').split('\n').filter((name) => name.startsWith(IMAGES))
const forget = () => { const names = ours(); if (names.length) spawnSync('docker', ['rmi', '-f', ...names], { stdio: 'ignore' }) }

try {
  docker('run', '-d', '--name', REGISTRY, '-p', `127.0.0.1:${PORT}:5000`, 'registry:2@sha256:a3d8aaa63ed8681a604f1dea0aa03f100d5895b6a58ace528858a7b332415373')
  execFileSync('git', ['clone', '-q', root, folder], { stdio: 'ignore' })
  const version = git('rev-parse', 'HEAD')

  await step('one command publishes every image of a version', () => {
    for (const args of [['build', 'one'], ['join', 'one']]) execFileSync(process.execPath, ['scripts/images.mjs', args[0], IMAGES, version, ...args.slice(1)], { cwd: folder, stdio: ['ignore', 'ignore', 'pipe'] })
    forget()
    assert.deepEqual(ours(), [])
  })
  await step('a server takes them and builds nothing', async () => {
    must('setup', HOST)
    assert.match(readFileSync(inFolder('.env'), 'utf8'), /^IMAGES=ghcr\.io\/lucio-orlando\/rappenspalter$/m)
    change(/^IMAGES=.*$/m, `IMAGES=${IMAGES}`)
    appendFileSync(inFolder('.env'), `PROJECT=${PROJECT}\nHTTP_PORT=4959\nHTTPS_PORT=4958\n`)
    const out = must('start')
    assert.match(out, /ready-made images/i)
    for (const service of ['db', 'api', 'web', 'backup']) assert.equal(imageOf(service), `${IMAGES}:${service}-${version}`)
    assert.equal((await api('GET', '/auth/options')).status, 200)
    must('backup')
  })
  await step('what was changed here, or was never published, is built here', async () => {
    writeFileSync(path.join(folder, 'README.md'), 'changed\n')
    assert.match(must('update'), /built here/i)
    assert.equal(imageOf('api'), `${PROJECT}-api`)
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qam', 'test')
    assert.match(must('update'), /built here/i)
    git('checkout', '-q', version)
    must('update')
    assert.equal(imageOf('api'), `${IMAGES}:api-${version}`)
    // Without the setting everything stays as it was before there were any.
    change(/^IMAGES=.*\n/m, '')
    must('start')
    assert.equal(imageOf('api'), `${PROJECT}-api`)
    assert.equal((await api('GET', '/auth/options')).status, 200)
  })
} catch (error) {
  console.error(error.message, rappen('logs').out.slice(-2000))
  process.exitCode = 1
} finally {
  spawnSync('docker', ['rm', '-fv', REGISTRY], { stdio: 'ignore' })
  close()
  forget()
}
