/**
 * PSYCH 448 — the Lesion Studies page.
 *
 *   AREAS  the six frontal territories, each with a view in the 3D brain
 *   CASES  single patients, mostly from the class readings, in date order
 *   LIT    group studies and reviews, filtered by territory
 *   PRED   predictions for the mapped example
 *
 * `s` is the class session whose assigned reading reports or discusses it. `full: true` means the methods and results
 * were read; false means the abstract or a later review only, and prints a dagger.
 * Numbers for the mapped example come from data/atlas/lesions/lesion-example.json, so the
 * page and the 3D overlay always describe the same shape.
 */
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const el = id => document.getElementById(id);
const doi = d => 'https://doi.org/' + d.replace(/\(/g, '%28').replace(/\)/g, '%29');
const badge = s => s ? `<span class="cls">In the reading for Session${/and/.test(s) ? 's' : ''} ${s}</span>` : '';
const DAG = ' <span title="Read as an abstract or through a later review">†</span>';

const AREAS = [
  { k: 'dl', name: 'Dorsolateral', ba: 'Areas 9 and 46', r: 'ba9-l,ba9-r,ba46-l,ba46-r', v: 'left',
    lose: 'Switching to a new rule, planning a sequence, organizing what you try to remember, getting started.',
    care: 'Simply holding a few items in mind is often spared. The trouble comes with rearranging them.' },
  { k: 'vl', name: 'Ventrolateral', ba: 'Areas 44, 45 and 47', r: 'ba44-l,ba44-r,ba45-l,ba45-r,ba47-l,ba47-r', v: 'left',
    lose: 'On the left, fluent speech and choosing between competing words. On the right, stopping an action and attending to the left side of space.',
    care: 'Damage limited to Broca’s area does not cause lasting Broca’s aphasia. That takes a larger lesion.' },
  { k: 'ov', name: 'Orbitofrontal and ventromedial', ba: 'Area 11, area 25 and neighbors', r: 'ba11-l,ba11-r,ba25-l,ba25-r', v: 'bottom',
    lose: 'Judgment in real life: learning from losses, reading social situations, keeping emotion in step with events.',
    care: 'Intelligence and standard tests can be entirely normal.' },
  { k: 'dm', name: 'Medial and anterior cingulate', ba: 'Areas 24 and 32, with medial 8 and 9', r: 'ba24-l,ba24-r,ba32-l,ba32-r', v: 'left',
    lose: 'The drive to act or speak. Damage on both sides can leave a person awake, able to move, and silent.',
    care: 'Imaging links this region to catching errors and conflict, yet people with damage here often pass those tests.' },
  { k: 'fp', name: 'Frontal pole', ba: 'Area 10', r: 'ba10-l,ba10-r', v: 'left',
    lose: 'Juggling several goals, remembering to do something later, working out what others intend.',
    care: 'IQ and routine tests usually miss it. Errands in a real street do not.' },
  { k: 'sm', name: 'Premotor and supplementary motor', ba: 'Area 6', r: 'ba6-l,ba6-r', v: 'top',
    lose: 'Starting movement or speech. After one-sided surgery the loss can be dramatic, then fade within weeks.',
    care: 'The recovery is as informative as the loss: the other side can take over much of the work.' },
];

