/**
 * Compiled timeline data: the files under `public/generated/timeline/`.
 *
 * Types only, no runtime code. The source of truth is docs/timeline/compiled-contract.md:
 * names and optionality here match it exactly; change both together.
 *
 * Presence rule: a key typed `T | null` is always present; a key marked `?` is omitted when
 * absent (never `null`). Lists are always present (`[]` when empty), except `refersTo`, where
 * `null` means unresearched or all targets were removed in `checked`. An explicit empty list
 * means the writing itself is the event.
 */

// ---------------------------------------------------------------------------------------------
// Shared values
// ---------------------------------------------------------------------------------------------

export type Lang = 'en' | 'it' | 'pt';

/** `en` is the base; show `text[lang] ?? text.en`. */
export interface LangText {
   en: string;
   it?: string;
   pt?: string;
}

/** Inclusive verse ids `BBCCCVVV`; verse `000` = whole chapter. */
export type VerseRange = [ start: number, end: number ];

/** WGS 84 `[lon, lat]`. */
export type Position = [ lon: number, lat: number ];

export interface Source {
   cite: string;
   /** Always `https:`. */
   url?: string;
   /** Present when the whole `cite` is a Bible reference. */
   verses?: VerseRange[];
}

export type Confidence = 'high' | 'medium' | 'low' | 'unverified';
export type Review = 'pending' | 'checked';
export type Scope = 'bible' | 'world';
export type Importance = 'major' | 'normal' | 'minor';
export type PaletteKey = 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'c7' | 'c8' | 'c9' | 'c10' | 'c11' | 'c12';

/** Every entry (a record with an `id`) carries these, as effective values. */
export interface EntryMeta {
   confidence: Confidence;
   review: Review;
   reviewedBy?: string;
   /** Contributor ids (`c_` + 10 characters), present only when a contribution credits the entry. */
   contributedBy?: string[];
   sources: Source[];
   /** Links removed from this entry in the `checked` set; always 0 in `all`. */
   unverifiedLinks: number;
}

// ---------------------------------------------------------------------------------------------
// Dates (astronomical years: 1 CE = 1, 1 BCE = 0, 607 BCE = -606)
// ---------------------------------------------------------------------------------------------

export type Qualifier = 'exact' | 'circa' | 'before' | 'after' | 'between';
export type Precision = 'year' | 'decade' | 'century';

/** Extras of any date; `confidence`/`sources` only when the date has its own. */
export interface DateMeta {
   label?: LangText;
   /** Omitted = JW chronology. */
   chronology?: 'secular';
   confidence?: Confidence;
   sources?: Source[];
}

export interface AltInstant extends DateMeta {
   lo: number | null;
   hi: number | null;
   q: Qualifier;
   p: Precision;
}

export interface Instant extends AltInstant {
   alt?: AltDate[];
}

export interface AltSpan extends DateMeta {
   from: Instant | null;
   to: Instant | null;
}

export interface Span extends AltSpan {
   alt?: AltDate[];
}

/** An alternative dating: same shapes, no nested `alt`. */
export type AltDate = AltInstant | AltSpan;

/** A `Span` is the one with a `from` key. */
export type When = Instant | Span;

export type ZoneId = 'main' | 'gap' | 'modern' | 'future';

/** Shared boundaries use the later zone (100 = gap, 1870 = modern). Clamp years after 2050 to modern. */
export interface Zone {
   id: ZoneId;
   from: number | null;
   to: number | null;
   scale: 'linear' | 'break' | 'ordinal';
}

export interface Axis {
   start: number;
   end: number;
   zones: Zone[];
}

// ---------------------------------------------------------------------------------------------
// manifest.json
// ---------------------------------------------------------------------------------------------

export interface FileRef {
   /** First 16 hex chars of the SHA-256 of the file; fetch `<path>?v=<hash>`. */
   hash: string;
   /** Uncompressed size. */
   bytes: number;
}

export interface TimelineCounts {
   regions: number;
   places: number;
   groups: number;
   territories: number;
   people: number;
   lineages: number;
   events: number;
   journeys: number;
   prophecies: number;
   fulfilments: number;
   books: number;
   chapters: number;
   articles: number;
}

