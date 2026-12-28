# LoopBot

A team of bots that works for you, built with [LoopZero](https://getloopscale.com). Each bot has a
job, a conversation, a memory and routines that run on a schedule. It can use your other apps and
answer you in Telegram, and it asks you before it publishes anything.

Everything is kept in files on this computer. There is no database to set up.

## Start

```bash
# 1. Install dependencies
pnpm install

# 2. Add a model key (OpenRouter, Anthropic or OpenAI)
cp .env.example .env && $EDITOR .env

# 3. Open the team
pnpm dev
```

With a ChatGPT plan you need no key: run `npx loopzero auth login openai` and set `LLM_MODEL` as
`.env.example` shows.

The terminal prints a sign-in link. Open it, and that browser is yours.

The app opens with three bots. Try this:

1. Open **Quill** and write "publish it". The bot shows the post and waits for your answer.
2. Open **Scout**, go to **Routines** and press run on a new one, such as "Tell me what is new".
3. Tell any bot something about you. It appears under **Profile**, where you can correct or delete it.
4. Open the **Team room** and ask everyone at once, or write `@Scout` to hear only one of them.

## Connections

Each bot has its own, under **Connections**.

- **An app**: give its MCP address and, if it needs one, an access token. The bot gets the tools you see
  there and asks you before every use. A switch turns the question off for one app. A tool the app adds
  later stays out until you press restart.
- **A computer**: Chromium in a Docker container of its own, for sites that a plain read cannot open. You
  watch it live and take it over for a login or a captcha, and the login stays after a restart. It opens
  public sites only, never a service on your machine or network. It needs Docker, and the first start builds
  the image, which takes some minutes.
- **Telegram**: write `/newbot` to [@BotFather](https://t.me/BotFather) and paste the token it gives you.
  Then write to your bot: it answers with your id, which you save on the same screen. From there on it
  answers only you, and sends you what its routines find.

A routine can also start from outside. Choose the link when you add one, and any program that sends a
`POST` to it starts the bot, which reads what was sent.

To run one bot on another model, write it under **Profile** as `provider/model`, such as
`openrouter/openai/gpt-4o-mini`. The provider needs its key in `.env`.

## Where things are

| You want to change                        | Edit                                                            |
| ----------------------------------------- | --------------------------------------------------------------- |
| the bots the app opens with, the gallery  | `src/shared/ready-made.ts`                                      |
| what every bot can do                     | `src/server/bots/tools.ts`                                      |
| the model, the approvals, the prompt      | `src/server/bots/agent.ts`                                      |
| where an approved post goes               | `src/server/bots/posts.ts`                                      |
| where a routine's report also goes        | `src/server/bots/routines.ts`                                   |
| the apps, the browser, Telegram, the room | `apps.ts`, `browser.ts`, `telegram.ts` and `room.ts`, beside it |
| the screen                                | `src/app/`                                                      |

One agent serves the whole team, at `POST /api/agents/bot`. The conversation says which bot answers,
and the bot is read when each turn starts, so a change you save on screen applies to the next message.

## What is kept, and where

| What                                                                                  | Where                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------ |
| bots, rules, memories, routines, open requests, posts, tokens of apps and of Telegram | `.data/bots/`, or the folder in `BOTS_DATA_DIR`  |
| conversations                                                                         | `~/.loopzero/`, with the other LoopZero sessions |

`.data/` is out of git. Deleting a bot on screen deletes its conversation, memories, routines and
connections. Published posts stay.

## Limits to know about

- **Routines run while the app runs.** Keep `pnpm start` running to have them on time. A run
  missed while the app was closed is not made up for.
- **One owner.** Whoever opens a sign-in link is the owner, so do not share one. A link works once, for an
  hour. For a new one, start LoopBot again. A browser stays signed in for 30 days.
- **Use HTTPS outside your own machine.** Put a proxy with a certificate in front, and set `LOOPBOT_URL`
  to its address so the link points there.
- **One process.** The files are not meant for several copies of the app at once.
- **Apps connect by address.** An app that asks you to sign in through the browser (OAuth), or that runs
  as a command, has to be added in `src/server/bots/apps.ts`.
- **An approval is answered in the app.** In Telegram the bot says it is waiting.
- **Autopilot removes the question.** With it on, `publish_post` runs without asking you.

## Commands

```bash
pnpm dev          # Start with live reload
pnpm build        # Build for production
pnpm start        # Run the production build
pnpm test         # Run the tests
pnpm lint         # ESLint
pnpm typecheck    # TypeScript
```
