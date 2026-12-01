// Rough, keyword-based guesses. Every guess is labelled "estimated" in the interface.
// A "Skill level" (or "Skill", "Complexity", "Difficulty") column in the Topics or Files tab overrides them.

const COLUMN_WORDS = [
  'letters?', 'leuers', 'leters', 'readers? letters', 'methods of work', 'questions? (and|&)? ?answers', 'q ?& ?a', 'qa', 'contributors?', 'events', 'calendar',
  'tools? (and|&) materials', 'tools? (and|&) techniques', 'books', 'reviews', 'notes (and|&)? ?comment', 'introduction', 'master class', 'index', 'on the web', 'online', 'web shavings',
  'fundamentals', '(the )?finish line', 'project', 'rules of thumb', 'out on a limb', 'how they did it', 'adventures in woodworking', 'on the cover', 'cover',
  'readers? gallery', 'follow ?up', 'tool forum.*', 'tool test', 'tricks of the trade', 'glossary', 'current work', 'chapter', 'c h a p t e r', 'part', 'section', 'step',
  'the drawing board', 'in every issue.*', 'a closer look', 'how to use this book', 'sources', 'suppliers', 'resources', 'further reading', 'news.*', 'the woodcraft scene', 'flexner on finishing',
  'arts (and|&)? ?mysteries', 'i can do that', 'issue', 'caption the cartoon.*', 'out of the woodwork', 'table of contents', 'contents', 'title page', 'workshop tips', 'handy hints',
  'well ?equipped shop', 'a great american woodworker', 'oops.*', 'welcome', 'classifieds?', 'addenda.*', 'continued on page', 'copyright', 'next (issue|month)', 'acknowledge?ments',
  'from the editor', 'editor.*', 'about the (author|authors|furniture makers).*', 'slide number', 'first person', 'end grain', 'design matters', 'my shop', 'woodsmith ?com',
  'or advertising.*', 'metric conversion.*', 'credits', 'dedication', 'foreword', 'preface', 'conclusion', 'appendix.*', 'advertis.*', 'subscri.*', 'songs from the shop.*', 'shop talk',
];
const COLUMN_RE = new RegExp(`^(${COLUMN_WORDS.join('|')})$`);

const PROJECT_WORDS = /\b(table|tables|desk|bench|chair|stool|rocker|cabinet|cupboard|chest|dresser|bureau|highboy|lowboy|secretary|armoire|wardrobe|bookcase|bookshelf|shelf|shelves|shelving|bed|bunk|cradle|crib|headboard|nightstand|box|boxes|tray|cutting board|chopping board|board game|planter|birdhouse|bird house|feeder|clock|lamp|mirror|frame|stand|rack|organizer|caddy|tote|trestle|sideboard|buffet|hutch|credenza|console|vanity|cart|chest|trunk|toy|puzzle|stool|step stool|sawhorse|saw horse|workbench|bench|tool chest|tool cabinet|jig|sled|bowl|spoon|candle|coaster|sign|garden|arbor|pergola|gazebo|adirondack|swing|picnic|deck chair|trellis|doghouse|dog house|coop|shed|entertainment center|tv stand|media|closet|door|gate|cabinetry|kitchen|island|pantry|tower|stand|holder|display|case|music cabinet|bookends?|tansu|settle|morris|stickley|shaker|windsor|mission)(?:e?s)?\b/;

const TECHNIQUE_WORDS = /\b(how to|technique|techniques|joint|joints|joinery|dovetail|mortise|tenon|sharpen|sharpening|finish|finishing|glue|gluing|clamp|clamping|sanding|veneer|veneering|router|routing|tablesaw|table saw|bandsaw|lathe|turning|planing|plane|chisel|jointer|planer|drill|layout|measuring|wood movement|lumber|milling|safety|dust|bending|inlay|marquetry|carving|spray|stain|varnish|shellac|lacquer|oil|wax|paint|tips|basics|guide)\b/;