/** `all` = every entry; `checked` = only entries whose effective review is `checked`. */
export type SetId = 'all' | 'checked';

export interface SetManifest {
   dataHash: string;
   counts: TimelineCounts;
   /** Path relative to `timeline/<set>/` → file; every file of the set except article bodies. */
   files: Record<string, FileRef>;
}

export interface TimelineManifest {
   format: 'bibliamap-timeline';
   /** The sets layout is the first released version 3 shape. */
   version: 3;
   languages: Lang[];
   passageBuckets: number;
   /** Used when the URL has no valid `?set=`. */
   defaultSet: 'all';
   sets: Record<SetId, SetManifest>;
   /** `timeline/checklists.json`, outside the sets. */
   checklists: FileRef;
}

// ---------------------------------------------------------------------------------------------
// core.json
// ---------------------------------------------------------------------------------------------

export interface Region extends EntryMeta {
   id: string;
   name: LangText;
   /** Shorter name for the gutter, chips and headings; the full name stays in titles and labels. */
   short: LangText | null;
   aliases: string[];
   parent: string | null;
   top: string;
   color: PaletteKey;
   lat: number | null;
   lon: number | null;
}

export type GroupKind = 'nation' | 'kingdom' | 'empire' | 'tribe' | 'dynasty' | 'sect' | 'congregation' | 'other';

export interface Group extends EntryMeta {
   id: string;
   name: LangText;
   /** Shorter name for narrow views (a world power's band); `null` when the data gives none. */
   short: LangText | null;
   aliases: string[];
   kind: GroupKind;
   scope: Scope;
   importance: Importance;
   parent: string | null;
   when: When | null;
   regions: string[];
   places: string[];
   color: PaletteKey;
   territories: string[];
   refs: VerseRange[];
   tags: string[];
}

export type PlaceKind = 'city' | 'mountain' | 'water' | 'island' | 'site' | 'area';

export type PlaceEnded = { event: string } | { text: LangText };

export interface PlaceToday {
   name: LangText | null;
   state: 'inhabited' | 'ruins' | 'unknown' | null;
}

export interface Place extends EntryMeta {
   id: string;
   name: LangText;
   aliases: string[];
   kind: PlaceKind;
   region: string;
   lat: number | null;
   lon: number | null;
   when: When | null;
   ended: PlaceEnded | null;
   today: PlaceToday | null;
   importance: Importance;
   refs: VerseRange[];
}

export interface Book extends EntryMeta {
   book: number;
   slug: string;
   name: LangText;
   chapters: number;
   written: When | null;
   composed: When | null;
   writers: string[];
   writersLabel: LangText | null;
   regions: string[];
   places: string[];
   placeName: LangText | null;
   refersTo: RefersTo[] | null;
}

export interface Lineage extends EntryMeta {
   id: string;
   title: LangText;
   from: string;
   to: string;
   through: string[];
   /** Every person from `from` down to `to`, inclusive. */
   path: string[];
   refs: VerseRange[];
}

export interface TimelineCore {
   axis: Axis;
   /** Former id → current id. */
   redirects: Record<string, string>;
   /** Ids in `people-minor.json` / `events-minor.json`, sorted byte-wise: the id → file lookup. */
   minor: { people: string[]; events: string[] };
   regions: Region[];
   groups: Group[];
   places: Place[];
   books: Book[];
   lineages: Lineage[];
}

// ---------------------------------------------------------------------------------------------
// events.json
// ---------------------------------------------------------------------------------------------

export interface TimelineEvent extends EntryMeta {
   id: string;
   title: LangText;
   kind: 'event' | 'era';
   short: LangText | null;
   scope: Scope;
   importance: Importance;
   when: When;
   regions: string[];
   places: string[];
   people: string[];
   groups: string[];
   partOf: string | null;
   parts: string[];
   color: PaletteKey | null;
   refs: VerseRange[];
   tags: string[];
}

/** Shape of both `events.json` (major and normal) and `events-minor.json` (minor). */
export interface TimelineEventsFile {
   events: TimelineEvent[];
}

// ---------------------------------------------------------------------------------------------
// people.json
// ---------------------------------------------------------------------------------------------

export type DescentKind = 'blood' | 'legal';