const CASES = [
  { s: '2', yr: '1848', name: 'Phineas Gage', where: 'Left frontal, from a tamping iron',
    text: 'His doctor, John Harlow, wrote that friends found him “no longer Gage”: profane, impatient, unable to hold to a plan. Yet Harlow also records years of steady work in Chile caring for horses and driving a six-horse coach. A 2004 reconstruction of the skull puts the injury in the left frontal lobe alone. The violent, drunken drifter of some textbooks has little support in the record.',
    ask: 'How much of what you have heard about Gage comes from someone who met him?',
    refs: [['Harlow, 1868 (reprint)', '10.1177/0957154X9300401407'], ['Macmillan, 1986', '10.1016/0278-2626(86)90062-X'], ['Ratiu et al., 2004', '10.1089/089771504774129964'], ['Schleim, 2022', '10.3389/fnhum.2022.734174']] },
  { s: '6', yr: '1928', name: 'Ruth Inglis', where: 'Right frontal, nearly the whole lobe, removed with a tumor',
    text: 'Her brother, Wilder Penfield, was the surgeon. Her examination was normal, and he judged her humor, memory and insight into others unimpaired. But about fifteen months later, with a whole day to make a simple supper for five, she had the food out and could not bring the parts together. Penfield called it “a lack of capacity for planned administration.”',
    ask: 'Which standard test would have caught this?',
    refs: [['Penfield & Evans, 1935', '10.1093/brain/58.1.115'], ['Rossitch et al., 1990', '10.1016/0090-3019(90)90026-L']] },
  { s: '6', yr: '1935', name: 'Penfield’s other two', where: 'One left, one right: scarred frontal tissue removed for epilepsy',
    text: 'The man with the left-sided removal had trouble finding words for about a week, then went back to his old job. Years later his one complaint was adding up card scores in his head. The man with the right-sided removal, aged 19, showed no change that anyone could detect.',
    ask: 'Why might removing tissue that is already scarred cost so little?',
    refs: [['Penfield & Evans, 1935', '10.1093/brain/58.1.115']] },
  { s: '7 and 12', yr: '1930', name: 'Joe A., “Patient A”', where: 'Both frontal lobes, removed with a tumor',
    text: 'A stockbroker who could pass for normal at a first meeting. Over years of observation he boasted, teased and lacked initiative: he said he longed to return to work and never made a move to. He called the operation “a bunk on the head.” His case was presented in London in 1935, at the meeting that preceded the first leucotomies.',
    ask: 'Did he know what he had lost?',
    refs: [['Brickner, 1939', '10.1001/archneurpsyc.1939.02270150154014'], ['Brickner, 1952', '10.1001/archneurpsyc.1952.02320210003001'], ['Boettcher & Menacho, 2017', '10.3171/2017.6.FOCUS17249']] },
  { s: '12', yr: '1938', name: 'K.M.', where: 'Both frontal lobes, scarred by a sawmill accident',
    text: 'Seizures had left him irresponsible, stubborn and forgetful. After Penfield removed the scarred tissue on both sides, his behavior and his test scores improved. Donald Hebb concluded that a damaged, seizing region can do more harm than no region at all. He also suspected that real losses might lie in initiative and planning, where no test looked.',
    ask: 'Is he evidence that we can do without this tissue, or only without damaged tissue?',
    refs: [['Hebb & Penfield, 1940', '10.1001/archneurpsyc.1940.02280080181011']] },
  { s: '6', yr: '1985', name: 'EVR', where: 'Orbital and lower medial frontal cortex, mostly right, removed with a tumor',
    text: 'His verbal IQ was 120 or higher at every testing, he sorted cards without trouble, and he gave sensible answers to moral dilemmas. In life he lost his savings to a business partner his family had warned him about, was fired repeatedly, and divorced twice. Choosing a restaurant could take hours.',
    ask: 'He knew what to do. What was missing?',
    refs: [['Eslinger & Damasio, 1985', '10.1212/WNL.35.12.1731']] },
  { yr: '1997', name: 'SAL', where: 'Orbitofrontal, mostly left, from a road accident',
    text: 'Her memory, language and most “frontal” tests were normal or became so. Reading social situations did not recover. She misjudged cartoons about people, laughed when upset, and saw no link between her injury and the strain at home.',
    ask: 'How is she like EVR, and how is she different?',
    refs: [['Cicerone & Tanenbaum, 1997', '10.1093/arclin/12.2.173']] },
  { yr: '2001', name: 'The second iron bar', where: 'Orbital and dorsolateral cortex on both sides, from an iron spike',
    text: 'He was examined sixty years after his injury, at 81. He was cheerful, short on drive and dependent on others to plan for him. He was not antisocial, and he had kept a stable family and working life. The authors point out that the site of a lesion is only part of what shapes an outcome.',
    ask: 'What did he have around him that EVR lost?', dag: true,
    refs: [['Mataró et al., 2001', '10.1001/archneur.58.7.1139']] },
];

