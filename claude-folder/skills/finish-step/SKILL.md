---
name: finish-step
description: Finish a roadmap step - run all checks, look at the result in a browser, update the roadmap, publish the preview and report to Jay in detail.
---

# Finish a roadmap step

Use this when the work for a step in `ROADMAP.md` is done.

1. **Check the step's "Done when"** in `ROADMAP.md`, line by line. If one is not met, finish it
   first or tell Jay plainly which one and why.
2. **Run `npm run check`** (typecheck, tests, build). All must pass. If tests fail, re-run only the
   failing ones while fixing, then run `npm run check` once at the end.
3. **Look at it.** Serve the build (`npx vite preview`) and take screenshots of the main states of
   the new feature. Fix anything that looks wrong. A WebGL screenshot can be blank on the first
   try; retake it before assuming a bug.
4. **Commit** with a message that starts with the step, for example `Step 2: theatre map and
   coalition setup`, and lists what was added.
5. **Update `ROADMAP.md`**: set the step's status to "Built, waiting for your confirmation".
6. **Publish the preview** from `dist/` so Jay can open it without installing anything, and copy
   the code to Jay's folder `H:\command-operation\war-sim` (without `node_modules` and `dist`).
7. **Report to Jay in detail, in plain English:**
   - the preview link,
   - what to try, as a short list of things to click,
   - what is underneath (new files, tests),
   - each "Done when" line with how it was met,
   - anything not finished or not verified,
   - what the next step is. Then wait for Jay's confirmation.
