// /api/projects for the local e2e: built with the real loader from mocked GitHub (tests/fixtures.ts).
import { loadAll } from '../lib/github.mjs';
import { BACKLOG, BUILT, IDEAS, mockGithub, projectsJson } from '../tests/fixtures';

// BL-47: demo has open steps, alpha is all done, the dead tomb has a file too (it must not show).
const GO_PUBLIC_OPEN = 'Public name: Demo Live\nStatus: getting there\n\n## Steps\n\n- [x] Claude chat: check the rules\n- [ ] Owner: say go [notes: Why go]\n- [x] Owner: pick a name\n- [ ] Claude Code: build the launch page\n- [ ] Owner: post the link [notes: Gone heading]\n\n## Notes\n\n- Keep it small.\n\n## Why go\n\nBecause it is ready.\n\n## Later\n\nNot now.\n';
const GO_PUBLIC_BUILD = 'Public name: Zulu Live\nStatus: building\n\n## Steps\n\n- [ ] Claude Code: write the page\n';
const GO_PUBLIC_DONE = 'Public name: Alpha Live\nStatus: ready\n\n## Steps\n\n- [x] Owner: pick a name\n- [x] Claude Code: build it\n';

export async function fixtureData() {
  const { fetchImpl } = mockGithub({
    repos: [
      { name: 'demo', backlog_changed: '2026-11-16T10:00:00Z', created_at: '2025-01-01T00:00:00Z' },
      { name: 'broken', private: true },
      { name: 'bare' },
      { name: 'alpha', backlog_changed: '2026-11-17T10:00:00Z', created_at: '2024-01-01T00:00:00Z' },
      { name: 'tomb' },
      { name: 'zulu', backlog_changed: '2026-11-10T10:00:00Z', created_at: '2026-06-01T00:00:00Z' },
    ],
    files: {
      demo: { 'FEATURE_BACKLOG.md': BACKLOG, 'BUILT.md': BUILT, 'IDEAS.md': IDEAS, 'GO_PUBLIC.md': GO_PUBLIC_OPEN },
      alpha: { 'FEATURE_BACKLOG.md': '## Ready\n\n### AL-1 — Alpha item\n**In short:** Alpha gets a plain sentence.\nText.\n**Estimate:** build ~5 min · suite ~1 min\n\n### AL-2 — Odd estimate\n**Estimate:** soon-ish\n', 'GO_PUBLIC.md': GO_PUBLIC_DONE },
      zulu: { 'FEATURE_BACKLOG.md': '## Ready\n\n### ZU-2 — A very long title that keeps going well past the width of a narrow window so it has to wrap onto a second line\nText.\n', 'BUILT.md': '# Built — zulu\n\n## 2026-11-12\n- ZU-1 — Timed thing (v0.2.0) (took 25 min, suite 4 min)\n\n## 2026-10-01\n- CK-17 — Week view (v0.1.0)\n  The calendar shows one week at a time.\n','IDEAS.md': '# Ideas — zulu\n\nNone yet.\n', 'GO_PUBLIC.md': GO_PUBLIC_BUILD },
      tomb: { 'FEATURE_BACKLOG.md': '## Ready\n\n### TB-1 — Ghost feature\n**In short:** A ghost walks.\n', 'BUILT.md': '## 2026-11-12\n- TB-2 — Ghost built (v0.1.0)\n', 'GO_PUBLIC.md': GO_PUBLIC_OPEN },
      backlogkit: { 'UNASSIGNED_IDEAS.md': '# Unassigned ideas\n\n- U-1 — Orphan gadget for no repo (2026-11-18) [why: decision]\n' },
    },
    fails: { broken: 403 },
    projectsJson: projectsJson([
      { repo: 'demo', description: 'Demo app', url: 'https://demo.vercel.app', status: 'active', devices: ['desktop'] },
      { repo: 'broken', description: 'Locked away', url: null, status: 'active', devices: ['desktop'] },
      { repo: 'alpha', description: 'First by name', url: null, status: 'active', devices: null },
      { repo: 'tomb', description: 'Haunted app', url: null, status: 'dead', devices: null, killedBy: 'The ghost season ended.', diedOn: '2026-12-09' },
      { repo: 'zulu', description: 'Last by name', url: null, status: 'active', devices: null },
    ]),
  });
  return loadAll({ token: 'e2e-secret-token-value', fetchImpl });
}