const LIT = [
  { t: 'all', s: '15', year: 2014, who: 'Szczepanski & Knight', doi: '10.1016/j.neuron.2014.08.011', full: true,
    title: 'The map this page is built on',
    lesion: 'A review of people and monkeys with prefrontal damage from stroke, injury or surgery.',
    found: 'Different sectors do different jobs, but their borders blur. Many patients have damage that crosses sectors or cuts the white matter beneath, so a neat one-area, one-function story rarely survives.' },
  { t: 'all', year: 1927, who: 'Sachs', doi: '10.1093/brain/50.3-4.474', full: true,
    title: 'Twenty-five cases before brain scans',
    lesion: 'Frontal lesions confirmed at operation or autopsy, 15 on the left and 10 on the right. Most were tumors.',
    found: 'The textbook signs were often missing. What gave 21 of the 25 away was a mental change: indifference to their own illness, with poor memory for recent events. A druggist who had let his shop run down took an interest again after his tumor was removed.' },
  { t: 'dl ov', year: 2012, who: 'Gläscher et al.', doi: '10.1073/pnas.1206608109', full: false,
    title: 'Two frontal systems in 344 people',
    lesion: 'Focal lesions anywhere in the brain, 165 of them reaching prefrontal cortex.',
    found: 'Damage to dorsolateral and anterior cingulate cortex went with poorer cognitive control. Damage to orbitofrontal, ventromedial and frontopolar cortex went with poorer choices about value.' },
  { t: 'dl', year: 1963, who: 'Milner', doi: '10.1001/archneur.1963.00460070100010', full: false,
    title: 'Card sorting after dorsolateral removals',
    lesion: 'Epilepsy surgery patients in Montreal, grouped by which part of the brain was removed.',
    found: 'Dorsolateral frontal patients fell from 3.3 sorting categories before surgery to 1.4 after. Orbitofrontal and temporal patients barely moved, from 5.3 to 4.9.' },
  { t: 'dl', year: 2013, who: 'Barbey et al.', doi: '10.1016/j.cortex.2012.05.022', full: true,
    title: 'Holding is spared, reasoning is not',
    lesion: 'Focal dorsolateral lesions: nine right, seven left.',
    found: 'Neither side impaired simple span or n-back. The right-sided group was impaired on arithmetic and matrix reasoning.' },
  { t: 'dl', year: 2006, who: 'du Boisgueheneuc et al.', doi: '10.1093/brain/awl244', full: false,
    title: 'Superior frontal gyrus and working memory',
    lesion: 'Eight patients with lesions restricted to the left superior frontal gyrus.',
    found: 'Working memory suffered more as load rose, most of all for spatial material. The part that mattered most was mainly area 8, just in front of the frontal eye field.' },
  { t: 'dl', year: 2016, who: 'Mackey et al.', doi: '10.1523/jneurosci.3618-15.2016', full: false,
    title: 'No spatial memory deficit without the precentral sulcus',
    lesion: 'Dorsolateral prefrontal lesions, with and without damage to the precentral sulcus.',
    found: 'Memory for a location was impaired only when the precentral sulcus was hit. Lesions in front of it had no effect.' },
  { t: 'dl', year: 1999, who: 'Shammi & Stuss', doi: '10.1093/brain/122.4.657', full: true,
    title: 'Getting the joke',
    lesion: 'Focal lesions across the brain, compared by site.',
    found: 'Right frontal damage, toward the top and front of the lobe, was the most disruptive to appreciating humor. Those patients also laughed and smiled less.' },
  { t: 'vl', year: 2007, who: 'Dronkers et al.', doi: '10.1093/brain/awm042', full: false,
    title: 'Broca’s two patients, scanned at last',
    lesion: 'The preserved brains of Leborgne and Lelong, the men behind Broca’s 1861 claim about speech.',
    found: 'Both lesions ran far deeper than the surface damage Broca described, and the spot he named is not quite the area that now carries his name.' },
  { t: 'vl', year: 2003, who: 'Aron et al.', doi: '10.1038/nn1003', full: false,
    title: 'Stopping a movement already under way',
    lesion: 'Right frontal lesions, measured region by region.',
    found: 'The more of the right inferior frontal gyrus was damaged, the longer people took to stop. Compare Floden and Stuss, who point to a different spot.' },
  { t: 'vl', year: 1996, who: 'Husain & Kennard', doi: '10.1007/bf00878662', full: false,
    title: 'Ignoring the left side of space',
    lesion: 'Five people with right frontal strokes. Their lesions overlapped in area 44.',
    found: 'All five neglected the left side, a problem usually blamed on the parietal lobe.' },
  { t: 'vl ov', year: 2009, who: 'Shamay-Tsoory et al.', doi: '10.1093/brain/awn279', full: false,
    title: 'Two kinds of empathy come apart',
    lesion: 'Inferior frontal lesions compared with ventromedial ones.',
    found: 'Area 44 damage reduced feeling what others feel. Damage to areas 10 and 11 reduced working out what others think.' },
  { t: 'ov', year: 1994, who: 'Bechara et al.', doi: '10.1016/0010-0277(94)90018-3', full: true,
    title: 'A card game that finally caught it',
    lesion: 'EVR and others with ventromedial damage, against healthy and brain-injured comparison groups.',
    found: 'Most people drift away from decks that pay well now and cost more later. These patients kept choosing them. It was the first laboratory task to show a problem their families already knew about. Later studies found that some people with lateral damage fail it too.' },
  { t: 'ov', s: '10', year: 2012, who: 'Koenigs', doi: '10.1515/revneuro-2012-0036', full: true,
    title: 'Is acquired damage a model of psychopathy?',
    lesion: 'A review that sets ventromedial lesions beside brain imaging of psychopathy.',
    found: 'The two share reduced guilt, shame and empathy, and trouble learning from punishment. The overlap is suggestive, not proof of a common cause.' },
  { t: 'ov', year: 2007, who: 'Koenigs et al.', doi: '10.1038/nature05631', full: false,
    title: 'Harder choices, answered differently',
    lesion: 'Six people with ventromedial damage on both sides.',
    found: 'They were more willing to endorse harming one person to save several. On other kinds of moral question they answered like everyone else.' },
  { t: 'ov', year: 1999, who: 'Anderson et al.', doi: '10.1038/14833', full: false,
    title: 'When the damage comes before 16 months',
    lesion: 'Two adults whose prefrontal cortex was injured in infancy.',
    found: 'Like adults injured later, they made poor social decisions despite normal basic abilities. Unlike them, they also had trouble reasoning about right and wrong, as if the rules had never been learned.' },
  { t: 'dm ov', year: 2011, who: 'Camille et al.', doi: '10.1523/jneurosci.3164-11.2011', full: false,
    title: 'Valuing things, valuing actions',
    lesion: 'Orbitofrontal damage compared with damage centered on the dorsal anterior cingulate.',
    found: 'Orbitofrontal patients struggled to stay with a rewarded object. Cingulate patients struggled to stay with a rewarded action. Each group was fine at the other task.' },
  { t: 'dm sm', year: 2006, who: 'Floden & Stuss', doi: '10.1162/jocn.2006.18.11.1843', full: true,
    title: 'Or is stopping a medial job?',
    lesion: 'Focal frontal lesions, nine of them in the right superior medial region.',
    found: 'Slow stopping went with damage in and just in front of the supplementary motor area, not with the inferior frontal gyrus. The authors suggest the two regions support fast and strategic stopping.' },
  { t: 'sm', year: 1996, who: 'Zentner et al.', doi: '10.3171/jns.1996.85.4.0542', full: false,
    title: 'Losing movement or speech, then getting it back',
    lesion: 'Twenty-eight operations that removed some or all of one supplementary motor area.',
    found: 'Right after surgery 25 people had new weakness, trouble speaking, or both. It cleared in 3 to 42 days, apart from slight difficulty with complex or very fast movements and speech.' },
  { t: 'fp', year: 2011, who: 'Roca et al.', doi: '10.1016/j.neuropsychologia.2011.09.003', full: false,
    title: 'What the very front is for',
    lesion: 'Frontal lesions that included area 10, against frontal lesions that spared it.',
    found: 'Only the area 10 group had trouble juggling several tasks and reading other people’s intentions.' },
  { t: 'fp', year: 1991, who: 'Shallice & Burgess', doi: '10.1093/brain/114.2.727', full: false,
    title: 'Good scores, disorganized days',
    lesion: 'Three people with traumatic prefrontal injury.',
    found: 'Intelligence and most formal tests were good, yet all three failed when left to juggle several simple, open-ended errands in 15 to 30 minutes. Compare Ruth Inglis’s supper.' },
  { t: 'dl', year: 1993, who: 'Goldstein et al.', doi: '10.1136/jnnp.56.3.274', full: false,
    title: 'One lobe is enough',
    lesion: 'A 5 cm left frontal lobectomy for a mixed glioma, in a man of 51.',
    found: 'Standard neuropsychological tests were intact while everyday behavior and strategy application were not.' },
  { t: 'dl', year: 2010, who: 'Voytek et al.', doi: '10.1016/j.neuron.2010.09.018', full: false,
    title: 'The other side steps in',
    lesion: 'One-sided prefrontal damage, studied with EEG during a memory task.',
    found: 'The intact side grew more active within a second, and only when the damaged side was put under load. Recovery can be a live, moment-to-moment process.' },
  { t: 'rt', year: 1977, who: 'Jones-Gotman & Milner', doi: '10.1016/0028-3932(77)90070-7', full: false,
    title: 'Inventing drawings that mean nothing',
    lesion: 'Right frontal excisions compared with other sites.',
    found: 'Asked for as many meaningless designs as possible in five minutes, right frontal patients produced few, repeated themselves, and slipped into drawing real objects. Their word fluency was normal.' },
  { t: 'rt', year: 1996, who: 'Rueckert & Grafman', doi: '10.1016/0028-3932(96)00016-4', full: false,
    title: 'Staying on a dull task',
    lesion: 'Patients with right frontal lesions, against left frontal patients and controls.',
    found: 'Slower responses and more missed targets on three sustained attention tasks, with performance fading over time.' },
  { t: 'rt', year: 2006, who: 'Baird et al.', doi: '10.1080/13546800444000245', full: true,
    title: 'Social skills intact',
    lesion: 'A right prefrontal glioma removal reaching areas 32 and 24 and medial area 8.',
    found: 'Theory of mind, joke interpretation, social judgment and emotion recognition were all in the control range.' },
  { t: 'rt', year: 2008, who: 'Davidson et al.', doi: '10.1080/13803390601161166', full: false,
    title: 'Twenty right frontal tumor resections',
    lesion: 'Right frontal tumor surgery, 20 patients, lesions mapped.',
    found: 'Performance was poor on verbal fluency, Trail Making and card sorting, with a specific problem in switching. No sub-region stood out, which the authors linked to slow reorganization around a tumor.' },
  { t: 'rt', year: 2012, who: 'Løvstad et al.', doi: '10.1016/j.bandc.2012.07.008', full: true,
    title: 'Back at work, memory affected',
    lesion: 'A right frontal low-grade glioma resection in areas 24, 32, 6 and 8, extending into 9 and 10.',
    found: 'Twenty months on he worked full time and had normal Stroop and stop-signal scores. Learning and free recall were impaired, and the usual slowing after an error was missing.' },
  { t: 'rt', year: 2013, who: 'Herbet et al.', doi: '10.1016/j.cortex.2013.08.003', full: false,
    title: 'Reading other minds, before and after surgery',
    lesion: 'Ten patients having right frontal low-grade glioma surgery.',
    found: 'Mentalizing dipped straight after the operation and was not worse in the long run at three months.' },
  { t: 'rt', year: 2016, who: 'Kinoshita et al.', doi: '10.3171/2015.10.jns1591', full: false,
    title: 'A lasting spatial working memory deficit',
    lesion: 'Prefrontal glioma resections: 14 right, 10 left, tested long after surgery.',
    found: 'The right-sided group had a chronic deficit on a spatial 2-back task. It mapped to white matter where SLF I and SLF II run.' },
  { t: 'rt', year: 2018, who: 'Nakajima et al.', doi: '10.3389/fnbeh.2018.00033', full: true,
    title: 'Which fibers support high-level mentalizing',
    lesion: 'Twenty right-hemisphere gliomas removed in awake surgery.',
    found: 'Worse mentalizing tracked damage to the fronto-striatal tract and SLF III. Three patients still had a high-level deficit at three months.' },
  { t: 'rt', year: 2022, who: 'Barberis et al.', doi: '10.1038/s41598-022-08702-2', full: true,
    title: 'Twenty right frontal glioma operations',
    lesion: 'Awake resections, many in the superior frontal gyrus.',
    found: 'Severe executive deficits in 75% of cases just after surgery. At four months the group average was unchanged, but 9 of 20 had declined slightly in at least one area. None had a lasting motor deficit. Of the 17 working at diagnosis, 12 went back to work.' },
  { t: 'rt', year: 2022, who: 'Kaufmann et al.', doi: '10.1093/brain/awac359', full: true,
    title: 'A white matter crossroad',
    lesion: 'Sixty right-hemisphere strokes.',
    found: 'Attention, alertness and inhibition failed together when a lesion hit the crossing of SLF II, SLF III and the frontal aslant tract.' },
  { t: 'rt', year: 2023, who: 'Landers et al.', doi: '10.1016/j.cortex.2023.05.019', full: false,
    title: 'A year later, flexibility is what remains',
    lesion: 'Low-grade glioma patients followed from before surgery (75) to twelve months (25).',
    found: 'Three of four executive tests returned to normal by a year. Cognitive flexibility did not, and it was worse when the tumor overlapped the core of the right frontal aslant tract.' },
  { t: 'rt', year: 2024, who: 'Duffau', doi: '10.3389/fonc.2024.1394609', full: true,
    title: 'A painter changes style',
    lesion: 'Right frontal lobectomy for an oligodendroglioma in a professional painter of 36.',
    found: 'No loss of function was reported and she painted for another 15 years, but her style moved from surrealism to what she called cubism. She could not say why. No formal test results were given.' },
];

