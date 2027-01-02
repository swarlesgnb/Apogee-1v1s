# The aim coach, and what it believes

Apogee used to say how good you are. The coach says what to do about it, and holds the
session while you do it. This is the long form of `src/core/aim/theory.ts`, which is where
every cue, drill and page of the Theory screen reads from. If the two disagree, the code
is what players see.

## How sure each belief is

The app shows one of three grades next to each belief, because these are different kinds
of knowledge.

- **Measured**: a study of many players or trials found it.
- **Mixed**: the theory is good and the evidence in real sport or games is weak or split.
- **Coaching**: experienced players and coaches say so. Nobody has measured it.

| Belief | Grade | From |
| --- | --- | --- |
| About an hour a day is enough | measured | Listman 2021; Voltaic says one to two hours at most |
| First runs of the day are warm-up | measured | Listman 2021 |
| About half of a day's gain survives the night | measured | Listman 2021 (roughly 40 to 65 percent) |
| Accuracy settles in days, speed takes months | measured | Listman 2021; Voltaic's 95 percent rule for static |
| Practice at the edge of your ability | mixed | Guadagnoli and Lee 2004 |
| Mix tasks once they are clean | mixed | two 2024 meta-analyses |
| Short rests help the next attempt, not learning | measured | 2025 micro-offline study |
| Spread practice over the week | measured, small effect | Vardal 2022 |
| Tension is a budget | coaching | Viscose, MattyOW |
| Changing sensitivity does not ruin aim | coaching | Voltaic |
| Do not cheese | coaching | Voltaic, MattyOW |

### Where the sources are weak or disagree

- **Listman** is observational and about Aimlabs, and players chose how much to play. Some
  figures differ between the paper's text and its plots, so the app says "about half" and
  "roughly an hour", not a decimal.
- **Mixing tasks** has a large effect in the lab (.92) and a small one that is not
  significant in applied settings (.23 for retention, .34 for transfer). So a session
  blocks the focus skill first and only mixes at the end.
- **The exact best difficulty** is not known for aiming. The often quoted 85 percent comes
  from a model of learning yes or no choices, not from motor skill, and is not used here.
- **Thinking about the target rather than the hand** is popular advice whose evidence is
  disputed. Cues are mostly worded that way because it costs nothing. The app makes no
  claim for it.

## What a stats file can and cannot tell you

KovaaK's writes totals and a kill table. `mechanics.ts` reads from them, per run:

| Number | Meaning |
| --- | --- |
| `acc` | hits over shots |
| `pace` | kills per second, first kill to last |
| `stall` | share of gaps between kills that are over twice your usual gap |
| `fade` | pace in the last third of the run against the first third |
| `rough` | how uneven the gaps between kills are |
| `ttk` | typical time from first hit to kill |
| `cm`, `fov`, `pauses` | settings and pauses |

**There is no cursor path.** The coach cannot see overflicking, shaking or prediction, and
never says it did from a stats file. Those are asked about instead: after a session you pick what it felt
like, and the answer steers the next plan. Runs with fewer than 15 timed kills get no
timing reading, and paused runs are left out of pace.

### The one place it can see your hand

The flick test (`flicks.ts`) records the pointer inside Apogee. It splits each flick into a
first movement and the corrections after it, where the hand turns back or its speed falls
away, then reports where the first movement landed, how many corrections followed, how long
the settling took and how many clicks missed. Landing just short counts as good form, which
is coaching advice (Viscose, MattyOW, Voltaic) and not a measured result.

It is the desktop pointer at the desktop's own sensitivity, on a flat screen. So the app
says to trust the shape more than the numbers, lets it speak only for Static Clicking, and
only tells the coach when you ask it to. Cut-offs (35 percent past, three corrections, 260
ms) are choices. Only the summary is kept, on your computer, never the paths.

## From numbers to a plan

1. **Level and floor.** Each of the six skills gets a 0 to 16 level from your best
   scores against the season's rank thresholds, and a floor from an ordinary bad run.
