import { trails, type Trail } from './catalog.js';

const all: Trail[] = trails.slice();
// The distribution places preserved HTML studies under archive/. These are
// historical snapshots, not production routes to pull into the library build.
if (document.documentElement.hasAttribute('data-archive'))
  all.push({
    name: 'Early studies',
    question: 'What did the prototypes test?',
    preview: 'parallel-sections.svg',
    steps: [
      ['archive/open-section', 'One slice, two source owners', 'Compare two origins of a section.'],
      [
        'archive/holotope-inverse-views',
        'What can the views prove?',
        'Investigate an ambiguous reconstruction.'
      ],
      [
        'archive/holotope-bridge-comparison',
        'One source, five products',
        'Compare the early representation tools.'
      ],
      [
        'archive/holotope-rtx-slicer',
        'RTX slice timings',
        'Read a historical GPU performance study.'
      ],
      ['archive/polar-pair', 'A polar pair', 'Try the original one-slider volume experiment.']
    ]
  });
const $ = (id: string) => document.getElementById(id)!;
const q = $('q') as HTMLInputElement,
  topic = $('topic') as HTMLSelectElement;
for (const { name } of all) topic.add(new Option(name, name));

function update() {
  const terms = q.value.trim().toLowerCase().split(/\s+/);
  let count = 0;
  const fragments: string[] = [];
  for (const { name, steps, preview, question } of all) {
    if (topic.value && topic.value !== name) continue;
    const links = steps
      .map(([slug, title, action], i) => {
        const corpus = [name, question, title, slug + '.html', action].join(' ').toLowerCase();
        if (!terms.every((term) => corpus.includes(term))) return '';
        count++;
        return `<li><a href="./${slug}.html"><small>${String(i + 1).padStart(2, '0')}</small><div><strong>${title}</strong><span>${action}</span></div><b>→</b></a></li>`;
      })
      .join('');
    if (!links) continue;
    fragments.push(
      `<section class="trail"><div><p class="kicker">${name}</p><h2>${question}</h2><img loading="lazy" alt="" src="./previews/${preview}"></div><ol>${links}</ol></section>`
    );
  }
  $('results').innerHTML = fragments.join('');
  $('empty').hidden = count > 0;
  $('total').textContent = count + ' ' + (count === 1 ? 'entry' : 'entries');
}
function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  q.value = params.get('q') ?? '';
  topic.value = params.get('trail') ?? '';
  if (topic.selectedIndex < 0) topic.selectedIndex = 0;
  update();
}
function change() {
  const params = new URLSearchParams();
  if (topic.value) params.set('trail', topic.value);
  if (q.value) params.set('q', q.value);
  const url = new URL(location.href);
  url.hash = params.toString();
  history.replaceState(null, '', url);
  update();
}
q.oninput = topic.onchange = change;
$('clear').onclick = () => {
  q.value = '';
  topic.value = '';
  change();
  q.focus();
};
window.addEventListener('hashchange', restore);
restore();
