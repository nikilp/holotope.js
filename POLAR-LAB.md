# The polar lab: can a point fit both shadows and still miss the body?

Open **Shape & measure → The polar lab → 6D explorer**. Two dots together describe a single six-coordinate point. In the starting frame the left dot sets X, Y, Z; the right sets U, V, T. Each filled shape answers “where can this dot go if the other stays fixed?” Its dashed shadow answers “where could it go if the other could move anywhere?” They are 3D regions, drawn by a further camera projection onto the screen. A dot can appear to overlap a face at the wrong depth. Check the gauge for the full 6D answer.

1. Select **Try a hidden miss**. Each dot fits its own shadow. Yet in Double W the coordinate tests are |coordinate| ≤ 1 and |X| + |Y| + |Z| + 2 max(|U|,|V|,|T|) ≤ 2.35. Together they give 1.30 + 2 × 0.72 = 2.74, outside. Move U towards zero: at 0.525 the point touches the boundary; at 0.50 it is inside. The left slice grows while the right slice stays put. Sweep U to watch the left slice vanish and return.
2. Tap a solid face to put the point on the boundary. Drag a dot in its screen plane or use the sliders to control depth. **Mixed** changes the two sets of axes, not the 6D point. The volumes can change; the gauge cannot. Drag empty space to change only the drawing. The three independent pair rotations are a subset of 6D orientations.
3. Choose **Polar**. The same radius calculation now uses the sum of absolute values, and the source is the 4D polar. In **Aligned**, compare the right-hand cube and octahedron at **Center**. Try a different axis to replace. The original coordinate order below the views remains meaningful in a mixed frame.
4. **See shell integral** marks the corresponding radius on the graph, rounded to the nearest 1% of the chosen support and clamped at the end. The graph and explorer share their family, cut and axis. Choose **Lift →** or **Polar →** to open the slice at the displayed fraction with the inserted triple (r,0,0) and the other coordinates zero. Compare the left slice volume with “section” on the graph, not the weighted curve height.

## From the definition to the picture

The construction uses unsheared, independently sign-symmetric inputs. For every 4D generating point (x,t), append to x the vertices of a cube of radius |t| for the lifted body, and use the polar's generators and an ℓ₁ ball of radius |t| for its lift. Take convex hulls. Reflection symmetry makes the construction exact: every generating fibre belongs to the lift, and any convex combination producing (x,r) with r ≥ 0 can supply a block of norm at most r because the weighted sum of absolute heights is at least r. Redundant generators are allowed.

The library's polarChart3 takes a known polar pair and an orthonormal frame. For an opposite generator with frame coordinates (a,b) and fixed hidden triple h, it clips the visible coordinates x against a·x ≤ 1 − b·h. For shadows it uses the identity (projection of K)° = central section of K° in the visible subspace. Swapping the triples gives the other view. Empty, point, segment and planar sections all have zero 3-volume. The gauge is the largest 6D dot product against the opposite generators, with a display tolerance of 10⁻⁸ around one. Clipping uses floating point; very thin features can merge. The lab does not independently solve for a 6D polar from a single point cloud.

### Check a point from an export

The explorer calls `chart.gaugeAt(point)` in the original coordinates. It
returns the largest dot product and the zero-based index of the first opposite
generator that attains it. The generator number on screen starts at one.
Changing the observer preserves both the point and this witness.

Choose **Try a hidden miss**. The weighted sum is 2.74, larger than the
allowed 2.35. Lower U from 0.720 to 0.500 and the same sum becomes 2.30.
To check any downloaded explorer observation, use the `view` in its JSON.

```js
const { side, index } = view.gaugeWitness;
const normal = view.generators[side].slice(6 * index, 6 * index + 6);
const dot = normal.reduce((sum, x, i) => sum + x * view.point[i], 0);
console.log(dot, view.gauge);
```

This checks the named constraint. To verify maximality, repeat the dot product
for every six-number row on that side. At a tie, several rows can attain the
same value.

## Finding a direction the four axes miss

Choose **Ellipsoids**. Its controls are shared with **Bodies** and separate from the shell experiment. Start with **Tilted cut**, radius **2.35**, shear **0**. This screen projects two 4D ellipsoids onto the same plane. Drag the white handle to change the normal. The gold and teal lines touch the ellipses. The distance is perpendicular to each line, not necessarily the distance to its point of contact. Select **Bodies** for two 3D central sections, each over its 4D shadow. They are independently fitted to the viewport. Rotating the camera changes neither object. Tipping the section chooses a new normal. The numbers integrate the *entire* solids.

1. Try X, Y, Z and W. The smallest of those four measurements is 1.6327. Select **Minimum**. The mixed direction reaches 1.5414, about 5.59% below the best axis. The four coordinates matter together.
2. Tap a visible face in either solid. Its parent 4D facet corresponds to the highlighted vertex of the opposite solid. The marker is a projection, so it need not lie in the other section. Taking a section and taking a polar do not generally commute.
3. Change shear. The axis readings can move while the extreme ratios and volume product stay put. A unit-determinant shear of the source requires the inverse transpose on the polar.
4. Choose **Equal cuts**. At radii 1, 2, 4 the unsheared body is a 16-cell, a 24-cell and a tesseract. The endpoints attain ratio 1. Symmetry makes every direction equally good here; there is no unique minimum axis. **Export JSON** records the inputs and the probe, including witnesses and numerical residual.