const PRED = [
  { d: 'Switching and flexibility', s: 'likely', e: 'Slower or less fluent switching between tasks or rules. The change most likely to last.',
    w: 'Frontal aslant tract 47% severed; area 8 almost fully disconnected.', c: 'Landers 2023; Davidson 2008' },
  { d: 'Planning an open-ended day', s: 'likely', e: 'Subtle trouble starting, ordering and timing several things at once, with normal test scores.',
    w: 'Central executive tracts 38% severed.', c: 'Penfield & Evans 1935; Shallice & Burgess 1991; Goldstein 1993' },
  { d: 'Sustained attention and speed', s: 'likely', e: 'Lapses on long, dull tasks and slower processing. Worst early, then partial recovery.',
    w: 'SLF II 67% and the aslant tract 47% severed.', c: 'Rueckert & Grafman 1996; Barberis 2022; Kaufmann 2022' },
  { d: 'Inventing new designs', s: 'likely', e: 'Fewer and more repetitive drawings on design fluency; word fluency closer to normal.',
    w: 'Right frontal, dorsal.', c: 'Jones-Gotman & Milner 1977' },
  { d: 'Spatial working memory', s: 'contested', e: 'Two good studies predict opposite results.',
    w: 'SLF I 81% and SLF II 67% severed (predicts a deficit); precentral sulcus spared (predicts none).', c: 'Kinoshita 2016 against Mackey 2016' },
  { d: 'Learning and free recall', s: 'contested', e: 'Less organized learning of lists and figures. Storage itself should be intact.',
    w: 'Rests mainly on one very close case.', c: 'Løvstad 2012' },
  { d: 'Humor', s: 'contested', e: 'Group data say reduced. The closest single cases say unchanged.',
    w: 'Right areas 8 and 9, the critical spot in the group study, are the core of the lesion.', c: 'Shammi & Stuss 1999 against Baird 2006, Penfield & Evans 1935' },
  { d: 'Understanding other people', s: 'contested', e: 'A dip after surgery that mostly recovers within months.',
    w: 'Fronto-striatal fibers cut, SLF III whole.', c: 'Herbet 2013; Nakajima 2018; Baird 2006' },
  { d: 'Movement and speech', s: 'unlikely', e: 'At most a brief delay in starting movements. No lasting weakness.',
    w: 'Corticospinal tract 0% severed; primary motor cortex untouched.', c: 'Barberis 2022' },
  { d: 'Language, vision, emotion', s: 'unlikely', e: 'No direct effect expected.',
    w: 'Ventral stream and limbic tracts 0% severed; language tracts 8%.', c: 'Measured here' },
];