export type Role =
   | 'lived'
   | 'reigned'
   | 'judged'
   | 'prophesied'
   | 'served'
   | 'ministered'
   | 'governed'
   | 'led'
   | 'exiled'
   | 'imprisoned'
   | 'travelled';

export type PersonRole = 'patriarch' | 'judge' | 'king' | 'queen' | 'prophet' | 'priest' | 'apostle' | 'disciple' | 'ruler';

/** A person's colour: from `roles[0]` by the contract's fixed table; no role = `neutral`. */
export type PersonColor = PaletteKey | 'neutral';

export type Sex = 'male' | 'female';

export type RelationKind = 'sibling' | 'relative' | 'companion' | 'disciple' | 'successor' | 'servant' | 'opponent';

export interface Period {
   regions: string[];
   places: string[];
   when: When;
   role: Role;
   of: string | null;
   label: LangText | null;
   /** Set only on periods derived from a journey. */
   journey: string | null;
   confidence: Confidence;
   sources: Source[];
}

export interface ParentLink {
   person: string;
   kind: DescentKind;
   label: LangText | null;
   confidence: Confidence;
   sources: Source[];
}

export interface AncestorLink {
   person: string;
   kind: DescentKind;
   label: LangText | null;
   refs: VerseRange[];
   confidence: Confidence;
   sources: Source[];
}

/** Reverse of a parent or ancestor link, with the same `label`. */
export interface KinLink {
   person: string;
   kind: DescentKind;
   label: LangText | null;
}

export interface Relation {
   person: string;
   kind: RelationKind;
   label: LangText | null;
   confidence: Confidence;
   sources: Source[];
}

export interface RelatedFrom {
   person: string;
   kind: RelationKind;
   label: LangText | null;
}

export interface Person extends EntryMeta {
   id: string;
   name: LangText;
   /** Shorter name where the context says what the name's parenthesis adds (a king in his kingdom's row). */
   short: LangText | null;
   aliases: string[];
   sex: Sex | null;
   scope: Scope;
   importance: Importance;
   roles: PersonRole[];
   color: PersonColor;
   born: Instant | null;
   died: Instant | null;
   region: string | null;
   periods: Period[];
   parents: ParentLink[];
   ancestors: AncestorLink[];
   children: KinLink[];
   descendants: KinLink[];
   spouses: string[];
   relations: Relation[];
   relatedFrom: RelatedFrom[];
   groups: string[];
   tags: string[];
   refs: VerseRange[];
   writings: number[];
   lineages: string[];
}

/** Shape of both `people.json` (major and normal) and `people-minor.json` (minor). */
export interface TimelinePeopleFile {
   people: Person[];
}

// ---------------------------------------------------------------------------------------------
// chapters.json
// ---------------------------------------------------------------------------------------------

export type RefersToMode = 'narrates' | 'recalls' | 'foretells';

interface RefersToBase {
   /** Date the curve lands on (copied by the compile step); `null` for `future`. */
   at: When | null;
   mode: RefersToMode | null;
   forward: boolean | null;
   label: LangText | null;
   /** Empty = the whole chapter. */
   refs: VerseRange[];
   /** A prophecy that already draws this curve. */
   prophecy?: string;
   confidence: Confidence;
   sources: Source[];
}

export interface RefersToEvent extends RefersToBase {
   target: 'event';
   event: string;
}

export interface RefersToPerson extends RefersToBase {
   target: 'person';
   person: string;
   /** `null` = the whole life. */
   when: When | null;
}

export interface RefersToPeriod extends RefersToBase {
   target: 'period';
   when: When;
   regions: string[];
   places: string[];
}

export interface RefersToFuture extends RefersToBase {
   target: 'future';
}

export type RefersTo = RefersToEvent | RefersToPerson | RefersToPeriod | RefersToFuture;

export type WrittenFrom = 'chapter' | 'composed' | 'book';

/**
 * A section carries `verses` and only the keys that differ from its resolved chapter.
 * The compiler omits `reviewedBy` on pending chapters, sections and entries. Readers ignore
 * the inherited `reviewedBy` when a section's effective `review` is `pending`.
 */
