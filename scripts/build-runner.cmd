@echo off
rem BL-52 / BL-55: builds the batches on BacklogKit's Run list, in that order, one new Claude Code session each. Double-click to start.
rem Repo folders: build-runner.config.json in this repo's root (copy build-runner.example.json).
rem --check (BL-58): only check the PC and save the check for BacklogKit (RUNNER_CHECK.md); starts no build session, a few seconds.
rem --dry-run: only show what it would build. --all: every buildable batch of every repo, in the site's order (--parallel: repos side by side).
cd /d "%~dp0.."
call npx tsx scripts/build-runner.ts %*
pause
