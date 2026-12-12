"""Independent check of the actual core permutations. Optional; see README.md."""
import json
from pathlib import Path
import subprocess

import regina as r

root = Path(__file__).resolve().parents[2]
source = """
import { createPoincareCover } from './packages/core/dist/index.js';
const c = createPoincareCover();
console.log(JSON.stringify(Array.from({length:12}, (_, f) => c.cross(0,f))));
"""
faces = json.loads(subprocess.check_output(
    ['node', '--input-type=module', '-e', source], cwd=root, text=True))

# Cone each pentagon to its own centre and each triangle to the common
# centre D. This subdivision is invariant under all dihedral face maps.
t = r.Triangulation3()
tetra = {}
interior = {}
for f, face in enumerate(faces):
    corners = face['vertices']
    for j, a in enumerate(corners):
        tet = t.newTetrahedron()
        tetra[f, j] = tet
        labels = ['D', f'F{f}', str(a), str(corners[(j+1) % 5])]
        for i in (1, 2, 3):
            triangle = frozenset(labels[:i] + labels[i+1:])
            if triangle not in interior:
                interior[triangle] = tet, i, labels
                continue
            other, k, old = interior.pop(triangle)
            mapping = [k if u == i else old.index(x) for u, x in enumerate(labels)]
            tet.join(i, other, r.Perm4(*mapping))
assert not interior
assert t.isBall()
for f, face in enumerate(faces):
    g = face['entry']
    if f > g:
        continue
    p = face['permutation']
    for j in range(5):
        a, b = p[j], p[(j+1) % 5]
        # Facet 0 is the outside triangle of this cone.
        if (a+1) % 5 == b:
            tetra[f, j].join(0, tetra[g, a], r.Perm4())
        else:
            assert (b+1) % 5 == a
            tetra[f, j].join(0, tetra[g, b], r.Perm4(2, 3))
assert t.isValid() and t.isClosed() and t.isConnected() and t.isOrientable()
assert t.homology().isTrivial()
expected = r.Example3.poincare()
print('Regina', r.versionString(), '· valid, closed, connected, orientable · H1 =', t.homology())
print('Glued tetrahedra:', t.size(), '· Reference:', expected.isoSig())
print('Unreduced gluing signature:', t.isoSig())
t.simplify()
print('Simplified:', t.size(), t.isoSig())
assert t.isIsomorphicTo(expected) is not None
print('PASS: combinatorially isomorphic to Example3.poincare() after simplification.')