2. **Habit.** Your recent runs are compared with your own past on the same scenarios, never
   with other people. Static clicking also has fixed marks at 90 and 95 percent accuracy,
   because Voltaic publishes one. The result is one of: rushing, holding back, stalling, fading, slow
   to finish, overmatched, coasting, unsteady, balanced.
3. **Lever.** What your best runs do differently from your ordinary ones.
4. **Focus.** One skill, by how far behind it is, how neglected, and how clear the habit is.
   You can override it.
5. **Session.** 15, 30, 45 or 60 minutes: warm-up, focus drills, a mixed block, and a
   called shot.

## What is ours

These are Apogee's own ideas, built from the above. None has been tested on players.

- **Lenses.** A drill is a normal scenario played for one job, such as Clean (only accuracy
  counts), Redline (misses are free) or Even burn (finish at the pace you started). A run
  with a worse score can pass.
- **Moving targets.** The target comes from your own recent runs. Passing first time
  tightens it. Two misses ease it halfway back.
- **Call your shot.** You say your score before the last run. The app tracks how close your
  calls are, apart from how good you are.
- **Warm-up, measured.** The coach works out how many runs you need before you are at your
  usual level, and the queue screen tells you if you are not there yet.
- **The year as an orbit.** Every day played is a star, set out from a circle by how far
  above your own usual you aimed that day. The farthest one is your apogee. Days are
  compared with the same scenarios on the days around them, never with themselves, so
  improving all year does not make every late day look special. In January and February
  Today opens with last year told as a short story, and the last page saves it as a picture.
- **The flick test.** Thirty targets inside Apogee, with the real path of the pointer to
  each. See the next section.
- **Match debrief.** After a match, each round says what was different from your usual.

Thresholds such as a 4 percent called-shot margin and the size of a stretch are
choices, not findings. They are named constants in `coach.ts` and `plan.ts`.

## Boundaries

The coach is local. It reads the stats folder, works signed out, and writes one file
(`aim.json`). It uploads nothing and does not touch rating, settlement or verification.
A plan is never evidence in a match.

Checks: `npm run validate:aim` for the engine, `npm run validate:aim-ui` to play a whole
session through the real client with generated stats files.

## Sources

- [Voltaic, Starting Your Aim Journey](https://docs.google.com/document/d/1JoNtoHK9GgJCjE-7yQxKXkpAkGJyOBBipiZqPNYwECs/edit)
- [Voltaic, weakness-specific routines](https://docs.google.com/document/d/1oNUBAaLovS0oMLn0_z3BEPT0_txlRtugr0Qzxqp0SvI/edit)
- [Listman et al. 2021, 7,174 Aimlabs players](https://pmc.ncbi.nlm.nih.gov/articles/PMC8720934/)
- [Contextual interference meta-analysis, retention, 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11237090/)
- [Contextual interference meta-analysis, transfer, 2024](https://pubmed.ncbi.nlm.nih.gov/39205981/)
- [Micro-offline gains study, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12595466/)
- [Vardal et al. 2022, 162,417 League of Legends players](https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0275843)
- [Guadagnoli and Lee 2004, the challenge point](https://www.researchgate.net/publication/8574634_Challenge_Point_A_Framework_for_Conceptualizing_the_Effects_of_Various_Practice_Conditions_in_Motor_Learning)
- [Viscose, Tension Management in Aiming](https://rawinput.net/resources/tension)
- [MattyOW, How to Speed Match](https://rawinput.net/resources/speedmatching)
- [MattyOW, Fluidity in Static Clicking](https://rawinput.net/resources/staticfluidity)
- [MattyOW, threshold routines](https://rawinput.net/resources/threshold)
- [MattyOW, a tip for every category](https://rawinput.net/resources/tipforallcats)
- [MattyOW, Pure Reactivity](https://rawinput.net/resources/purreactivity)
- [MattyOW, score farming and cheesing](https://rawinput.net/resources/scorefarm)