export interface Section {
   verses: [ from: number, to: number ];
   written?: When;
   writtenFrom?: WrittenFrom;
   writers?: string[];
   writersLabel?: LangText | null;
   regions?: string[];
   places?: string[];
   placeName?: LangText | null;
   refersTo?: RefersTo[] | null;
   confidence?: Confidence;
   sources?: Source[];
   review?: Review;
   reviewedBy?: string;
   contributedBy?: string[];
}

export interface Chapter extends EntryMeta {
   id: string;
   book: number;
   chapter: number;
   /** `null` only in `checked`, for a chapter whose writing data is not checked. */
   written: When | null;
   writtenFrom: WrittenFrom | null;
   writers: string[];
   writersLabel: LangText | null;
   regions: string[];
   places: string[];
   placeName: LangText | null;
   refersTo: RefersTo[] | null;
   prophecies: string[];
   sections: Section[];
}

export interface TimelineChaptersFile {
   chapters: Chapter[];
}

// ---------------------------------------------------------------------------------------------
// prophecies.json
// ---------------------------------------------------------------------------------------------

export type FulfilmentKind = 'literal' | 'partial' | 'major' | 'type' | 'antitype';

export interface Fulfilment extends EntryMeta {
   id: string;
   kind: FulfilmentKind;
   event: string | null;
   when: When | null;
   future: boolean;
   order: number | null;
   zone: ZoneId;
   zoneEnd: ZoneId | null;
   beforeWriting: boolean;
   extends: string | null;
   extendedBy: string[];
   label: LangText | null;
   people: string[];
   groups: string[];
   regions: string[];
   places: string[];
   refs: VerseRange[];
}

export interface Prophecy extends EntryMeta {
   id: string;
   title: LangText;
   refs: VerseRange[];
   chapters: string[];
   /** `null` only in `checked`, when it would come from a blanked chapter. */
   spoken: When | null;
   spokenFrom: 'prophecy' | WrittenFrom | null;
   by: string[];
   regions: string[];
   places: string[];
   importance: Importance;
   tags: string[];
   fulfilments: Fulfilment[];
}

/** The Prophecies view loads people.json at idle for writers and the people named in `by`. */
export interface TimelinePropheciesFile {
   prophecies: Prophecy[];
}

// ---------------------------------------------------------------------------------------------
// territories.json
// ---------------------------------------------------------------------------------------------

export interface Territory extends EntryMeta {
   id: string;
   group: string;
   name: LangText;
   when: When;
   within: string[];
   divisions: string[];
   importance: Importance;
   color: PaletteKey;
   bbox: [ west: number, south: number, east: number, north: number ];
   /** Polygons → rings (outer CCW first, holes CW; open) → positions. Keep three-position rings as written. */
   polygons: Position[][][];
}

export interface TimelineTerritoriesFile {
   territories: Territory[];
}

// ---------------------------------------------------------------------------------------------
// journeys.json
// ---------------------------------------------------------------------------------------------

export type TravelBy = 'land' | 'sea' | 'river' | 'unknown';

export interface Route {
   points: Position[];
   confidence: Confidence;
   sources: Source[];
}

export interface Leg {
   from: string;
   to: string;
   by: TravelBy;
   when: When | null;
   days: number | null;
   people: string[];
   via: string[];
   route: Route | null;
   path: Position[] | null;
   supposed: boolean;
   distanceKm: number | null;
   refs: VerseRange[];
   label: LangText | null;
   confidence: Confidence;
   sources: Source[];
}

export interface Journey extends EntryMeta {
   id: string;
   title: LangText;
   people: string[];
   when: When;
   color: PaletteKey;
   importance: Importance;
   stops: string[];
   distanceKm: number | null;
   legs: Leg[];
   refs: VerseRange[];
}

export interface TimelineJourneysFile {
   journeys: Journey[];
}

// ---------------------------------------------------------------------------------------------
// passages/<bb>.json
// ---------------------------------------------------------------------------------------------

export type PassageMode = 'narrates' | 'speaks' | 'recalls' | 'foretells' | 'wrote';
export type PassageFrom = 'refs' | 'passage' | 'refersTo' | 'prophecy' | 'writer';