The normal u and its negative specify the same central slice. During edits the probe now tracks the nearest orientation of its extreme direction and carries the in-plane axes with it. This stabilizes the view without averaging the moments or changing the optimizer. At a multiple extreme, use the previous direction projected into the extreme subspace when possible. A genuine change of minimizing line can still be fast. **Hold normal** fixes the viewing frame while changing the cut or shear. The live probe ratio may then differ from the minimum. Selecting a new direction releases the hold.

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
| 6D explorer | §9, Lemma 9.2 plus orthogonal projection and half-space clipping | The actual lifted pair for the selected example. The linked views, point, gauge and rotations are Holotope experiments, not figures from the paper. |
| Body product | OpenAI, problem 087, symmetric Mahler statement | The ordinary product is compared with 4⁴/4! = 32/3. No Lean proof is executed. The nonsymmetric optimization, symplectic result and equality classification are not modeled. |

For any direction u in a projection plane, the maximum of u·x is unchanged by orthogonal projection. For E(K) that support is √(uᵀAu), and for E(K)° it is √(uᵀA⁻¹u). The squared ratio of gold to teal support in **Containment** is the probe. The drawing uses a Cholesky factor of the restricted shape matrix; its image of the disk is the same ellipse as with the symmetric square root. Each plane contains the starting direction and a perpendicular supplied by the frame. Turning the probe sweeps that plane; changing the starting direction can also change the plane. The displayed axes of the plot are not necessarily X and Y. The projected pair shares a scale that refits on changes to the plane or body.

## Following one step of the proof

Choose **4D → 6D**, **Equal cuts**, radius **4**. A 4D cube becomes a 6D cube of volume 64. Its polar is a 6D cross-polytope of volume 4/45. Change to **Double W**, radius **2.35** and compare W with X. These are independent, unsheared examples. Given a selected coordinate i:

1. Retain the three other coordinates, replacing coordinate i by three variables z. The lifted body accepts a point if replacing z by its maximum absolute coordinate yields a point of K. For the polar, use the sum of absolute coordinates instead. The polar identity is supplied by Lemma 9.2; the lab does not establish it by constructing the entire 6D polar.
2. Let f(r) be the 3-volume of the original section at height r. The extra variables fill cubes or octahedra of radius r, with volumes 8r³ and 4r³/3. Their derivatives multiply f(r) in the two graphs. Each uses its own section function, horizontal extent and vertical scale. Screen areas are not comparable. Integrating from zero gives 12 times the body's moment or twice the polar's moment, because the full moment integrates r²f(r) over both signs.
3. Compare the computed 6D volumes to the independent 4D boundary moments. A closed convex triangulation supplies cubic section profiles between successive vertex heights. Four interior Gauss nodes reconstruct each cubic; a three-node rule integrates the degree-five shell contributions slab by slab. The curves are sampled for display only. The calculations share the same input triangulations, so agreement cannot exclude a common input error.
4. The ordinary unconditional 6D Mahler bound is 4⁶/6! = 256/45. Divide by 12 × 2 to get 32/135. Odd cross terms vanish by independent sign symmetry, so the coordinate bounds imply the full matrix inequality in these coordinates. The paper transfers the result to linear images; the worked computation stays in the diagonal frame.

## How to check a change

A picture can look right with a wrong normalization or an exchanged axis. Use the
following checks when changing the lab or promoting another measurement into a
package. The examples exercise the implementation with finite inputs. They
do not establish the general matrix conjecture.

| Claim and assumptions | Independent check | Mistake the check catches |
| --- | --- | --- |
| At unit density the input to the matrix comparison is the centered integral. | For the 4-cube of half-width 1 and its polar the diagonal entries are 16/3 and 2/45. Their product is 32/135. The cube's normalized covariance has diagonal 1/3. | Passing covariance divided by mass to the spectral comparison. |
| For a body invariant under independent coordinate reflections the lift uses a maximum on the body and a sum on its polar. | Replace Y in a box of half-widths (1, 2, 3, 5). The lifted widths are (1, 3, 5, 2, 2, 2). Fixing (0.1, −0.2, 0) leaves 40% of the polar's weighted sum budget. The remaining octahedron has volume 8 × 0.4³ / (6 × 15). | Always replacing W, interchanging the norms, or ignoring the fixed coordinates. |
| A 3D shadow uses all source points. | For a rotated 6-cube, sum the absolute determinants of every triple of projected edge vectors. The central section in the test frame is smaller. | Substituting a central section for a projection. |
| A shear of the body requires the inverse transpose on its polar. | Check the spectrum and volume product in both frames. Exclude the sheared and tilted families from the coordinate lift in this lab. | Applying the same shear to both sides or silently reflecting a new body. |

Run the [chart tests](packages/core/test/polar-chart.test.ts),
[polar geometry tests](packages/core/test/polar-geometry.test.ts) and
[lab tests](examples/showcase/test/polar-lab.test.ts) with `pnpm test`.
The [standalone browser check](examples/showcase/scripts/check-polar-lab.mjs)
also reads the exported point and frame at two viewport sizes.

The moment comparison rejects poorly conditioned inputs when its conservative
roundoff screen exceeds 10⁻⁸. The threshold is a diagnostic choice. It supplies
no certified error bound. Near a tie, compare the attained ratios and the
subspace before interpreting a change of direction.

## Reading

- [Li, Wan and Zhang, Volume inequalities and matrix Mahler conjectures for inertia ellipsoids](https://arxiv.org/abs/2612.28784), 17 December 2026, preprint. See Conjecture 1 and Theorem 1.5. The authors establish the inequality for linear images of unconditional bodies (in particular, the first two families here). The extra oblique constraint preserves central symmetry but can break independent coordinate sign symmetry. The lab makes no claim about whether an individual tilted example admits another unconditional coordinate system.
- [OpenAI mathematics collection, problem 087](https://github.com/openai/math/blob/main/lean/docs/087.md). Related Mahler work and a different type of evidence: formal verification. The matrix experiment above is based on the Li–Wan–Zhang preprint, not a claim that an AI proved the general conjecture.
