# Runner status

What the build runner on the PC last reported. The runner writes this file (when a run starts, when a batch starts,
every 10 min while a batch builds, when a batch ends, when the run ends); BacklogKit shows it in the Run list box.
Names, IDs, versions and times only.

Run: ended
Started: 2026-12-26T19:12:41.144Z
Updated: 2026-12-27T08:15:15.729Z
Ended: 2026-12-27T08:15:15.729Z
Session time limit: 180 min
Saved every: 10 min while a batch builds
Last sign of life: 2026-12-27T07:30:04.324Z

- bettracker Batch A: BT-231, BT-232, BT-233 (guess 80 min, took 35 min) → built: 0.286.0
- bettracker Batch B: BT-234, BT-235, BT-236 (guess 80 min, took 45 min) → built: 0.289.0
- bettracker Batch C: BT-237, BT-238 (guess 110 min, took 27 min) → built: 0.291.0
- bettracker Batch D: BT-239, BT-240, BT-241 (guess 180 min, took 101 min) → built: 0.294.0
- bettracker Batch E: BT-242, BT-243, BT-244, BT-245 (guess 130 min, took 31 min) → built: 0.298.0
- bettracker Batch F: BT-246, BT-247 (guess 170 min, took 40 min) [not built: BT-247; built: BT-246] → stopped: GitHub's CI run for v0.299.0 finished green, so BT-246 is fully closed out. BT-247 is still the only item left in Batch F. [claude-code:unrecognized_model] {"model":"claude-opus-5-6","query_source":"…
- calendarkit Batch AD: CK-184 (guess 50 min, took 59 min) → built: 1.223.0
- calendarkit Batch AE: CK-185, CK-186 (guess 60 min, took 71 min) → built: 1.225.0
- calendarkit Batch AF: CK-187, CK-188 (guess 95 min, took 64 min) → built: 1.225.2
- calendarkit Batch AG: CK-189, CK-190 (guess 75 min, took 78 min) → built: 1.227.0
- gauntlet Batch A: GT-128, GT-129 (guess 90 min, took 69 min) → built
- gauntlet Batch B: GT-130, GT-131, GT-132 (guess 135 min, took 75 min) → built
- gauntlet Batch C: GT-133 (guess 35 min, took 87 min) [not built: GT-133; built: GT-134, GT-135] → stopped: …s as not passed: the 12 failures were all known before this batch. - **Fixed on the way:** "2 +1" was too wide for the game bar; a test caught it before the push. The bets test that had failed since…
