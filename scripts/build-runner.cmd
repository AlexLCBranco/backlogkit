@echo off
rem BL-52 / BL-55: builds the batches on BacklogKit's Run list, in that order, one new Claude Code session each. Double-click to start.
rem Repo folders: build-runner.config.json in this repo's root (copy build-runner.example.json).
rem --check (BL-58): only check the PC and save the check for BacklogKit (RUNNER_CHECK.md); starts no build session, a few seconds.
rem --install-button (BL-59): once, sets up the "Start the runner" button in BacklogKit on this PC (this Windows user only, no admin; nothing runs in the background). --remove-button takes it out.
rem Only one run at a time: a second start while a run is going starts nothing and says "A run is already going."
rem --dry-run: only show what it would build. --all: every buildable batch of every repo, in the site's order (--parallel: repos side by side).
cd /d "%~dp0.."
rem BL-66: the window's title says "Runner: finished" or "Runner: stopped" at the end (the runner leaves the word in .git).
del ".git\backlogkit-runner-end.txt" 2>nul
call npx tsx scripts/build-runner.ts %*
set "RUNNER_END=finished"
if errorlevel 1 set "RUNNER_END=stopped"
if exist ".git\backlogkit-runner-end.txt" set /p RUNNER_END=<".git\backlogkit-runner-end.txt"
title Runner: %RUNNER_END%
pause
