# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.4] - 2027-01-01

### Security

- The image no longer carries a changelog of `loopzero-gateway` that showed a real phone number and WhatsApp account id as examples. They belong to the maintainer, not to anyone who uses LoopBot.

## [0.3.3] - 2027-01-01

### Fixed

- Slack takes files. The app LoopBot fills in there did not ask for permission to read or send one, so a document never went through in either direction. If you connected Slack before, open your app on api.slack.com, add `files:read` and `files:write` under OAuth & Permissions, and install it again.

## [0.3.2] - 2027-01-01

### Added

- WhatsApp carries files both ways. A photo or document you send there reaches the bot, which used to ignore it without a word, and a file the bot makes arrives in the chat instead of a note that it is on screen.

### Fixed

- A file sent to a chat app has its real type, so a phone knows which app opens it.

### Security

- The log of LoopBot no longer has the numbers, names and groups of your WhatsApp contacts. An update replaces the container, and the old log goes with it.
- The parser of the pages a bot reads is updated past a known hole that a page could use to stall it.

## [0.3.1] - 2026-12-31

### Fixed

- A bot asked to change a repository goes on until its pull request is open. LoopCode could stop after saying it was about to open it, and the bot began again from nothing and asked for another yes. In our trial with one small model, 6 of 8 jobs stopped that way, and all 8 end in a pull request now.

## [0.3.0] - 2026-12-31

### Added

- A menu leads to every place of the app: bots, tasks, schedule, files, usage, gallery and settings, each with its name. On a phone it is a bar along the bottom.
- The list of bots can be searched, shows only the ones with something for you, and has the job of each bot beside its name. The team room is its first conversation.
- Schedule shows what the whole team does next, by day, and how the last runs went.
- Files shows every file you gave a bot and every one a bot made.
- Usage shows what the team used in the last 30 days, bot by bot.
- A panel beside the conversation has the browser of the bot, its open tasks, its routines and its files.
- Flows join steps into work that repeats: ask a bot, decide yes or no, wait for your OK, wait some time, send you the result. You draw one on a canvas, and it starts by hand, by the clock or by a call to its link. A flow cut by a restart goes on from where it was.
- Studio keeps the small apps your bots build for you, such as a tracker or a calculator. You open and use them inside LoopBot, and what you type in one is kept.
- Dashboard has the cards you asked your bots for, with charts and numbers, and what waits for you.
- A bot can have more than one conversation at the same time, each with its own name.
- Bots go into folders in the list.
- You can react to a message, and pin the ones you want to find again.
- The model of a bot can be changed from its conversation.
- The address of the page says where you are, so Back, a reload and a bookmark open the same place.

### Changed

- Hours are written on 24 hours everywhere, as the routines already wrote theirs.

### Fixed

- A bot asked to watch something until it happens keeps looking. It could choose a time that comes only once, look at that time, and stop without a word: in our trial, 4 of 8 watches ended that way.
- What a bot said in the first 30 seconds after a crash is in its conversation. It was answered but not written when the crash came in the middle of a write.

## [0.2.1] - 2026-12-31

### Changed

- A bot adds up the tables its browser showed, also behind a sign-in, in code that gets the rows from the page. It used to copy the numbers by hand and lose rows: in our trial with a table of three pages, 8 of 10 answers were wrong while it could still copy, and 1 of 25 since.

### Fixed

