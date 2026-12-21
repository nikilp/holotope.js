# The polar lab: can four axis readings miss the minimum?

Open the polar lab in the **Shape & measure** trail. Start with **Tilted cut**, radius **2.35**, shear **0**. The opening screen projects two 4D ellipsoids onto the same plane. Drag the white handle to change the normal. The gold and teal lines touch the ellipses. The distance is perpendicular to each line, not necessarily the distance to its point of contact. Select **Bodies** for two 3D central sections, each over its 4D shadow. They are independently fitted to the viewport. Rotating the camera changes neither object. Tipping the section chooses a new normal. The numbers integrate the *entire* solids.

1. Try X, Y, Z and W. The smallest of those four measurements is 1.6327. Select **Minimum**. The mixed direction reaches 1.5414, about 5.59% below the best axis. The four coordinates matter together.
2. Tap a visible face in either solid. Its parent 4D facet corresponds to the highlighted vertex of the opposite solid. The marker is a projection, so it need not lie in the other section. Taking a section and taking a polar do not generally commute.
3. Change shear. The axis readings can move while the extreme ratios and volume product stay put. A unit-determinant shear of the source requires the inverse transpose on the polar.
4. Choose **Equal cuts**. At radii 1, 2, 4 the unsheared body is a 16-cell, a 24-cell and a tesseract. The endpoints attain ratio 1. Symmetry makes every direction equally good here; there is no unique minimum axis. **Export JSON** records the inputs and the probe, including witnesses and numerical residual.

## What the test means

For a convex body K symmetric about the origin, the polar is the set of y satisfying x·y ≤ 1 for every x in K. Let A and B be the centered, **unnormalized** second-moment matrices of K and its polar at unit density. A is the integral of xxᵀ over K. Do not divide either matrix by mass. The proposed inequality is B ≥ cₙ A⁻¹ in positive-semidefinite order, where cₙ = 2^(2n+1) / [3 (n+2)!]. In 4D the constant is 32/135.

The probe reads (uᵀBu) / (cₙ uᵀA⁻¹u). With A = LLᵀ we diagonalize LᵀBL / cₙ and map each unit eigenvector v back to a direction proportional to Lv. This minimizes over all directions for the **computed matrix pair**, rather than sampling an angle grid. It does not establish that the result holds for all bodies. The minimum 1.5414 is above the proposed threshold of 1. Missing the minimum on the axes is not a counterexample.

The source before shear is the intersection of the unit cube, a weighted ℓ₁ ball and, in Tilted cut only, |2x + y − z + 3w| ≤ 3. Double W assigns weight 2 to |w|. Integer plane tests recover incidences, including coincident and merely tangent planes. They are exact within the input limits of intersectSlabs4. Positions, triangulation coordinates, slices, integration and spectral results are floating point. A small eigen residual tests the numerical diagonalization, not the entire calculation. The identity of an eigenvector in a tied eigenspace can change.

## How faithful are the views?

| View or readout | Mathematical source | What the picture or number actually tests |
| --- | --- | --- |
| Bodies | Standard polar definition | Holotope's own slabs, facets, projections and sections. They are neither figures nor a set of experimental data from the preprint. |
| Ellipsoids → Raw pair | Li, Wan & Zhang, §1 | E(K) = A^(1/2) B₂⁴ and E(K°) = B^(1/2) B₂⁴. Their volumes are ω₄ √det A and ω₄ √det B, with ω₄ = π²/2. The product is the inertia product. These raw ellipsoids do not have a proposed nesting order. |
| Ellipsoids → Containment | Conjecture 1 (1.5); Theorem 1.5 | The solid ellipse is the projection of E(K°), the dashed one that of √c E(K)°. The proposed inclusion over the whole space is equivalent to the matrix inequality. Taking determinants gives a necessary inertia product bound ω₄² c². A product alone cannot rule out a weak direction. |
| 4D → 6D | §9, (9.3), Lemma 9.2, (9.4)–(9.6) | A worked example of a step for bodies invariant under independent coordinate reflections, evaluated by slicing. Not the general proof, the equality classification or a picture of all six coordinates. |
| Body product | OpenAI, problem 087, symmetric Mahler statement | The ordinary product is compared with 4⁴/4! = 32/3. No Lean proof is executed. The nonsymmetric optimization, symplectic result and equality classification are not modeled. |

For any direction u in a projection plane, the maximum of u·x is unchanged by orthogonal projection. For E(K) that support is √(uᵀAu), and for E(K)° it is √(uᵀA⁻¹u). The squared ratio of gold to teal support in **Containment** is the probe. The drawing uses a Cholesky factor of the restricted shape matrix; its image of the disk is the same ellipse as with the symmetric square root. Each plane contains the starting direction and a perpendicular supplied by the frame. Turning the probe sweeps that plane; changing the starting direction can also change the plane. The displayed axes of the plot are not necessarily X and Y. The projected pair shares a scale that refits on changes to the plane or body.

## Following one step of the proof

Choose **4D → 6D**, **Equal cuts**, radius **4**. A 4D cube becomes a 6D cube of volume 64. Its polar is a 6D cross-polytope of volume 4/45. Change to **Double W**, radius **2.35** and compare W with X. These are independent, unsheared examples. Given a selected coordinate i:

1. Retain the three other coordinates, replacing coordinate i by three variables z. The lifted body accepts a point if replacing z by its maximum absolute coordinate yields a point of K. For the polar, use the sum of absolute coordinates instead. The polar identity is supplied by Lemma 9.2; the lab does not establish it by constructing the entire 6D polar.
2. Let f(r) be the 3-volume of the original section at height r. The extra variables fill cubes or octahedra of radius r, with volumes 8r³ and 4r³/3. Their derivatives multiply f(r) in the two graphs. Each uses its own section function, horizontal extent and vertical scale. Screen areas are not comparable. Integrating from zero gives 12 times the body's moment or twice the polar's moment, because the full moment integrates r²f(r) over both signs.
3. Compare the computed 6D volumes to the independent 4D boundary moments. A closed convex triangulation supplies cubic section profiles between successive vertex heights. Four interior Gauss nodes reconstruct each cubic; a three-node rule integrates the degree-five shell contributions slab by slab. The curves are sampled for display only. The calculations share the same input triangulations, so agreement cannot exclude a common input error.
4. The ordinary unconditional 6D Mahler bound is 4⁶/6! = 256/45. Divide by 12 × 2 to get 32/135. Odd cross terms vanish by independent sign symmetry, so the coordinate bounds imply the full matrix inequality in these coordinates. The paper transfers the result to linear images; the worked computation stays in the diagonal frame.

## Reading

- [Li, Wan and Zhang, Volume inequalities and matrix Mahler conjectures for inertia ellipsoids](https://arxiv.org/abs/2612.28784), 17 December 2026, preprint. See Conjecture 1 and Theorem 1.5. The authors establish the inequality for linear images of unconditional bodies (in particular, the first two families here). The extra oblique constraint preserves central symmetry but can break independent coordinate sign symmetry. The lab makes no claim about whether an individual tilted example admits another unconditional coordinate system.
- [OpenAI mathematics collection, problem 087](https://github.com/openai/math/blob/main/lean/docs/087.md). Related Mahler work and a different type of evidence: formal verification. The matrix experiment above is based on the Li–Wan–Zhang preprint, not a claim that an AI proved the general conjecture.
