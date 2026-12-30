import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const execFileP = promisify(execFile)
const cliPath = fileURLToPath(new URL('../../src/cli.mjs', import.meta.url))

test('#12 cli formats 65 seconds as m:ss', async () => {
  const { stdout } = await execFileP(process.execPath, [cliPath, '65'])
  assert.equal(stdout, '1:05\n')
})

test('#12 cli formats hours', async () => {
  const { stdout } = await execFileP(process.execPath, [cliPath, '3661'])
  assert.equal(stdout, '1:01:01\n')
})

test('#12 cli errors without argument', async () => {
  await assert.rejects(
    execFileP(process.execPath, [cliPath]),
    (err) => {
      assert.equal(err.code, 1)
      assert.match(err.stderr, /usage/)
      return true
    },
  )
})

test('#12 cli errors on non-numeric argument', async () => {
  await assert.rejects(
    execFileP(process.execPath, [cliPath, 'abc']),
    (err) => {
      assert.equal(err.code, 1)
      assert.equal(err.stdout, '')
      assert.match(err.stderr, /usage/)
      return true
    },
  )
})
