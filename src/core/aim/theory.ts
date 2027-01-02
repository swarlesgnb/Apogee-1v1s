/**
 * What Apogee believes about aiming, in one place, with where each belief came from.
 *
 * Every cue the coach gives, every drill it picks and every page of the Theory screen reads
 * from here, so the app cannot teach one thing and prescribe another. docs/aim-theory.md is
 * the long form: what was read, what it measured, and where sources disagree.
 *
 * Three grades, because they are not the same kind of knowledge:
 *
 *   measured   a study with data, on aiming or close to it
 *   mixed      studies exist and disagree, or the effect is mostly outside aiming
 *   coaching   what very good aimers teach. Nobody has tested it; nobody better has said otherwise.
 */

export type Kind = "clicking" | "tracking" | "switching";
export type Grade = "measured" | "mixed" | "coaching";

export const SKILLS = [
  "Static Clicking", "Dynamic Clicking", "Precise Tracking",
  "Reactive Tracking", "Speed Switching", "Evasive Switching",
] as const;
export type Skill = (typeof SKILLS)[number];
export const isSkill = (v: unknown): v is Skill => SKILLS.includes(v as Skill);

export interface Source { id: string; name: string; url: string }

export const SOURCES: Source[] = [
  { id: "voltaic", name: "Voltaic, Starting Your Aim Journey", url: "https://docs.google.com/document/d/1JoNtoHK9GgJCjE-7yQxKXkpAkGJyOBBipiZqPNYwECs/edit" },
  { id: "weakness", name: "Voltaic, weakness-specific routines", url: "https://docs.google.com/document/d/1oNUBAaLovS0oMLn0_z3BEPT0_txlRtugr0Qzxqp0SvI/edit" },
  { id: "listman", name: "Listman et al. 2021, 7,174 Aimlabs players", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8720934/" },
  { id: "interleave", name: "Contextual interference meta-analysis, retention, 2024", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11237090/" },
  { id: "transfer", name: "Contextual interference meta-analysis, transfer, 2024", url: "https://pubmed.ncbi.nlm.nih.gov/39205981/" },
  { id: "rest", name: "Micro-offline gains study, 2025", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC12595466/" },
  { id: "spacing", name: "Vardal et al. 2022, 162,417 League of Legends players", url: "https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0275843" },
  { id: "challenge", name: "Guadagnoli and Lee 2004, the challenge point", url: "https://www.researchgate.net/publication/8574634_Challenge_Point_A_Framework_for_Conceptualizing_the_Effects_of_Various_Practice_Conditions_in_Motor_Learning" },
  { id: "tension", name: "Viscose, Tension Management in Aiming", url: "https://rawinput.net/resources/tension" },
  { id: "speedmatch", name: "MattyOW, How to Speed Match", url: "https://rawinput.net/resources/speedmatching" },
  { id: "fluidity", name: "MattyOW, Fluidity in Static Clicking", url: "https://rawinput.net/resources/staticfluidity" },
  { id: "threshold", name: "MattyOW, threshold routines", url: "https://rawinput.net/resources/threshold" },
  { id: "tips", name: "MattyOW, a tip for every category", url: "https://rawinput.net/resources/tipforallcats" },
  { id: "reactivity", name: "MattyOW, Pure Reactivity", url: "https://rawinput.net/resources/purreactivity" },
  { id: "cheese", name: "MattyOW, score farming and cheesing", url: "https://rawinput.net/resources/scorefarm" },
];

export interface SkillTheory {
  skill: Skill;
  kind: Kind;
  /** What the skill is, in one sentence. */
  is: string;
  /** What a good run feels like. */
  feels: string;
  /** Short enough to hold in mind during a run. The first is the default. */
  cues: string[];
  mistake: { wrong: string; right: string };
  /** Recommended cm/360 range. */
  cm: [number, number];
  sources: string[];
}

export const THEORY: Record<Skill, SkillTheory> = {
  "Static Clicking": {
    skill: "Static Clicking", kind: "clicking",
    is: "Targets that just sit there. Your score is how fast you get from one kill to the next.",
    feels: "One big move, one tiny fix, click. Your eyes are already on the next one.",
    cues: ["Look at the next target before this one dies.", "One big move, one small fix, click.", "Loosen up halfway through the flick."],
    mistake: {
      wrong: "Flying past the target, then shuffling back in three or four tiny moves.",
      right: "Landing just short and easing on, so the fix goes the way you were already moving.",
    },
    cm: [30, 60], sources: ["voltaic", "weakness", "fluidity", "tension"],
  },
  "Dynamic Clicking": {
    skill: "Dynamic Clicking", kind: "clicking",
    is: "Moving targets, one click each. Half of it is reading where they're going.",
    feels: "You get there, move with it for a sec, and click once you know you're on it.",
    cues: ["Move with it for a sec, then click.", "Watch the target, not your crosshair.", "Not sure? Stay on it a bit longer."],
    mistake: {
      wrong: "Flicking to where the target is right now and clicking as it leaves.",
      right: "Getting on its path first, so you're both moving together when you click.",
    },
    cm: [30, 60], sources: ["voltaic", "weakness", "tips"],
  },
  "Precise Tracking": {
    skill: "Precise Tracking", kind: "tracking",
    is: "A small target on a path you can read. The hard part is staying steady while you move.",
    feels: "One long move instead of loads of tiny ones. Firm hand, no shake.",
    cues: ["One long motion, not loads of small ones.", "Keep the same grip the whole way across.", "Use your arm for the long sweeps."],
    mistake: {
      wrong: "Catching up in little jumps and overshooting a bit every time.",
      right: "Matching its speed first. After that there's barely anything left to fix.",
    },
    cm: [25, 35], sources: ["voltaic", "weakness", "speedmatch"],
  },
  "Reactive Tracking": {
    skill: "Reactive Tracking", kind: "tracking",
    is: "A target that turns whenever it feels like it. Follow it, don't guess.",
    feels: "You sit a touch behind it, so when it turns, it turns into your crosshair.",
    cues: ["Don't turn until it actually turns.", "Sit slightly behind it, not in front.", "Relax between turns and save the grip for the turn itself."],
    mistake: {
      wrong: "Guessing the turn. You nail half of them and you're nowhere near it for the rest.",
      right: "Holding your line until it moves, then one clean change of direction.",
    },
    cm: [25, 35], sources: ["voltaic", "weakness", "reactivity", "tension"],
  },
  "Speed Switching": {
    skill: "Speed Switching", kind: "switching",
    is: "Easy targets that take a moment to kill. You save time by getting between them faster.",
    feels: "Straight lines. You're already leaving on the last hit, before the kill sound.",
    cues: ["Nearest target next, straight line.", "Leave on the last hit, don't wait for the kill sound.", "Pick the next one while you finish this one."],
    mistake: {
      wrong: "Waiting for the kill to show up, then looking around for the next one.",
      right: "Knowing where you're going before you leave.",
    },
    cm: [30, 50], sources: ["voltaic", "weakness", "tips"],
  },
  "Evasive Switching": {
    skill: "Evasive Switching", kind: "switching",
    is: "Targets that dodge while you're killing them. Flick, actually track it, flick again.",
    feels: "Fast and loose between targets, steady once you're on one. You finish every kill.",
    cues: ["Land soft, then track.", "Finish the kill before you leave.", "Take whichever one's easiest to hit right now."],
    mistake: {
      wrong: "Showing up with a tight arm and shaking on the target for half a second.",
      right: "Squeezing at the start of the flick, then landing loose enough to track.",
    },
    cm: [30, 50], sources: ["voltaic", "weakness", "tips", "tension"],
  },
};

/**
 * One way to play a run on purpose. A lens narrows a run to a single job with a number that
 * says whether it was done, so a worse score can still be a better rep.
 */
export type LensKey = "free" | "silk" | "redline" | "scout" | "even" | "finish" | "hold" | "settle" | "mix" | "call";
export type Metric = "done" | "acc" | "pace" | "stall" | "fade" | "ttk" | "score" | "call";

export interface Lens { key: LensKey; name: string; metric: Metric; ask: string; why: string }

export const LENSES: Record<LensKey, Lens> = {
  free: { key: "free", name: "Warm-up", metric: "done", ask: "Play it loose. This one doesn't count for anything.", why: "Your first few runs of the day are usually a bit worse. Get them out of the way here." },
  silk: { key: "silk", name: "Clean", metric: "acc", ask: "Go as slow as you need. Only accuracy counts here.", why: "Get it clean first, then speed it back up." },
  redline: { key: "redline", name: "Redline", metric: "pace", ask: "Go faster than feels comfortable. Misses don't matter on this one.", why: "You've got accuracy to spare, so go see how fast you can get." },
  scout: { key: "scout", name: "Eyes ahead", metric: "stall", ask: "Find the next target before you finish this one.", why: "Your hand's fast enough. You're losing time working out where to go." },
  even: { key: "even", name: "Even burn", metric: "fade", ask: "Start at a pace you can keep, then keep it.", why: "You slow down in the last twenty seconds. Usually that's your grip getting tight." },
  finish: { key: "finish", name: "Finish it", metric: "ttk", ask: "Land soft and kill it in one go.", why: "You get to targets fine. You're losing time once you're there." },
  hold: { key: "hold", name: "Stay on", metric: "acc", ask: "Just stay on target. Nothing else counts on this one.", why: "Tracking is just staying on it, so that's all this looks at." },
  settle: { key: "settle", name: "Put it together", metric: "score", ask: "Play it normally and see if the last few runs stuck.", why: "Back to a normal run with what you just practiced." },
  mix: { key: "mix", name: "Mixed", metric: "score", ask: "One run, then something else. No second tries.", why: "Swapping every run feels worse but tends to stick better, and it's what a match is like anyway." },
  call: { key: "call", name: "Call your shot", metric: "call", ask: "Say what you'll score, then go try to hit it.", why: "It's good to know what you can actually do. Then you can tell when it's just a bad day." },
};

export type FaultKey =
  | "rushing" | "holding-back" | "stalling" | "fading" | "slow-finish"
  | "overmatched" | "coasting" | "unsteady" | "balanced" | "new"
  | "overflick" | "doubt" | "tense" | "predicting" | "late" | "shaky" | "lost" | "leaving-early";

export interface Fault {
  key: FaultKey;
  title: string;
  /** Said to the player, about their own runs. */
  means: string;
  cue: string;
  /** The lenses a focus block runs through, in order. */
  lenses: LensKey[];
  /** Start the block one difficulty down. */
  easier?: boolean;
  sources: string[];
}

const F = (key: FaultKey, title: string, means: string, cue: string, lenses: LensKey[], sources: string[], easier = false): Fault =>
  ({ key, title, means, cue, lenses, sources, easier });

export const FAULTS: Record<FaultKey, Fault> = {
  rushing: F("rushing", "Going faster than you can hit", "You're missing too many shots. Slow down until they land, then speed back up.", "Slow down until they land.", ["silk", "settle"], ["voltaic"]),
  "holding-back": F("holding-back", "You could be going faster", "You barely miss, so there's speed you're not using. Trade a bit of accuracy for it.", "Go a little faster than feels comfortable.", ["redline", "settle"], ["voltaic", "weakness"], true),
  stalling: F("stalling", "Losing time between targets", "You've got more long gaps than on your best runs. Usually that's you working out where to go next.", "Look at the next target before this one dies.", ["scout", "settle"], ["fluidity", "voltaic"]),
  fading: F("fading", "Slowing down before the end", "You finish runs slower than you start them. Usually that's your grip getting tighter.", "Loosen your grip every few targets.", ["even", "settle"], ["tension"]),
  "slow-finish": F("slow-finish", "Slow to finish kills", "You get to targets fine, then take longer to kill them than on your best runs.", "Land soft, then track.", ["finish", "settle"], ["tips", "weakness"]),
  overmatched: F("overmatched", "This difficulty's a bit much right now", "You haven't hit the first rank here yet, and you end up guessing when it's too hard. Drop down one for a bit.", "Get it clean one difficulty down.", ["hold", "settle"], ["challenge", "weakness"], true),
  coasting: F("coasting", "Ready for the next difficulty", "Your scores say you can handle harder than what you're playing. Move up one.", "Your scores will drop for a bit. That's normal.", ["settle"], ["challenge"]),
  unsteady: F("unsteady", "Good runs and bad runs", "Your scores jump around more here than anywhere else, and in a match you only get one go.", "Play a run you could do again.", ["hold", "settle"], ["threshold"]),
  balanced: F("balanced", "Looking good", "Your speed and accuracy both match your best runs, so just keep going.", "Same thing again, push it a tiny bit.", ["settle"], ["voltaic"]),
  new: F("new", "Not enough runs yet", "Play a few here and there'll be something to go on.", "Just play it.", ["free", "settle"], []),
  overflick: F("overflick", "Flicking past targets", "You’re going past targets and having to come back. Try to land just short instead.", "Land just short, then ease on.", ["silk", "settle"], ["tension", "weakness"]),
  doubt: F("doubt", "Waiting to be sure", "You get there, then you hesitate. Click the first time it looks right.", "If it looks right, click.", ["redline", "settle"], ["fluidity", "voltaic"]),
  tense: F("tense", "Gripping too tight", "You said your hand got tight. Squeeze to get moving, then loosen up before you land.", "Squeeze to start, loosen up to land.", ["even", "settle"], ["tension"]),
  predicting: F("predicting", "Guessing the turns", "You said you were guessing. Go easier for a few runs and only turn when it does.", "Don't turn until it actually turns.", ["hold", "settle"], ["voltaic", "weakness"], true),
  late: F("late", "Always a step behind", "You said you felt late. Watch the target instead of your crosshair, and sit just behind it.", "Eyes on the target.", ["hold", "settle"], ["voltaic", "reactivity"]),
  shaky: F("shaky", "Shaky on the target", "You said it felt shaky. That's usually gripping too hard and making too many tiny fixes.", "One long motion, fewer fixes.", ["hold", "settle"], ["speedmatch", "voltaic"], true),
  lost: F("lost", "Losing the target", "You said you lost it. Go a difficulty easier until you can read how it moves again.", "Just find it again first, smooth can wait.", ["hold", "settle"], ["weakness"], true),
  "leaving-early": F("leaving-early", "Leaving before the kill", "You said you were leaving early. Going back for one costs you two flicks.", "Finish it, then go.", ["finish", "settle"], ["weakness"]),
};

/** What only the player can know. Asked after a session; the answer steers the next one. */
export const FEEL: Record<Kind, { key: FaultKey; label: string }[]> = {
  clicking: [
    { key: "overflick", label: "I kept going past targets" },
    { key: "rushing", label: "I clicked before I was on them" },
    { key: "doubt", label: "I kept waiting to be sure" },
    { key: "stalling", label: "I didn't know where to go next" },
    { key: "tense", label: "My hand got tight" },
    { key: "balanced", label: "Felt good" },
  ],
  tracking: [
    { key: "predicting", label: "I was guessing the turns" },
    { key: "late", label: "I was always a bit late" },
    { key: "shaky", label: "It was shaky" },
    { key: "lost", label: "I lost the target completely" },
    { key: "tense", label: "My hand got tight" },
    { key: "balanced", label: "Felt good" },
  ],
  switching: [
    { key: "overflick", label: "I kept flying past targets" },
    { key: "leaving-early", label: "I left before they died" },
    { key: "stalling", label: "I didn't know where to go next" },
    { key: "shaky", label: "I was shaky on targets" },
    { key: "tense", label: "My hand got tight" },
    { key: "balanced", label: "Felt good" },
  ],
};

export interface Principle { title: string; body: string; inApp: string; grade: Grade; sources: string[] }

/** The rules the planner follows, each with what the evidence is actually worth. */
export const PRINCIPLES: Principle[] = [
  { title: "About an hour a day is plenty", grade: "measured", sources: ["listman", "voltaic"],
    body: "Across 7,174 players, next-day improvement was best at around an hour of practice and dropped off after that. Voltaic's coaches say one to two hours tops, then go play your actual game.",
    inApp: "Sessions stop at 60 minutes." },
  { title: "Your first few runs are warm-up", grade: "measured", sources: ["listman"],
    body: "Those same players got a lot better over their first few runs every day, even on something they knew well.",
    inApp: "Apogee works out how many runs you need and tells you if you queue before that." },
  { title: "You keep about half of what you gain", grade: "measured", sources: ["listman"],
    body: "Overnight, players kept somewhere between 40 and 65 percent of that day's gain. So starting below yesterday's best is normal, and you're still ahead.",
    inApp: "Progress is counted in weeks, never against yesterday's best run." },
  { title: "Accuracy comes quick, speed takes ages", grade: "measured", sources: ["listman", "voltaic"],
    body: "In that data accuracy levelled off within days while speed kept going up for months. Voltaic's rule for static: hold 95 percent, go faster until you drop below it, repeat.",
    inApp: "Each skill tells you to speed up, hold or ease off." },
  { title: "Play things you can just about do", grade: "mixed", sources: ["challenge", "weakness"],
    body: "Too easy and you learn nothing new. Too hard and you're just guessing. The idea is well backed up, but nobody knows the exact sweet spot for aim.",
    inApp: "Drill targets come from your own recent runs and move while you play." },
  { title: "Mix it up once it's clean", grade: "mixed", sources: ["interleave", "transfer"],
    body: "In lab studies, switching tasks every run beats repeating one by a lot. In real sports most of that disappears. It barely costs you anything though, and a match is three different scenarios in a row anyway.",
    inApp: "Every session sticks to one thing first, then mixes it up." },
  { title: "Breaks are for your hand", grade: "measured", sources: ["rest"],
    body: "Ten-second rests make your next try better, but you don't learn more from them. Take breaks because your hand and eyes need them.",
    inApp: "Longer sessions have a minute off the mouse." },
  { title: "Spread it over the week", grade: "measured", sources: ["spacing", "listman"],
    body: "Out of 162,417 League of Legends players, the ones who spread the same number of games over more days ended up slightly better. It's a small difference, but it's free.",
    inApp: "The week strip counts days, not hours." },
  { title: "Squeeze, then loosen up", grade: "coaching", sources: ["tension", "speedmatch"],
    body: "Gripping hard gives you fast starts and hard stops, but you can't keep it up. Squeeze at the start of a move and loosen up before you land.",
    inApp: "If you slow down late in runs, the coach blames your grip first." },
  { title: "Changing your sens won't ruin your aim", grade: "coaching", sources: ["voltaic", "tips"],
    body: "Good players use different sens for different skills. Around 30 cm for a full turn suits most people. Slower helps clicking, faster helps tracking.",
    inApp: "Each skill page shows the usual range." },
  { title: "Don't cheese it", grade: "coaching", sources: ["cheese", "voltaic"],
    body: "Zooming in until the targets are huge gets you a better score and teaches you nothing. Same with pausing mid-run to reset your mouse.",
    inApp: "Paused runs don't count when the coach works out your pace." },
  { title: "Aim's only part of it", grade: "coaching", sources: ["voltaic"],
    body: "If you're losing fights to positioning or bad calls, aim training won't fix that.",
    inApp: "Sessions are short so you can go play your actual game after." },
];
