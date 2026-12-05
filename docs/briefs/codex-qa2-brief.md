# SolidLab — Codex round 3: close the open items from REVIEW-codex-labs.md

Your round-2 review (`docs/REVIEW-codex-labs.md`) left open issues in its last column. Now fix them. **Do not commit.**

## Ownership this round

You may edit only these files:

- `labs-structure.js`, `labs-diffraction.js`, `labs-bonding.js`, `labs-phonons.js`, `labs-thermal.js`, `labs-metals.js`, `labs-bands.js`, `labs-magnetotransport.js`, `labs-dielectric.js`, `labs-magnetism.js`
- `js/phys.js`, for the wigner_seitz vertex cleanup only.

Claude is editing `labs-defects.js`, `labs-supercond.js` and `labs-frontier.js` at the same time. **Do not touch those three files.** Do not touch `data/text.*.js` either.

## What to do

For every lab in your files that has an open issue in the report, close it. Choose the smallest change that makes the lab correct and honest.

1. **Label overlaps and clipping.** Fix every collision and overflow you reported:
   - Laue film labels (group coincident directions);
   - powder_xrd 420/331;
   - GaAs TO/LO in phonon_polariton (stagger them or add a narrow inset);
   - the exchange heatmap footer (reserve height);
   - covalent_bond coincident sp³ levels;
   - work_function barrier labels at F=0;
   - umklapp outlines past the drawing area;
   - amorphous_rdf particles straddling the box (clip or draw periodic images).
2. **Model-boundary qualifiers.** Where you said a picture is schematic or valid only in a limit, state it in the plot title or caption at the point of reading, in both zh and en.
   - Keep the wording short and plain; the site promises 通俗易懂而且不失严谨.
   - Examples: amorphous_rdf ("MC steps are sampling, not time"; quench alone does not prove a glass), metallic_bond (toy estimate), pauli_paramagnetism (relabel the Curie reference as independent spin-½ moments; −χ_P/3 only for the ideal free gas), flux_quantization (fluxoid; trapped flux → nΦ₀ when kinetic inductance is negligible), wiedemann_franz (κ_e), magnetic_domains (reversal analogy, no dipolar term), ising (finite-size), ferroelectricity (tie at coexistence; driven loop), fermi_surface (label "folding…" while the panel is empty), quasicrystal (title per tiling), brillouin_zones (estimate without a fixed ±3% bound).
3. **Small physics corrections where the fix is clear.** Examples:
   - exchange: remove the Gd point from the 3d Bethe–Slater axis.
   - work_function: mark the W−ΔW ≤ 0 branch as out of range.
   - umklapp: add a three-phonon energy-conservation check before calling a trial allowed.
   - electronic_heat: use the full Debye integral (SolidPhys) instead of T³ where the lab leaves the asymptotic regime.
   - elastic_constants / elastic_waves: use one shared ambient table, the SolidPhys values, so lab and library agree.
   - weiss_ferromagnet: find all fixed-point branches.
   - phonon_quanta: show an overflow count.
4. Anything that would need a full rewrite: leave it, and say why in the report.

Keep the existing code style and visual design. Captions return `[zh, en]` and must say the same thing in both languages. Never call `tr()` at module load.

## Verify

- `node tests/anim.smoke.js` must stay at 95/95 with 0 failing.
- `node tests/phys.test.js` must pass.
- Re-run your headless gallery sweep for the labs you touched: defaults plus slider endpoints, both languages, no console errors, no new overlaps. Keep screenshots out of the repo.

## Deliverable

Append a section `## Round 3 (closing open issues)` to `docs/REVIEW-codex-labs.md`. Give one row per lab you touched with what changed (file:line) and anything still open, then the final test results.
