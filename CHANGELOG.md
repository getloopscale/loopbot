# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `install.sh` installs or updates LoopBot on a Linux machine with Docker, with everything it keeps in `~/.loopbot`.
- The model is connected on screen, with a ChatGPT sign-in or a key from OpenRouter, OpenAI or Anthropic. It has to answer once before it is kept.
- The first bot is chosen by its job, with its first task ready to send.
- Each bot can have a computer: Chromium in a container of its own, which keeps its logins and opens public sites only.
- Only the owner gets in, by a link that works once.
