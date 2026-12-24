// Order is a suggested route, never a prerequisite. Keep slugs stable for saved links.
// Only entries with a page in public/ bypass Vite's HTML pipeline.
export interface Trail {
  name: string;
  question: string;
  preview: string;
  steps: [slug: string, title: string, action: string][];
}

export const trails: Trail[] = [
  {
    name: 'First steps',
    question: 'Where did the object go?',
    preview: 'hidden-direction.jpg',
    steps: [
      ['flatland', 'One more direction', 'Predict how a plane cuts a cube. Then add a dimension.'],
      [
        'spatial-4d-turn',
        'The hidden direction',
        'Turn a body out of your space and bring it back.'
      ],
      ['spatial-4d-contact', 'The invisible collision', 'Find the object that struck the box.'],
      ['tesseract', 'A tesseract in two views', 'Compare a changing slice with its shadow.'],
      [
        'facet-neighbours',
        'Which cubes really touch?',
        'Check a suspected neighbour in the source.'
      ]
    ]
  },
  {
    name: 'Foldwater',
    question: 'Can you live in a slice?',
    preview: 'ecology.svg',
    steps: [
      ['foldwater', 'The lantern ray', 'Find a route through the hidden direction.'],
      ['bellweaver', 'Bellweaver', 'Loop a thread around a bell. Flatten W and tug again.'],
      ['nursery', 'The nursery', 'Follow the inhabitants across sections.'],
      ['ecology', 'Living reef', 'Change the habitat. Compare growth and feeding.']
    ]
  },
  {
    name: 'Shape & measure',
    question: 'What survives a change of view?',
    preview: 'polar-lab.svg',
    steps: [
      ['parallel-sections', 'Parallel sections', 'Move a family of slices through one source.'],
      ['measure-4d', '4D measurement lab', 'Recover a volume from its cross sections.'],
      ['convex-duality', 'Duality and volume', 'Match a facet with a vertex of the dual.'],
      ['polar-lab', 'The polar lab', 'Explore one 6D point through two moving slices and their shadows.'],
      ['polychora', 'Regular polychora', 'Compare the six regular convex 4-polytopes.'],
      ['duoprisms', 'Duoprisms', 'Combine two polygons in perpendicular planes.'],
      ['wythoff', 'Wythoff explorer', 'Construct a polytope with reflections.']
    ]
  },
  {
    name: 'Motion',
    question: 'When do two bodies actually meet?',
    preview: 'rigid-body4.png',
    steps: [
      ['moving-latch', 'The hidden latch', 'Test the timing of a moving obstacle.'],
      [
        'moving-contact-witness',
        'Moving triangle witness',
        'Switch the starting separation. Check the contact time.'
      ],
      ['nd-contact', 'One contact step', 'Compare an impact in three different dimensions.'],
      ['rigid-body4', 'A free rigid body', 'Follow a four-dimensional spin without torque.'],
      [
        'hard-disks',
        'From disks to density',
        'Watch individual collisions become a density field.'
      ],
      ['mechanics-workbench', 'Mechanics workbench', 'Inspect the state behind a moving slice.']
    ]
  },
  {
    name: 'Topology',
    question: 'When are two paths the same?',
    preview: 'hopf.jpg',
    steps: [
      ['torus-post', 'The loop post', 'Send a letter around a seam.'],
      ['knots', 'Clifford torus knots', 'Trace winding numbers through a projection.'],
      ['hopf', 'Hopf fibration', 'Follow linked circles back to the sphere.'],
      [
        'poincare-walk',
        'Same steps, different loop',
        'Swap two crossings and compare the lifted paths.'
      ],
      ['topology-sections', 'What survives the slice?', 'Remove a facet and measure the change.'],
      [
        'e8-plumbing',
        'Eight roots, eight handles',
        'Compare a lattice with an intersection matrix.'
      ]
    ]
  },
  {
    name: 'Patterns',
    question: 'How does a lattice cast a pattern?',
    preview: 'penrose.jpg',
    steps: [
      ['spectre-walk', 'Walk the Spectre tiling', 'Step across a tile and retrace your route.'],
      ['ammann-beenker', 'Ammann–Beenker', 'Explore an eightfold model set.'],
      ['penrose', 'Penrose windows', 'See which points pass the acceptance windows.'],
      ['akn', 'Icosahedral model set', 'Project a lattice from six dimensions.'],
      ['graded-phason', 'The fog crossing', 'Explore a changing acceptance window.'],
      ['elser-sloane', 'Elser–Sloane', 'Inspect exact sections of a model set.'],
      ['e8', 'E₈ to H₄', 'Pick a root in either projection.'],
      ['e8-states', 'Nine relations of E₈', 'Investigate how roots relate.']
    ]
  },
  {
    name: 'Fields',
    question: 'What can iteration create?',
    preview: 'quaternion-julia.jpg',
    steps: [
      ['complex-maps', 'Complex maps', 'Watch a map transform the plane.'],
      ['quaternion-julia', 'Quaternion Julia slices', 'Cut through a four-dimensional fractal.'],
      ['bicomplex-julia', 'Bicomplex Julia products', 'Compare the two factors of a product.'],
      ['platonic-brots', 'Platonic brots', 'Compare escape samples with exact solids.']
    ]
  },
  {
    name: 'Workbench',
    question: 'How does a view keep its source?',
    preview: 'dimension-bridge.jpg',
    steps: [
      ['dimension-bridge', 'Source to simulation', 'Track one point across three representations.'],
      ['polytope-browser', 'Polytope browser', 'Browse the available source shapes.'],
      ['product-browser', 'Render products', 'Inspect the data behind a rendered view.'],
      ['provenance-browser', 'Provenance browser', 'Trace a result to its source.'],
      ['physics-browser', 'Physics browser', 'Explore the mechanics tools.'],
      ['scene', 'Scene graph', 'Compare instances of the same source.'],
      ['playground', 'Playground', 'Change a working code example.'],
      ['cdn', 'CDN example', 'Load the published modules over the internet.']
    ]
  },
  {
    name: 'GPU',
    question: 'What work can the GPU take over?',
    preview: 'compute.jpg',
    steps: [
      ['gpu', 'GPU projection', 'Project vertices on the graphics processor.'],
      ['compute', 'GPU compute slicing', 'Compute a section in WebGPU.'],
      ['slicer-study', 'CPU and GPU comparison', 'Check the result against a CPU reference.']
    ]
  },
  {
    name: 'Classics',
    question: 'How did the instruments evolve?',
    preview: 'tesseract.jpg',
    steps: [
      [
        'spatial-4d-turn-classic',
        'Turn through the same object',
        'Try the original rotation controls.'
      ],
      [
        'spatial-4d-contact-classic',
        'Interaction through W',
        'Revisit the original collision instrument.'
      ],
      ['atlas-classic', 'Previous gallery', 'Browse the earlier arrangement of examples.']
    ]
  }
];