const SLAB = { likely: 'Better supported', contested: 'Uncertain', unlikely: 'Not expected' };
const NNAME = {};
const COL = { Substantial: '#9e2a1f', Moderate: '#d9793a', Slight: '#e0a955', None: '#c3c8d0' };

function bar(v, lo, hi, color) {
  return `<span class="lbar" aria-hidden="true"><i style="width:${v}%;background:${color}"></i>` +
    (hi > 0 ? `<b style="left:${lo}%;width:${Math.max(hi - lo, .6)}%"></b>` : '') + '</span>';
}

function render(D, ix) {
  for (const n of ix.networks) NNAME[n.id] = n;
  const R = Object.fromEntries(ix.regions.map(r => [r.id, r]));
  const nm = r => (r.ba ? 'BA ' + r.ba + ' · ' : '') + r.name + (r.side ? ' (' + r.side + ')' : '');
  const set = (k, v) => { for (const n of document.querySelectorAll('[data-v="' + k + '"]')) n.textContent = v; };
  set('vol', D.volume_cm3); set('tracts', D.tracts.length);
  set('sev', D.severed_streamlines.toLocaleString()); set('ref', D.reference_streamlines.toLocaleString());

  el('nets').innerHTML = D.networks.map(n => { const m = NNAME[n.id]; return `<article class="item">
      <div class="top"><h3>${esc(m.name)}</h3><span class="sevtag" style="background:${COL[n.severity]};color:${n.severity === 'Substantial' || n.severity === 'Moderate' ? '#fff' : '#1b1f27'}">${n.severity}</span></div>
      ${bar(n.pct, n.lo, n.hi, COL[n.severity])}
      <dl><dt>Tract fibers cut</dt><dd>${Math.round(n.pct)}% <span class="rng">(range ${Math.round(n.lo)} to ${Math.round(n.hi)}%)</span></dd>
          <dt>Gray matter removed</dt><dd>${n.gray < 0.5 ? 'under 1' : Math.round(n.gray)}% of the right side</dd></dl>
      <div class="open"><a class="open-link" href="brain.html?network=${n.id}&lesion=lesion-example&view=right">See it with the lesion &rarr;</a></div></article>`; }).join('');

  el('regs').innerHTML = D.regions.slice().sort((a, b) => b.lost - a.lost).map(r => `<tr><td><b>${esc(nm(R[r.id]))}</b></td>
      <td>${r.removed ? r.removed.toFixed(1) + '%' : 'none'}</td><td>${bar(r.lost, 0, 0, '#2f6db5')}<span class="num">${Math.round(r.lost)}%</span></td></tr>`).join('');

  el('trs').innerHTML = D.tracts.map(t => `<tr><td>${t.site || t.extra ? `<a class="tlink" href="brain.html?${t.site ? 'tract=' + t.site + '&lesion=lesion-example' : 'lesion=lesion-example,' + t.extra}&view=right"><b>${esc(t.name)}</b></a>` : `<b>${esc(t.name)}</b>`}${t.mirrored ? ' <span title="Mirror image of the left tract">◇</span>' : ''}</td>
      <td>${bar(t.pct, t.lo, t.hi, '#b8402f')}<span class="num">${Math.round(t.pct)}%</span></td><td>${t.severed} of ${t.n}</td></tr>`).join('');

  el('pred').innerHTML = PRED.map(p => `<tr><td><b>${esc(p.d)}</b><br><span class="ptag ${p.s}">${SLAB[p.s]}</span></td>
      <td>${esc(p.e)}</td><td>${esc(p.w)}</td><td>${esc(p.c)}</td></tr>`).join('');
}

