# LoopBot

A team of bots that works for you, built with [LoopZero](https://getloopscale.com). Each bot has a
job, a conversation, a memory and routines that run on a schedule. It can use your other apps and
answer you in Telegram, WhatsApp, Slack or Discord, and it asks you before it publishes a post, uses an app or sends something from
its browser. Send it a photo, a document or a voice message, and it can search the web. Bots pass tasks to each other, on a board you can see.

Everything is kept in files on this computer. There is no database to set up.

## Start

On a Linux machine with [Docker](https://docs.docker.com/engine/install/):

```bash
curl -fsSL https://github.com/getloopscale/loopbot/releases/latest/download/install.sh | sh
```

It prints a link. Open it, and that browser is yours. LoopBot then asks for two things:

1. **A model.** Sign in with a ChatGPT plan, or paste a key from OpenRouter, OpenAI or Anthropic. A free
   OpenRouter account works too, on its free models.
   Connect two accounts and you can choose a second model for when the first one fails or reaches its limit.
2. **A first bot.** Pick a job, change the first task if you want, and press Start.

On a remote server, LoopBot answers only on the server itself. Reach it through `ssh -L`, as the installer
shows, or put a proxy with HTTPS in front and install with `LOOPBOT_URL` set to its address.

Run the same command again to update to the newest release. Your data stays in `~/.loopbot`. To run another
version, set `LOOPBOT_IMAGE`: `ghcr.io/getloopscale/loopbot:0.3.1` is that release, and `:edge` is the last commit of `main`.

LoopBot starts the bots' computers through Docker, so its container can use Docker on your machine. Whoever
controls LoopBot controls that machine: keep the sign-in link to yourself.

## Connections

Each bot has its own, under **Connections**.

- **An account**: GitHub, Linear and Notion connect with one button and their own sign-in page. Gmail needs
  a Google app of your own, once; the screen shows the steps. For any other app, give its MCP address and,
  if it does not have a sign-in page, an access token. The bot gets the tools you see there and asks you before every use. A switch turns the question off for one app, and another only for the tools that read. Which ones read is the word of the app. A tool the app adds
  later stays out until you press restart.
- **A computer**: Chromium in a Docker container of its own, for sites that a plain read cannot open. You
  watch it live and take it over for a login or a captcha, and the login stays after a restart. It opens
  public sites only, never a service on your machine or network. Its image is
  downloaded when LoopBot starts. What a page is about to send, such as a form or an order, waits for your
  yes, and you see the address and the content first. Of a file you see its name and not what is in it. **Always allow** stops the question for that address.
  What a page tries to send by itself is stopped and listed there. While you have the browser, nothing is
  held.
- **Telegram, Slack and Discord**: make a bot there and paste what the service gives you. The screen links
  to the right page, and Slack's opens with the app filled in.
- **WhatsApp**: scan a code with the phone, as you do for WhatsApp Web. Use a number that is only for the
  bot: this way in is not official, and WhatsApp can block the number.
- **Your personal assistant**: OpenClaw, Hermes Agent, LoopClaw, or any other that speaks
  [A2A](https://a2a-protocol.org). Turn A2A on in the assistant, then give its address and the token you set
  there. The bot gives it work and brings back the answer, and asks you before each piece of work until you
  turn that off.

  | Assistant    | Where A2A is set                                                          | Address                  |
  | ------------ | ------------------------------------------------------------------------- | ------------------------ |
  | OpenClaw     | `channels.a2a` in `openclaw.json`, with a token for LoopBot               | `http://localhost:18789` |
  | Hermes Agent | the `a2a` platform of the gateway, with `A2A_PEER_TOKENS=loopbot:<token>` | `http://localhost:9900`  |
  | LoopClaw     | `LOOPCLAW_A2A_TOKEN`                                                      | where LoopClaw runs      |

In all four chat apps, the screen then shows a code. Send it to your bot: whoever does is its owner. It answers only
you, in direct messages, sends you what its routines find, and stays silent with anyone else.

## Files, voice and the web

Attach a file in the app, or send it in a chat app. A bot reads PDF, Word (`.docx`), CSV and text files up to 10 MB,
and looks at pictures when its model can. It does not read Excel files: save the sheet as CSV. Files stay in the bot's own folder until you delete the bot.

A bot can also run commands, in a container that has Python, Node and git. It uses them to work through a large file or to
make one for you, which then shows up next to its answer. Telegram, Slack and Discord get the file too. WhatsApp only gets a
note that it is on screen. A command sees the files of that bot and nothing else of your server, uses at most 1 GB of memory and one
processor, and has no internet, so it runs without asking you.

A voice message is turned into text with an OpenAI or OpenRouter key. A ChatGPT plan alone cannot do it, and the
bot says so.

Web search uses the ChatGPT plan or the OpenAI key you connected. On any other model a bot
does not search, and still opens the pages you name.

## Code

A bot with GitHub connected can change a repository. Ask it on screen or in a chat app, and say yes to the
request, which shows the repository and the whole task. [LoopCode](https://www.npmjs.com/package/lpzcode) then works
in a Docker container of its own and opens a pull request. You merge it. To change that pull request, ask for it
while it is open: the bot adds commits to the same one. It refuses a pull request it did not open.

That container has no network. What leaves it goes through a proxy that knows the job: GitHub takes reads of
that one repository, a push to the branch of the job and a pull request from it, and nothing else. It can also
reach the model, npm and PyPI. Your GitHub access and your model key stay outside, and the proxy adds them
to the requests it lets through.

## Skills

A skill says how you want a kind of work done, such as the way you sign a message. Write one under
**Profile**, or teach a bot in the conversation and it asks to save it. The whole team shares them.

## Routines from outside

A routine can also start from outside. Choose the link when you add one, and any program that sends a
`POST` to it starts the bot, which reads what was sent.

To run one bot on another model, choose it beside the message box, or write it under **Profile** as `provider/model`, such as
`openrouter/openai/gpt-4o-mini`. The provider has to be connected.

## Flows

A flow joins steps into work that repeats. The steps ask a bot, decide yes or no, wait for your OK, wait some time, or
send you the result through the chat apps of a bot. It starts when you run it, by the clock, or when a program sends a
`POST` to its link. Each step gets what the one before gave.

Your OK for a flow is given in LoopBot. The chat apps only tell you that it waits.

## Apps and cards

Ask a bot for an app and it builds a page you open under **Studio**. The page runs in a closed frame: it cannot read
LoopBot, your sign-in or other sites, and it keeps its own data on your server. Ask for a card and it goes to the
**Dashboard**.

## Where things are

| You want to change                             | Edit                                                            |
| ---------------------------------------------- | --------------------------------------------------------------- |
| the bots the app opens with, the gallery       | `src/shared/ready-made.ts`                                      |
| what every bot can do                          | `src/server/bots/tools.ts`                                      |
| the approvals, the prompt                      | `src/server/bots/agent.ts`                                      |
| the models on offer                            | `src/server/model/connection.ts`                                |
| where an approved post goes                    | `src/server/bots/posts.ts`                                      |
| where a routine's report also goes             | `src/server/bots/routines.ts`                                   |
| what the browser may send                      | `src/server/bots/browser-approvals.ts`                          |
| the tasks, the versions                        | `tasks.ts` and `team.ts`, beside it                             |
| the apps, the browser, the chat apps, the room | `apps.ts`, `browser.ts`, `channels.ts` and `room.ts`, beside it |
| the model and the image of a coding job        | `src/server/bots/code.ts`                                       |
| the accounts offered by name                   | `src/shared/ready-accounts.ts`                                  |
| the steps of a flow                            | `src/server/bots/flows.ts` and `src/shared/flows.ts`            |
| the apps and cards the bots make               | `src/server/bots/works.ts`                                      |
| the screen                                     | `src/app/`                                                      |

One agent serves the whole team, at `POST /api/agents/bot`. The conversation says which bot answers,
and the bot is read when each turn starts, so a change you save on screen applies to the next message.

## What is kept, and where

| What                                                                                                                              | Where                                            |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| bots, rules, memories, files, browsers, routines, flows, apps, tasks, skills, requests, posts, the keys of accounts and chat apps | `.data/bots/`, or the folder in `BOTS_DATA_DIR`  |
| what each turn used, for 30 days, without its words                                                                               | `.data/bots/`                                    |
| the pasted model key                                                                                                              | `.data/bots/model/`                              |
| conversations and the ChatGPT sign-in                                                                                             | `~/.loopzero/`, with the other LoopZero sessions |

The installer keeps all of it under `~/.loopbot`. `.data/` is out of git. Deleting a bot on screen deletes its conversation, memories, files, routines,
connections and browser. Published posts stay.

### Backups

An installed LoopBot makes a backup of itself every day in `~/.loopbot/backups` and keeps seven. The
team rules show the day of the last one, or why it failed. To go back to one, run the installer with
its name:

```bash
curl -fsSL https://github.com/getloopscale/loopbot/releases/latest/download/install.sh | LOOPBOT_RESTORE=2026-12-30 sh
```

What was there before the restore becomes a backup too, kept for a week, so you can undo it. WhatsApp
is not in a backup. A restore on the same machine keeps it connected. On another machine, scan its
code again.

The backups hold your sign-ins, unencrypted, and are on the same disk. Copy the folder to another
machine to survive the loss of this one.

## Limits to know about

- **Routines run while the app runs.** Its container starts again with the machine. A run
  missed while the app was closed is not made up for.
- **One owner.** Whoever opens a sign-in link is the owner, so do not share one. A link works once, for an
  hour. For another device, `docker kill --signal USR2 loopbot` prints a new one in `docker logs loopbot`. A
  browser stays signed in for 30 days.
- **Use HTTPS outside your own machine.** Put a proxy with a certificate in front, and set `LOOPBOT_URL`
  to its address so the link points there.
- **What the browser gate cannot see.** It holds every `POST`, `PUT`, `PATCH` and `DELETE`, and a `GET` whose
  address names an action, such as `/items/3/delete`. A site that acts on a plain address, such as `/go?id=3`,
  gets through. A live connection (WebSocket) is refused until you allow the site.
- **An app from the Studio has no public link.** Only you can open it. Its frame removes WebRTC from the page, which
  the browser itself has no rule to block, so do not put secrets in an app you did not ask for.
- **One process.** The files are not meant for several copies of the app at once.
- **Apps connect by address.** One that runs as a command has to be added in `src/server/bots/apps.ts`.
- **Reading is not held.** Opening a page sends its address to that site, without asking you. A page that tricks a bot
  could put something the bot knows into an address.
- **The spending limit is checked before a turn.** A turn that already started ends first, so the total can pass
  the limit by the cost of that turn. Turns on a plan have no price and do not count, nor does the work LoopCode does.
- **Autopilot removes the question.** With it on, `publish_post` runs without asking you.

## Work on it

```bash
pnpm install
pnpm dev          # Start with live reload
pnpm build        # Build for production
pnpm start        # Run the production build
pnpm test         # Run the tests
pnpm lint         # ESLint
pnpm typecheck    # TypeScript
```

## License

[Apache-2.0](LICENSE)
