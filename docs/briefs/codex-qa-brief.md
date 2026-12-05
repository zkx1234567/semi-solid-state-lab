# SolidLab — Codex round 2: physics QA of the 95 animation labs

You are reviewing the animation labs that Claude wrote for 格物 SolidLab (solid-state physics teaching site; see `docs/ARCHITECTURE.md`). Your round-1 work (phys.js, UI, tests) is already in place. **Do not commit.**

## Scope

Files under review (Claude-owned):

- `js/anim/labs-structure.js`, `labs-diffraction.js`, `labs-bonding.js`, `labs-phonons.js`, `labs-thermal.js`, `labs-metals.js`, `labs-bands.js`, `labs-magnetotransport.js`, `labs-dielectric.js`, `labs-magnetism.js`, `labs-supercond.js`, `labs-defects.js`, `labs-frontier.js`.
- The `labs-bl-*.js` files are ported from BandLab and were already reviewed there; check only that they load and run.

Each lab is `SolidLabs.define(id, {params, choices, model, init, step, draw, caption})`. The caption returns `[zh, en]`. The site promises 通俗易懂而且不失严谨 (accessible but rigorous).

## What to check, per lab

1. **Physics and formulas.** Check every formula, constant, material value and historical claim in the model, the plot titles and the captions (both languages). Examples:
   - BCS ratio 1.764.
   - Mollwo–Ivey constants.
   - Callister diffusion D₀/Q values.
   - LST values for NaCl, LiF and GaAs.
   - Bloch T^{3/2} coefficients for Fe and Ni.
   - Curie/Néel mean-field forms.
   - RKKY period for Fe/Cr.
   - dHvA neck/belly frequencies for Cu.
   - The Qi–Wu–Zhang Chern sign convention.
   - SSH winding.
   - Peierls energetics.
   - Anderson ξ ≈ 96(t/W)².
   - Two-site Hubbard double occupancy.
   - Kramers–Kronig integral.
   - Ising Tc and Onsager exponent.
   - Graphene v_F.
   - Abrikosov spacing.
   - Josephson 483.6 MHz/µV.
2. **Numerics.** Look for NaN or Infinity, division by zero at slider ends, branch errors (`Math.sqrt` of negatives, `atan2` order), sign errors, wrong units in labels, and wrong axis ranges that hide the interesting part.
3. **Consistency.** Where `SolidPhys` has an equivalent function, the lab's numbers should agree with it to plotting accuracy. Report any mismatches, and say which side is right.
4. **Captions.** Check that the zh and en captions say the same thing and that every number they print is computed, not hard-coded wrongly. Flag over-claims and outdated statements.
5. **Runtime.** Run `node tests/anim.smoke.js`; it must stay at 95/95 with 0 failing. Then do a browser pass. Use the dev server `python dev/serve.py` on port 8961 (or `file://`) with `dev/gallery.html?id=<id>&nav=0&t=<seconds>&p.<param>=<value>`. For every lab, check the default view plus the min and max of each slider, and look for console errors, blank panels, overlapping text, and anything drawn outside its panel. Headless Playwright is fine. Keep screenshots out of the repo, or delete them afterwards.

## What you may change

- Fix **clear-cut correctness bugs** directly in the lab files: wrong constants, wrong formulas, sign or unit errors, crashes, NaN, and badly chosen axis ranges.
- Keep each fix minimal and in the existing code style.
- Do **not** restyle, refactor or rewrite labs, and do not change the visual design.
- Anything debatable or larger goes in the report, not into the code.
- Do not touch `data/text.*.js`; they are generated.

## Deliverable

Write `docs/REVIEW-codex-labs.md` with:

- A table with one row per lab id. Columns: status (OK / fixed / issue), what you checked, what you changed (file:line), and open issues with a suggested fix.
- A short list of the most important open issues at the top.
- The final `node tests/anim.smoke.js` and `node tests/phys.test.js` results.