- What a script of a bot read on a page can no longer make the bot remember something by itself, as with everything else it reads outside.
- What a restore set aside is deleted after a week, as the daily backups are. It stayed on the disk for good, sign-ins included (#1).
- A bot no longer asks before Cloudflare's own measurements leave a page. Every order on such a site began with a question about telemetry. They are stopped and listed with what pages tried by themselves.

## [0.2.0] - 2026-12-30

### Added

- `install.sh` installs or updates LoopBot on a Linux machine with Docker, with everything it keeps in `~/.loopbot`.
- The model is connected on screen, with a ChatGPT sign-in or a key from OpenRouter, OpenAI or Anthropic. It has to answer once before it is kept.
- The first bot is chosen by its job, with its first task ready to send.
- Each bot can have a computer: Chromium in a container of its own, which keeps its logins and opens public sites only.
- Only the owner gets in, by a link that works once.
- What a page in a bot's browser is about to send waits for the owner: a form, a post, an order, a deletion. The owner sees the address and the content, and lets it go once, always allows it, or says no. What pages try by themselves is stopped and listed under Connections.
- A task board shows who does what. A bot can hand a task to another, and a task goes on after a restart without repeating what was done.
- Saving a bot's profile makes a version, and any earlier version can be used again.
- GitHub, Gmail, Linear, Notion and any other MCP app connect by signing in, without a token to paste.
- A bot talks to its owner in WhatsApp, Slack and Discord too, next to Telegram. The screen shows a code, and whoever sends it to the bot is its owner. Anyone else gets no answer. An answer quotes the message it is for, except on Slack, which has no quotes.
- What waits for your yes can be answered in the chat app: the bot shows the question and what it is about, and you answer yes or no. Its result comes back to the message that asked for it, also when you said yes in the app or LoopBot restarted meanwhile.
- A bot with GitHub connected can change a repository: LoopCode does the work in a container with no network but a proxy, and opens a pull request from a branch of its own. It can go on with a pull request it opened. The conversation shows each step and lets you stop it, and work cut by a restart goes on and ends in one pull request.
- A bot can give work to a personal assistant you run, such as OpenClaw, Hermes Agent, LoopClaw or any other that speaks A2A, and bring back its answer. It asks you first, and the conversation shows what it asked.
- A bot works out sums and comparisons in code, for example over a CSV file on a page, in an engine that reaches public pages and nothing of your machine.
- Skills say how you want a kind of work done. The whole team shares them, each bot can do without one, and a bot can write one you teach it, after your yes.
- Profile shows what a bot used in the last 30 days: turns, tokens and, when the model has a price, the cost, down to fractions of a cent.
- A bot takes photos, documents and voice messages, in the app and in Telegram, WhatsApp, Slack and Discord. It reads PDF, Word, CSV and text files, and looks at pictures when its model can. In the app, the microphone writes what you say in the message field, for you to check before sending. Voice needs an OpenAI or OpenRouter key.
- A bot searches the web. On a ChatGPT plan or an OpenAI key there is nothing to set up.
- A second model can take over when the first one fails, for example when a plan reaches its limit. You choose it where you choose the model.
- A bot's face shows what it is doing while it works, such as searching, reading a page or asking a teammate, in the team list and in the conversation.
- An app can be read without asking you each time, while everything that changes something still waits. You turn it on for each app.
- A limit on what the team may cost in 30 days. At the limit no bot starts a new turn until you raise it.
- A bot can run commands on a computer of its own, with Python and Node, and give you the files it makes. A command sees only the files of that bot and has no internet.
- LoopBot keeps a backup of each of the last seven days, and `LOOPBOT_RESTORE` puts one back when you run the installer.
- Ask a bot in the conversation to remind you, to repeat something or to watch for something, and it makes the routine. One that waits for a single thing, such as an item back in stock, ends by itself after telling you. Only your own messages can make or end a routine, and not after the bot read something from outside in the same turn.

### Changed

- Profiles of bots are kept in `agents.db`. Bots made with 0.1.0 have to be made again.
- Telegram has to be connected again: you send the bot the code on screen, where you gave your Telegram id.
- A bot goes on in the browser tab it left, and the image of the browser is downloaded when the app starts.

### Fixed

- Deleting a bot also deletes its browser with every login in it, and the files you sent it.
- A page, a file or an app can no longer make a bot remember something by itself. A bot that read something from outside says what it would like to keep, and keeps it once you agree.
- A routine that needs your yes waits for it and goes on after it. It used to fail.
- A bot in the team room that needs your yes answers after it, and the others go on meanwhile.
- A bot can ask a teammate while it answers a question or a routine. Only two bots that would wait for each other are refused.
- What a bot knows is only what the Profile shows. Short summaries of each conversation were also kept, where you could not see them.
- A bot sees its browser's screen. The picture was turned into text on the way to the model.
- Signing in to a new installation no longer waits, on an empty page, for the download of the bots' computer. That download now starts after the first answer.
- An answer cut by a crash goes on as soon as the server is back. It used to wait up to a minute, and a message sent meanwhile was refused. Now that message waits its turn.
- A bot no longer stays stuck on "working" after the server is killed in the middle of its turn and started again.
- A link or a block of code in an answer no longer shows its Markdown in Telegram, WhatsApp and Slack.
- The bot's answers reach the WhatsApp chat you have with yourself, where they were lost.
- WhatsApp finishes linking after the scan, where the phone could show a connection error. A dropped connection comes back by itself, and one ended on the phone shows as closed.
- A bot follows a memory you corrected on screen. It used to answer from the older message in the conversation.
- A bot whose saved face can no longer be drawn gets a new one, where it took the whole screen down.
- The reply no longer shows the model's reasoning while it is written.
- The list of bots says a bot is working while it answers you on screen. It said so only for routines, teammates and chat apps.
- A request with a long line keeps its buttons on screen, and shows the whole line.
- `install.sh` says LoopBot is running once it answers, where the link could open a page that was not there yet.
- A bot you said no to tells you in plain words what it did not do.
- A finished task no longer goes back to the bot over a fact its judge could not see, which made the bot do it again.
- The measurements a page sends about itself, such as those of GitHub, are dropped without asking you.