function areas() {
  el('areas').innerHTML = AREAS.map(a => `<article class="item terr">
      <img src="assets/img/lesion-${a.k}.webp" width="640" height="400" loading="lazy" alt="Glass brain with the ${esc(a.name.toLowerCase())} frontal areas highlighted.">
      <h3>${esc(a.name)}</h3><p class="ba">${esc(a.ba)}</p>
      <p><b>What tends to change.</b> ${esc(a.lose)}</p><p><b>But.</b> ${esc(a.care)}</p>
      <div class="open"><a class="open-link" href="brain.html?region=${a.r}&view=${a.v}">See it in 3D &rarr;</a>
        <button class="open-link" data-go="${a.k}">Studies &darr;</button></div></article>`).join('');
}

function cases() {
  el('cases').innerHTML = CASES.map(c => `<article class="item">
      <div class="top"><h3>${esc(c.name)}</h3><span class="code">${c.yr}</span></div>
      ${badge(c.s)}<p class="ba">${esc(c.where)}</p><p>${esc(c.text)}</p>
      <p class="match"><b>Ask.</b> ${esc(c.ask)}</p>
      <p class="who">${c.refs.map(([n, d]) => `<a href="${doi(d)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(' · ')}${c.dag ? DAG : ''}</p></article>`).join('');
}

function literature() {
  const groups = [['any', 'All'], ['dl', 'Dorsolateral'], ['vl', 'Ventrolateral'], ['ov', 'Orbitofrontal'],
    ['dm', 'Medial'], ['fp', 'Frontal pole'], ['sm', 'Motor'], ['rt', 'Right-sided lesions']];
  const inG = (x, g) => g === 'any' || x.t === 'all' || x.t.split(' ').includes(g);
  el('chips').innerHTML = groups.map(([k, l], i) => `<button class="chip" data-g="${k}" aria-pressed="${!i}">${l}</button>`).join('');
  el('lit').innerHTML = LIT.map(x => `<article class="item">
      <div class="top"><h3>${esc(x.title)}</h3><span class="code">${x.year}</span></div>${badge(x.s)}
      <p class="who"><a href="${doi(x.doi)}" target="_blank" rel="noopener">${esc(x.who)}, ${x.year}</a>${x.full ? '' : DAG}</p>
      <p><b>Who.</b> ${esc(x.lesion)}</p><p><b>What was seen.</b> ${esc(x.found)}</p></article>`).join('');
  const show = g => {
    for (const c of el('chips').children) c.setAttribute('aria-pressed', String(c.dataset.g === g));
    [...el('lit').children].forEach((it, i) => { it.style.display = inG(LIT[i], g) ? '' : 'none'; });
  };
  el('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) show(b.dataset.g); });
  el('areas').addEventListener('click', e => {
    const b = e.target.closest('[data-go]'); if (!b) return;
    show(b.dataset.go); el('literature').scrollIntoView({ behavior: 'smooth' });
  });
  const n = new Set([...LIT.map(x => x.doi), ...CASES.flatMap(c => c.refs.map(r => r[1]))].map(d => d.toLowerCase())).size;
  document.querySelector('[data-v="lit"]').textContent = n;
}

(async function () {
  areas(); cases(); literature();
  try {
    const get = async p => { const r = await fetch(p, { cache: 'no-cache' }); if (!r.ok) throw new Error(p + ': HTTP ' + r.status); return r.json(); };
    const [D, ix] = await Promise.all([get('data/atlas/lesions/lesion-example.json'), get('data/atlas/index.json')]);
    render(D, ix);
  } catch (e) {
    const m = document.createElement('p'); m.className = 'note';
    m.textContent = 'The lesion data could not be loaded: ' + e.message; el('nets').appendChild(m);
  }
})();

/* The lists above change the page's length, so go to the linked section again once they are in. */
if (location.hash) {
  let at = 0;
  const to = document.getElementById(location.hash.slice(1));
  if (to) for (const wait of [0, 400]) addEventListener('load', () => setTimeout(() => { if (!wait || Math.abs(scrollY - at) < 2) { to.scrollIntoView({ behavior: 'instant' }); at = scrollY; } }, wait));
}
