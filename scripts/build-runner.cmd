@echo off
rem BL-52: builds every repo's batches, one new Claude Code session per batch. Double-click to start.
rem Repo folders: build-runner.config.json in this repo's root (copy build-runner.example.json).
rem Add --parallel to build the repos side by side, --dry-run to only show what it would build.
cd /d "%~dp0.."
call npx tsx scripts/build-runner.ts %*
pause