const ADVANCED = /\b(highboy|lowboy|secretary|slant[- ]front|block[- ]front|bombe|chippendale|queen anne|federal|sheraton|hepplewhite|cabriole|ball[- ]and[- ]claw|claw and ball|windsor|rocking chair|rocker|chairs?|settee|marquetry|inlay|veneer(ed|ing)?|tambour|bent lamination|steam[- ]bend|curved|carv(ed|ing)|tall clock|grandfather|longcase|armoire|desk on frame|bow[- ]front|serpentine|spiral|compound|coopered|hand[- ]cut dovetails?|french polish|marquetry|harpsichord|guitar|instrument|canoe|boat|kayak)(?:e?s)?\b/;
const BEGINNER = /\b(cutting board|chopping board|serving board|coaster|birdhouse|bird house|bird feeder|feeder|planter|planter box|picture frame|frame|step stool|stool|sawhorse|saw horse|2 ?x ?4|two[- ]by[- ]four|pallet|scrap ?wood|simple|easy|basic|quick|weekend|beginner|first|toy|puzzle|tray|caddy|tote|box|crate|bookends?|shelf|wall shelf|floating shelf|coat rack|key holder|sign|garden bed|raised bed|raised garden|compost|bench|picnic|french cleat|organizer|holder|rack|magnetic box|spoon|dice tower|utensils?|tongs|colander|plant stand)(?:e?s)?\b/;
const INTERMEDIATE = /\b(table|desk|cabinet|bookcase|dresser|chest|bed|bunk|nightstand|end table|side table|coffee table|hutch|sideboard|buffet|entertainment|vanity|wardrobe|workbench|tool chest|drawer|doors?|frame[- ]and[- ]panel|mortise|tenon|dovetail|finger joint|box joint|morris|mission|shaker|stickley|arts (and|&) crafts|trestle|console|credenza|kitchen|island|closet|built[- ]in|adirondack|swing|arbor|pergola|clock|spice box|jewelry box|humidor|silver chest|blanket chest|tool cabinet|workbench|cabinetmaker'?s bench|joiner'?s bench|wall cabinet|frame and panel|cupboard)(?:e?s)?\b/;

/** 'column' (regular department / front matter), 'project', 'technique' or 'other'. */
export function topicKind(topic, source, file) {
  const t = String(topic).toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length < 3 || /^\d+$/.test(t) || COLUMN_RE.test(t)) return 'column';
  if (file && (file.kind === 'manual' || file.kind === 'poster')) return 'other'; // reference material, not projects
  if (/individual plan|plan inside zip|archive project/i.test(source)) return 'project';
  if (file && file.kind === 'plan' && /asset filename|native document|word document/i.test(source)) return 'project';
  if (/\b(how to|techniques?|tips|basics|guide to|sharpen\w*|finishing|joinery|joints?|hardware|carving|construction|accessories|tools)\b/.test(t)) return 'technique';
  if (PROJECT_WORDS.test(t.replace(/\btable saws?\b|\bbench (grinder|plane|chisel)s?\b|\bdrill press\b|\brouter table\b/g, ''))) return 'project';
  if (TECHNIQUE_WORDS.test(t)) return 'technique';
  return 'other';
}

/** {level: 'Beginner'|'Intermediate'|'Advanced'|'', estimated: true} */
export function estimateSkill(topic, file, kind) {
  if (kind === 'column') return { level: '', estimated: true };
  const t = `${topic} ${kind === 'project' && file?.kind === 'plan' ? file.title : ''}`.toLowerCase();
  let level = '';
  if (ADVANCED.test(t)) level = 'Advanced';
  else if (INTERMEDIATE.test(t)) level = 'Intermediate';
  else if (BEGINNER.test(t)) level = 'Beginner';
  else if (kind === 'project') level = 'Intermediate';
  // Small simple versions of bigger forms
  if (level === 'Intermediate' && /\b(simple|easy|basic|quick|weekend|2 ?x ?4|pallet|beginner)\b/.test(t)) level = 'Beginner';
  if (level === 'Beginner' && /\b(dovetail(ed)?|curved|carved|veneer)\b/.test(t)) level = 'Intermediate';
  return { level, estimated: true };
}
