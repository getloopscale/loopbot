// The first program of the container LoopCode works in. The container has no network: this opens the
// one way out, clones the repository and gives its place to LoopCode, whose input and output are the
// container's. Everything said on the way goes to stderr.
//
//   node enter.mjs <socket> <owner/name> <branch> <name of the author> <start|go-on>
import { spawn } from 'node:child_process'
import { createServer, connect } from 'node:net'

const [socket, repository, branch, author, how] = process.argv.slice(2)

const run = (command, args, output = 2) =>
  new Promise((done, failed) => {
    const child = spawn(command, args, {
      stdio: [output === 2 ? 'ignore' : 'inherit', output, 'inherit'],
    })
    child.once('error', failed)
    child.once('exit', (code) => done(code ?? 1))
  })

const git = async (...args) => {
  const code = await run('git', args)
  if (code !== 0) process.exit(code)
}

const wayOut = createServer((from) => {
  const to = connect(socket)
  from.pipe(to).pipe(from)
  from.on('error', () => to.destroy()).on('close', () => to.destroy())
  to.on('error', () => from.destroy()).on('close', () => from.destroy())
})
await new Promise((ready) => wayOut.listen(3128, '127.0.0.1', ready))

const { GITHUB_BASIC: placeholder } = process.env
await git(
  'config',
  '--global',
  'http.https://github.com/.extraHeader',
  `Authorization: Basic ${placeholder}`,
)
await git('config', '--global', 'user.name', author)
await git('config', '--global', 'user.email', 'bot@loopbot.invalid')
await git('clone', '--quiet', '--depth', '50', `https://github.com/${repository}.git`, '.')
if (how === 'go-on') {
  const there = `refs/remotes/origin/${branch}`
  await git('fetch', '--quiet', '--depth', '50', 'origin', `+refs/heads/${branch}:${there}`)
  await git('switch', '--quiet', '--create', branch, there)
} else await git('switch', '--quiet', '--create', branch)

process.exit(await run('lpzcode', ['acp'], 1))