export interface Passage {
   mode: PassageMode;
   refs: VerseRange[];
   from: PassageFrom;
   chapter: string | null;
   prophecy: string | null;
   fulfilment: string | null;
   label: LangText | null;
   confidence: Confidence;
   sources: Source[];
}

export interface TimelinePassagesFile {
   /** Person, event or group id → its passages; a missing key means none. */
   byEntry: Record<string, Passage[]>;
}

// ---------------------------------------------------------------------------------------------
// research/index.json and research/<id>.<lang>.json
// ---------------------------------------------------------------------------------------------

export type EntryKind =
   | 'region'
   | 'place'
   | 'group'
   | 'territory'
   | 'person'
   | 'lineage'
   | 'event'
   | 'journey'
   | 'prophecy'
   | 'fulfilment'
   | 'chapter';

export interface ArticleSummary {
   id: string;
   title: LangText;
   summary: LangText;
   about: string[];
   refs: VerseRange[];
   /** `YYYY-MM-DD`. */
   updated: string;
   /** One key per body that exists, at `research/<id>.<lang>.json`. */
   bodies: { it?: FileRef; en?: FileRef; pt?: FileRef };
   review: Review;
   reviewedBy?: string;
   contributedBy?: string[];
   sources: Source[];
   unverifiedLinks: number;
}

export interface ResearchEntryRef {
   kind: EntryKind;
   name: LangText;
}

export interface ResearchIndex {
   /** Newest first. */
   articles: ArticleSummary[];
   /** Entry or chapter id → article ids, newest first. */
   byEntry: Record<string, string[]>;
   /** Every id named in any `about`. */
   entries: Record<string, ResearchEntryRef>;
}

/** Plain text, rendered as a text node. */
export type Inline =
   | string
   | { type: 'emphasis' | 'strong'; children: Inline[] }
   | { type: 'code'; text: string }
   | { type: 'break' }
   | { type: 'link'; href: string; host: string; children: Inline[] }
   | { type: 'entry'; id: string; kind: EntryKind; children: Inline[] }
   | { type: 'verse'; refs: VerseRange[]; children: Inline[] };

export type TableAlign = 'left' | 'center' | 'right' | null;

export type Block =
   | { type: 'heading'; level: 2 | 3 | 4; anchor: string; children: Inline[] }
   | { type: 'paragraph'; children: Inline[] }
   | { type: 'list'; ordered: boolean; start: number | null; items: Block[][] }
   | { type: 'quote'; children: Block[] }
   | { type: 'table'; align: TableAlign[]; head: Inline[][]; rows: Inline[][][] }
   | { type: 'rule' };

export interface ArticleBody {
   id: string;
   lang: Lang;
   blocks: Block[];
}

// ---------------------------------------------------------------------------------------------
// checklists.json (top level, beside the manifest; internal review page only)
// ---------------------------------------------------------------------------------------------

export type ChecklistStatus = 'todo' | 'pending' | 'checked';

export interface ChecklistCounts {
   total: number;
   todo: number;
   pending: number;
   checked: number;
}

export interface ChecklistItem {
   id: string;
   name: LangText;
   kind: string | null;
   firstRef: VerseRange[];
   otherRefs: VerseRange[];
   what: string | null;
   needsCheck: boolean;
   /** Effective entry id (without any `article:` prefix), or `null`. */
   entry: string | null;
   entryKind: EntryKind | 'article' | null;
   status: ChecklistStatus;
   reviewedBy?: string;
}

export interface ChecklistList {
   /** File name without `.csv`. */
   list: string;
   counts: ChecklistCounts;
   /** CSV order. */
   items: ChecklistItem[];
}

export interface ChecklistsFile {
   /** Sorted by `list`. */
   lists: ChecklistList[];
   counts: ChecklistCounts;
}

// ---------------------------------------------------------------------------------------------
// review-marks.json (written by the review page, read by the `bibliamap-timeline` CLI)
// ---------------------------------------------------------------------------------------------

export interface ReviewMarks {
   format: 'bibliamap-review-marks';
   version: 1;
   by: string;
   /** `YYYY-MM-DD`. */
   date: string;
   /** Entry ids, chapter ids, `book:<slug>` for a writing file, or `article:<id>`; sorted. */
   checked: string[];
   unchecked: string[];
}
