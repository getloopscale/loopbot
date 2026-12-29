# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `install.sh` installs or updates LoopBot on a Linux machine with Docker, with everything it keeps in `~/.loopbot`.
- The model is connected on screen, with a ChatGPT sign-in or a key from OpenRouter, OpenAI or Anthropic. It has to answer once before it is kept.
- The first bot is chosen by its job, with its first task ready to send.
- Each bot can have a computer: Chromium in a container of its own, which keeps its logins and opens public sites only.
- Only the owner gets in, by a link that works once.
- What a page in a bot's browser is about to send waits for the owner: a form, a post, an order, a deletion. The owner sees the address and the content, and lets it go once, always allows it, or says no. What pages try by themselves is stopped and listed under Connections.
- A task board shows who does what. A bot can hand a task to another, and a task goes on after a restart without repeating what was done.
- Saving a bot's profile makes a version, and any earlier version can be used again.

### Changed

- Profiles of bots are kept in `agents.db`. Bots made with 0.1.0 have to be made again.
- A bot goes on in the browser tab it left, and the image of the browser is downloaded when the app starts.

### Fixed

- The reply no longer shows the model's reasoning while it is written.
