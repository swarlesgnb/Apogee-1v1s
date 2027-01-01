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
    is: "Targets that do not move. The score is how little time passes between two kills.",
    feels: "One big movement, one small correction, click. Your eyes are already on the next target when the click lands.",
    cues: ["Look at the next target before this one dies.", "One big move, one small fix, click.", "Let go of the tension halfway through the flick."],
    mistake: {
      wrong: "Stopping dead past the target, then shuffling back in three or four little moves.",
      right: "Landing just short and easing on. A short flick is corrected in the direction you were already going.",
    },
    cm: [30, 60], sources: ["voltaic", "weakness", "fluidity", "tension"],
  },
  "Dynamic Clicking": {
    skill: "Dynamic Clicking", kind: "clicking",
    is: "Moving targets, one click each. Half of it is reading where the target is going.",
    feels: "You arrive, move with the target for a moment, and click once you know you are on it.",
    cues: ["Match its speed for a moment, then click.", "Watch the target, not your crosshair.", "If you doubt the shot, stay on it a little longer."],
    mistake: {
      wrong: "Flicking at where the target is now and clicking as it leaves.",
      right: "Joining the target's path so that the two of you are moving together when you click.",
    },
    cm: [30, 60], sources: ["voltaic", "weakness", "tips"],
  },
  "Precise Tracking": {
    skill: "Precise Tracking", kind: "tracking",
    is: "A small target on a path you can read. The difficulty is holding still while moving.",
    feels: "One long movement instead of many small ones. The hand is firm and quiet.",
    cues: ["One long motion, not many small ones.", "Keep the same grip pressure through the whole strafe.", "Use your arm for the long sweeps."],
    mistake: {
      wrong: "Catching up in little jumps, each one overshooting a bit.",
      right: "Matching the target's speed first. Once the speeds match, there is little left to fix.",
    },
    cm: [25, 35], sources: ["voltaic", "weakness", "speedmatch"],
  },
  "Reactive Tracking": {
    skill: "Reactive Tracking", kind: "tracking",
    is: "A target that changes direction without warning. You follow it. You do not guess.",
    feels: "You sit a touch behind the target, so that when it turns it turns into your crosshair.",
    cues: ["Keep going until it actually turns.", "Sit slightly behind the target, not in front.", "Relax between turns. Save the tension for the turn itself."],
    mistake: {
      wrong: "Guessing the turn. You are right half the time, and off the target the other half.",
      right: "Holding your line until the target moves, then making one clean change of direction.",
    },
    cm: [25, 35], sources: ["voltaic", "weakness", "reactivity", "tension"],
  },
  "Speed Switching": {
    skill: "Speed Switching", kind: "switching",
    is: "Easy targets that take a moment to kill. The time you win is the time between them.",
    feels: "Straight lines. You leave on the last hit, not on the kill sound.",
    cues: ["Nearest target next, in a straight line.", "Leave on the last hit, not on the kill sound.", "Pick the next target while you finish this one."],
    mistake: {
      wrong: "Waiting for the kill to register, then looking around for somewhere to go.",
      right: "Knowing where you are going before you leave.",
    },
    cm: [30, 50], sources: ["voltaic", "weakness", "tips"],
  },
  "Evasive Switching": {
    skill: "Evasive Switching", kind: "switching",
    is: "Targets that dodge while you kill them. A flick, then real tracking, then another flick.",
    feels: "Fast and loose between targets, quiet on them. Every kill is finished.",
    cues: ["Land soft, then track.", "Finish the kill before you leave.", "Take the target that is easiest to hit right now."],
    mistake: {
      wrong: "Arriving with a tight arm and shaking on the target for half a second.",
      right: "Spending the tension at the start of the flick, and arriving relaxed enough to track.",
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
  free: { key: "free", name: "Warm-up", metric: "done", ask: "Play it loose. The score does not matter.", why: "Your first few runs of a day run below your usual. Spend them here, not on something that counts." },
  silk: { key: "silk", name: "Clean", metric: "acc", ask: "Go as slowly as you need to. Only accuracy counts.", why: "Speed built on misses has to be rebuilt. Get it clean, then get it fast." },
  redline: { key: "redline", name: "Redline", metric: "pace", ask: "Go faster than feels safe. Misses are free.", why: "You are accurate enough to spend some of it. You cannot find a faster pace without visiting it." },
  scout: { key: "scout", name: "Eyes ahead", metric: "stall", ask: "Find your next target before you finish this one.", why: "Your hand is not what is slow here. The time goes on deciding where to go." },
  even: { key: "even", name: "Even burn", metric: "fade", ask: "Start at a pace you can hold, and finish at it.", why: "You slow down in the last twenty seconds. That is usually grip tension that never got let go." },
  finish: { key: "finish", name: "Finish it", metric: "ttk", ask: "Land soft and kill it in one go.", why: "You are getting to targets well enough. The time goes after you arrive." },
  hold: { key: "hold", name: "Stay on", metric: "acc", ask: "Time on target is all that counts.", why: "Tracking has one job. Everything else is how you get there." },
  settle: { key: "settle", name: "Put it together", metric: "score", ask: "Play it normally. Let the last few runs show.", why: "This is where the drill goes back into a real run." },
  mix: { key: "mix", name: "Mixed", metric: "score", ask: "One run, then something else. No second tries.", why: "Changing task every run feels worse and tends to stick better. It is also what a match asks for." },
  call: { key: "call", name: "Call your shot", metric: "call", ask: "Say what you will score, then go and score it.", why: "Knowing what you can do is its own skill. The closer your calls, the better you can tell a bad day from a bad habit." },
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
  rushing: F("rushing", "Going faster than you can hit", "Too many of your shots are missing. Slow down until they stop, then build the speed back up.", "Slow is fine. Missing is not.", ["silk", "settle"], ["voltaic"]),
  "holding-back": F("holding-back", "Accurate enough to go faster", "You rarely miss, which means there is speed you are not using. Spend some accuracy on it.", "Go a little faster than feels safe.", ["redline", "settle"], ["voltaic", "weakness"], true),
  stalling: F("stalling", "Losing time between targets", "More of your gaps are long ones than on your best runs. That time goes on deciding, not on moving.", "Look at the next target before this one dies.", ["scout", "settle"], ["fluidity", "voltaic"]),
  fading: F("fading", "Slowing down before the end", "You finish runs slower than you start them. Usually that is grip tension building up.", "Loosen your grip every few targets.", ["even", "settle"], ["tension"]),
  "slow-finish": F("slow-finish", "Slow to finish kills", "You reach targets, then take longer to kill them than on your best runs.", "Arrive soft, then track.", ["finish", "settle"], ["tips", "weakness"]),
  overmatched: F("overmatched", "This difficulty is too hard for now", "You have not reached the first rank here. Too hard teaches guessing, so build it one step down.", "Get it clean one step down.", ["hold", "settle"], ["challenge", "weakness"], true),
  coasting: F("coasting", "Ready for the next difficulty", "You are playing below what your scores say you can do. Move up a difficulty.", "Expect worse scores. That is the point.", ["settle"], ["challenge"]),
  unsteady: F("unsteady", "Good runs and bad runs", "Your scores swing more here than elsewhere. In a match you only get one try.", "Play the run you can repeat.", ["hold", "settle"], ["threshold"]),
  balanced: F("balanced", "In good shape", "Speed and accuracy are in step with your best runs. Keep building.", "Same again, slightly better.", ["settle"], ["voltaic"]),
  new: F("new", "Not enough runs to read", "A few runs here and Apogee can tell you something useful.", "Just play it.", ["free", "settle"], []),
  overflick: F("overflick", "Flicking past targets", "You’re going past targets and having to come back. Aim to land just short instead.", "Land just short, then ease on.", ["silk", "settle"], ["tension", "weakness"]),
  doubt: F("doubt", "Waiting to be sure", "You’re there, and then you hesitate. Trust the first good moment and take it.", "First good moment, click.", ["redline", "settle"], ["fluidity", "voltaic"]),
  tense: F("tense", "Holding on too tight", "You told us your hand got tight. Use tension in bursts and let it go in between.", "Squeeze to start, let go to land.", ["even", "settle"], ["tension"]),
  predicting: F("predicting", "Guessing the turns", "You told us you were guessing. Go easier for a few runs and only turn when the target does.", "Keep going until it actually turns.", ["hold", "settle"], ["voltaic", "weakness"], true),
  late: F("late", "Always a step behind", "You told us you felt late. Watch the target rather than your crosshair, and sit just behind it.", "Eyes on the target, not the crosshair.", ["hold", "settle"], ["voltaic", "reactivity"]),
  shaky: F("shaky", "Shaky on the target", "You told us it felt shaky. Shake is usually grip pressure plus too many corrections.", "One long motion. Fewer fixes.", ["hold", "settle"], ["speedmatch", "voltaic"], true),
  lost: F("lost", "Losing the target completely", "You told us you lost it. Go a step easier until you can read the movement again.", "Find it first. Then get smooth.", ["hold", "settle"], ["weakness"], true),
  "leaving-early": F("leaving-early", "Leaving before the kill", "You told us you were leaving early. A target you have to come back to costs two flicks.", "Finish it, then go.", ["finish", "settle"], ["weakness"]),
};

/** What only the player can know. Asked after a session; the answer steers the next one. */
export const FEEL: Record<Kind, { key: FaultKey; label: string }[]> = {
  clicking: [
    { key: "overflick", label: "I kept going past targets" },
    { key: "rushing", label: "I clicked before I was on them" },
    { key: "doubt", label: "I was waiting to be sure" },
    { key: "stalling", label: "I didn't know where to go next" },
    { key: "tense", label: "My hand got tight" },
    { key: "balanced", label: "It felt good" },
  ],
  tracking: [
    { key: "predicting", label: "I was guessing the turns" },
    { key: "late", label: "I was always a bit late" },
    { key: "shaky", label: "It was shaky" },
    { key: "lost", label: "I lost the target completely" },
    { key: "tense", label: "My hand got tight" },
    { key: "balanced", label: "It felt good" },
  ],
  switching: [
    { key: "overflick", label: "I kept flying past targets" },
    { key: "leaving-early", label: "I left before they died" },
    { key: "stalling", label: "I didn't know where to go next" },
    { key: "shaky", label: "I was shaky on targets" },
    { key: "tense", label: "My hand got tight" },
    { key: "balanced", label: "It felt good" },
  ],
};

export interface Principle { title: string; body: string; inApp: string; grade: Grade; sources: string[] }

/** The rules the planner follows, each with what the evidence is actually worth. */
export const PRINCIPLES: Principle[] = [
  { title: "About an hour a day is enough", grade: "measured", sources: ["listman", "voltaic"],
    body: "Across 7,174 players, next-day improvement was best at roughly an hour of practice and returns shrank after that. Voltaic's advice, from coaching, is one to two hours at most and the rest in your game.",
    inApp: "Sessions stop at 60 minutes." },
  { title: "Your first runs of the day are warm-up", grade: "measured", sources: ["listman"],
    body: "The same players climbed quickly over their first few runs every day, even on a task they knew well.",
    inApp: "Apogee measures how many runs you need, and warns you if you queue before then." },
  { title: "You keep about half of what you gained", grade: "measured", sources: ["listman"],
    body: "Overnight, players kept somewhere between 40 and 65 percent of the day's gain. Starting below yesterday's best is normal, and it is still progress.",
    inApp: "Progress is measured in weeks, never against yesterday's best run." },
  { title: "Accuracy comes first, speed takes longer", grade: "measured", sources: ["listman", "voltaic"],
    body: "In that data accuracy levelled off within days while speed kept improving for months. Voltaic's rule for static is to hold 95 percent, then go faster until you drop below it, and repeat.",
    inApp: "Your gear for each skill says whether to speed up, hold or ease off." },
  { title: "Practice at the edge of what you can do", grade: "mixed", sources: ["challenge", "weakness"],
    body: "Too easy teaches nothing new and too hard teaches guessing. The theory is well established. The exact best difficulty for aiming is not known.",
    inApp: "Drill targets come from your own recent runs and move while you play." },
  { title: "Mix it up once it is clean", grade: "mixed", sources: ["interleave", "transfer"],
    body: "In lab studies, switching tasks every run beats repeating one, by a lot. In real sports settings the benefit mostly disappears. It costs little, and a match is three different scenarios in a row.",
    inApp: "Every session has a focus block first, then a mixed block." },
  { title: "Short breaks are for your hand", grade: "measured", sources: ["rest"],
    body: "Ten-second rests make the next attempt better but do not make you learn more. Take breaks because your hand and eyes need them.",
    inApp: "Longer sessions include a minute off the mouse." },
  { title: "Spread it over the week", grade: "measured", sources: ["spacing", "listman"],
    body: "Among 162,417 League of Legends players, those who spread the same number of games over more days ended up slightly better. The effect is small, and it is free.",
    inApp: "The week strip counts days, not hours." },
  { title: "Tension is a budget", grade: "coaching", sources: ["tension", "speedmatch"],
    body: "Squeezing gives you fast starts and hard stops, and then it runs out. Spend it at the start of a movement and let go before you land.",
    inApp: "If your pace drops late in runs, the coach reads it as tension first." },
  { title: "Changing your sensitivity will not ruin your aim", grade: "coaching", sources: ["voltaic", "tips"],
    body: "Good players use different sensitivities for different skills. Around 30 cm per full turn suits most people. Slower helps clicking, faster helps tracking.",
    inApp: "Each skill page shows the usual range." },
  { title: "Don't cheese it", grade: "coaching", sources: ["cheese", "voltaic"],
    body: "Zooming in until targets are huge raises a score and trains nothing. Neither does pausing mid-run to reset your mouse.",
    inApp: "Paused runs are left out of the coach's reading of your pace." },
  { title: "Aim is one part of the game", grade: "coaching", sources: ["voltaic"],
    body: "If positioning or decisions are what lose you fights, aim training will not fix that. Be honest about which it is.",
    inApp: "The plan is short on purpose. Go and play afterwards." },
];
