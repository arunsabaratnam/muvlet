import type { CoachName } from '@/features/welcome/coach';

/*
 * The coaches' short reads. The text is the same on every day and for everyone: the day only
 * decides which reads For you picks. Each read ends with three questions and the coach's
 * written answers. Drafts until a qualified person reviews them.
 */

export type ReadId =
  | 'how-heavy'
  | 'reps-and-stopping'
  | 'add-a-little'
  | 'missed-workout'
  | 'first-session'
  | 'bench-setup'
  | 'home-corner'
  | 'machine-taken'
  | 'sore-or-hurt'
  | 'rest-days'
  | 'sleep'
  | 'easy-stretch'
  | 'protein'
  | 'around-training'
  | 'breakfasts'
  | 'water';

/** Where a read fits: a gym, home, or either. */
export type Place = 'gym' | 'home' | 'any';

export type Question = {
  question: string;
  answer: string;
  /** The heading of the section the answer comes from. */
  from: string;
  /** A stop answer sends you to a professional instead of advising. */
  kind: 'answer' | 'stop';
  /** On a stop: when to get help the same day. */
  urgent?: string;
  /** Asking this queues that read for the next day. */
  leadsTo?: ReadId;
};

export type Read = {
  id: ReadId;
  coach: CoachName;
  /** Its place in the coach's series, from 1. */
  order: number;
  place: Place;
  /** The day it comes out, as YYYY-MM-DD. */
  releasedOn: string;
  title: string;
  /** When it helps, e.g. "Before your workout". */
  moment: string;
  /** The main point, first. */
  lead: string;
  sections: { heading: string; body: string }[];
  /** One line for the "One thing to remember" box. */
  remember: string;
  /** Checked references. Empty hides the Sources link. */
  sources: string[];
  /** Who reviewed it. Unset hides the line. */
  reviewer?: string;
  questions: [Question, Question, Question];
};

export const COACH_NAMES: Record<CoachName, string> = {
  rex: 'Rex',
  axel: 'Axel',
  sage: 'Sage',
  luna: 'Luna',
};

export const COACH_AREAS: Record<CoachName, string> = {
  rex: 'Workouts',
  axel: 'Form and setup',
  luna: 'Rest and sleep',
  sage: 'Food',
};

/** The coaches in the order For you lists them. */
export const COACH_ORDER: CoachName[] = ['rex', 'axel', 'luna', 'sage'];

/** The day the first reads came out. New reads come out on Mondays after it. */
export const LAUNCH = '2026-09-01';

const ACSM =
  'American College of Sports Medicine (2009). Progression models in resistance training for healthy adults. Medicine & Science in Sports & Exercise, 41(3), 687–708.';
const WHO =
  'Bull, F. C., et al. (2020). World Health Organization 2020 guidelines on physical activity and sedentary behaviour. British Journal of Sports Medicine, 54(24), 1451–1462.';
const MORTON =
  'Morton, R. W., et al. (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. British Journal of Sports Medicine, 52(6), 376–384.';
const AASM =
  'Watson, N. F., et al. (2015). Recommended amount of sleep for a healthy adult: a joint consensus statement of the American Academy of Sleep Medicine and Sleep Research Society. Sleep, 38(6), 843–844.';
const SCHOENFELD =
  'Schoenfeld, B. J., & Contreras, B. (2013). Is postexercise muscle soreness a valid indicator of muscular adaptations? Strength and Conditioning Journal, 35(5), 16–21.';

export const READS: Record<ReadId, Read> = {
  'how-heavy': {
    id: 'how-heavy',
    coach: 'rex',
    order: 1,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'How heavy should I start?',
    moment: 'Before your workout',
    lead: 'Start lighter than you think. Then let your last few reps tell you when to add weight.',
    sections: [
      {
        heading: 'Your first weeks are for learning',
        body: 'At first, a lot of your progress is your body getting better at the move itself. A light weight still does that work, and it leaves you free to think about doing each rep well.',
      },
      {
        heading: 'Use the two-more test',
        body: "Pick a weight you could lift 2 or 3 more times when the set ends. If your last reps slow right down or start to look messy, it's too heavy, so go one step lighter. If you could easily do 5 or more extra, go one step heavier on the next set.",
      },
      {
        heading: 'Add a little when it feels easy',
        body: 'When every set passes the test with room to spare, go up the smallest step next time: one dumbbell size up, or the smallest plates on a bar. Small steps add up over the weeks.',
      },
    ],
    remember:
      'Finish every set feeling you had 2 or 3 more reps in you. Try it on your next workout.',
    sources: [ACSM],
    questions: [
      {
        question: 'What if even the lightest dumbbells feel too heavy?',
        answer:
          "That's common, and it's fine. Do fewer reps with good form, or try a machine for the same muscles, since many machines start lighter. The two-more test still works there.",
        from: 'Use the two-more test',
        kind: 'answer',
      },
      {
        question: 'How do I know if a weight is too light?',
        answer:
          "If you finish a set and could clearly do 5 or more extra reps, it's on the light side. Go one step up for your next set and test again.",
        from: 'Use the two-more test',
        kind: 'answer',
        leadsTo: 'add-a-little',
      },
      {
        question: 'Why not lift as heavy as I can?',
        answer:
          'Your body is still learning the moves. At your limit, reps get messy, and messy reps teach the wrong pattern. Clean reps with a lighter weight build the habit, and the weight goes up soon enough.',
        from: 'Your first weeks are for learning',
        kind: 'answer',
      },
    ],
  },

  'add-a-little': {
    id: 'add-a-little',
    coach: 'rex',
    order: 3,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Add a little each week',
    moment: 'Before your workout',
    lead: 'Your muscles get stronger when you ask a bit more of them over time. The trick is a bit, not a lot.',
    sections: [
      {
        heading: 'Why a little more works',
        body: 'Doing the exact same workout forever stops being a challenge. Adding a small amount, often, gives your body a reason to keep adapting. Trainers call this progressive overload.',
      },
      {
        heading: 'Two ways to add',
        body: 'Add a rep: if a set asks for 8 reps, aim for 9 or 10 with the same weight. Or add weight: once you reach the top of your reps on every set, go up the smallest step, like one dumbbell size up, and start again at the lower reps.',
      },
      {
        heading: 'Some weeks stay the same',
        body: "Not every workout will be a step up, and that's normal. Sleep, stress and food all play a part. Matching last time with good form still counts.",
      },
    ],
    remember: 'Beat last time by a little: one more rep, or one small step up in weight.',
    sources: [ACSM],
    questions: [
      {
        question: "What if I can't add anything this week?",
        answer:
          'Then match last time with good form. That still counts. Progress shows up over weeks, not in every single workout.',
        from: 'Some weeks stay the same',
        kind: 'answer',
      },
      {
        question: 'Should I add reps or weight first?',
        answer:
          'Reps first. Once you can do the top number of reps on every set with good form, go up the smallest weight step and start again at the lower reps.',
        from: 'Two ways to add',
        kind: 'answer',
      },
      {
        question: 'How do I remember what I did last time?',
        answer:
          'Note your weight and reps after each exercise. Next time, look back before you start, and aim for one small step past it.',
        from: 'Two ways to add',
        kind: 'answer',
      },
    ],
  },

  'bench-setup': {
    id: 'bench-setup',
    coach: 'axel',
    order: 2,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Set up the bench the right way',
    moment: 'Before your workout',
    lead: 'A good dumbbell bench press starts before you lift. Half a minute of setup makes every rep feel steadier.',
    sections: [
      {
        heading: 'Get into position',
        body: 'Sit on the end of the bench with the dumbbells resting on your thighs. Lie back and bring them up with you, close to your chest. Your head, upper back and bottom stay on the bench.',
      },
      {
        heading: 'Set your feet and shoulders',
        body: 'Plant your feet flat on the floor, a little wider than your hips. Pull your shoulder blades back and down, like tucking them into your back pockets, and keep them there for the whole set.',
      },
      {
        heading: 'Press and lower with control',
        body: "Press the weights up over your chest, then lower them slowly until they're level with your chest. Keep your elbows angled slightly in, not flared straight out to the sides. When you're done, bring the weights back to your chest and sit up with them.",
      },
    ],
    remember: 'Feet flat, shoulder blades back, and lower slowly.',
    sources: [],
    questions: [
      {
        question: 'Where should my elbows go?',
        answer:
          'Angle them slightly in toward your body, not straight out to the sides. From above, your arms make an arrow shape, not a T.',
        from: 'Press and lower with control',
        kind: 'answer',
      },
      {
        question: 'Should my back be flat on the bench?',
        answer:
          "Keep your head, upper back and bottom on the bench. A small natural arch in your lower back is fine. Don't lift your bottom to push the weight up.",
        from: 'Get into position',
        kind: 'answer',
      },
      {
        question: 'How do I get the dumbbells up?',
        answer:
          'Start seated with them on your thighs, then lie back and let your knees help lift them to your chest. At the end, bring them back to your chest and sit up with them, rather than dropping them out to the sides.',
        from: 'Get into position',
        kind: 'answer',
        leadsTo: 'first-session',
      },
    ],
  },

  'machine-taken': {
    id: 'machine-taken',
    coach: 'axel',
    order: 4,
    place: 'gym',
    releasedOn: LAUNCH,
    title: 'When your machine is taken',
    moment: 'Before your workout',
    lead: "Busy gyms are normal. A taken machine doesn't mean your workout is off.",
    sections: [
      {
        heading: 'Ask to share',
        body: "You can ask, “Mind if I work in?” Lots of people are happy to take turns between sets. If they'd rather not, that's fine too. Say thanks and move on.",
      },
      {
        heading: 'Swap to something close',
        body: 'Most moves have a twin. A chest press machine can swap for a dumbbell bench press, and a cable row for a dumbbell row. Pick something that works the same muscles in a similar way.',
      },
      {
        heading: 'Change the order',
        body: "If you'd rather wait, do another exercise from today's workout first, then come back. For a beginner, the order rarely matters much.",
      },
    ],
    remember: 'A taken machine is a small detour: ask, swap, or come back to it.',
    sources: [],
    questions: [
      {
        question: 'What do I say if I want to work in?',
        answer:
          "Keep it simple: “Hi, mind if I work in between your sets?” If yes, you take turns and put the weight back if you change it. If not, a quick “No worries” is all you need.",
        from: 'Ask to share',
        kind: 'answer',
      },
      {
        question: 'How do I pick a good swap?',
        answer:
          'Look for a move that works the same muscles in the same direction. A push away from your chest swaps for another chest push, and a pull toward you swaps for another pull.',
        from: 'Swap to something close',
        kind: 'answer',
      },
      {
        question: 'Is it rude to ask how long someone will be?',
        answer:
          "Not at all. “How many sets do you have left?” is a normal gym question. Most people will tell you, and you can plan around it.",
        from: 'Ask to share',
        kind: 'answer',
      },
    ],
  },

  'sore-or-hurt': {
    id: 'sore-or-hurt',
    coach: 'luna',
    order: 1,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Sore or hurt? How to tell',
    moment: 'After your workout',
    lead: "Feeling sore a day or two after training is normal. Pain that's sharp or sits in a joint is different, and it's a reason to stop.",
    sections: [
      {
        heading: 'Normal soreness',
        body: "It's a dull, tight ache in the muscles you worked. It usually starts several hours later, peaks around two days after, and fades on its own. It's most common after something new.",
      },
      {
        heading: "Signs it's more than sore",
        body: 'Sharp or stabbing pain, pain in a joint, pain on just one side, swelling, numbness or tingling, or pain that gets worse during a set. Any of these means stop that move and get it checked. So does extreme soreness with a lot of swelling, or dark urine, after a hard session.',
      },
      {
        heading: "Sore isn't a score",
        body: "Being sore doesn't mean a workout worked, and not being sore doesn't mean it didn't. As your body gets used to a move, soreness fades while you keep getting stronger.",
      },
    ],
    remember: 'A dull ache in the muscle is normal. Sharp or joint pain means stop and get it checked.',
    sources: [SCHOENFELD],
    questions: [
      {
        question: 'How long does soreness last?',
        answer:
          'Usually a few days. It tends to peak about two days after training, then eases. The next time you do the same move, you will often be less sore.',
        from: 'Normal soreness',
        kind: 'answer',
      },
      {
        question: "Can I still train when I'm sore?",
        answer:
          'Usually, yes. Gentle movement often helps it ease. If one area is very sore, train other muscles that day and come back to it.',
        from: 'Normal soreness',
        kind: 'answer',
        leadsTo: 'rest-days',
      },
      {
        question: "What if it's a sharp pain?",
        answer:
          "That isn't normal soreness, and I can't tell what's causing it. Stop that move, and have it checked by a doctor or physiotherapist before you train it again.",
        from: "Signs it's more than sore",
        kind: 'stop',
        urgent:
          "Get help today if it's very swollen, a joint locks or gives way, you can't move it or put weight on it, or your urine turns dark after a hard session. Call emergency services for chest pain, fainting or trouble breathing.",
      },
    ],
  },

  'rest-days': {
    id: 'rest-days',
    coach: 'luna',
    order: 2,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'What rest days do for your muscles',
    moment: 'Rest day',
    lead: "Your muscles don't get stronger during the workout. They get stronger while you recover from it.",
    sections: [
      {
        heading: 'Training asks, rest answers',
        body: 'A workout puts your muscles under stress. In the hours and days after, your body repairs them and builds them back a little stronger. Rest days give that time to happen.',
      },
      {
        heading: 'How much rest beginners need',
        body: 'Two or three strength workouts a week, with a day off between them, is plenty to start. Training the same muscles hard every day leaves no time to recover.',
      },
      {
        heading: "Rest doesn't mean the couch",
        body: 'A walk, an easy bike ride or some stretching all count as rest. Light movement can even help soreness ease. Just keep it easy.',
      },
    ],
    remember: 'Rest days are part of training, not a break from it.',
    sources: [WHO, ACSM],
    questions: [
      {
        question: 'Is it bad to train every day?',
        answer:
          "Not if some days are easy. What matters while you're starting out is not training the same muscles hard two days in a row.",
        from: 'How much rest beginners need',
        kind: 'answer',
      },
      {
        question: 'What can I do on a rest day?',
        answer:
          'Anything light: a walk, gentle cycling or some stretching. Keep it easy enough that you could chat while you do it.',
        from: "Rest doesn't mean the couch",
        kind: 'answer',
        leadsTo: 'easy-stretch',
      },
      {
        question: 'Will I lose progress if I rest?',
        answer:
          'No. A day or two off is when the progress happens. It takes far longer than a few rest days for strength to slip.',
        from: 'Training asks, rest answers',
        kind: 'answer',
      },
    ],
  },

  'easy-stretch': {
    id: 'easy-stretch',
    coach: 'luna',
    order: 4,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'An easy stretch you can do anywhere',
    moment: 'On your break',
    lead: 'Taking a break from the gym? A few easy minutes of stretching keeps you moving, and it feels good.',
    sections: [
      {
        heading: 'Five easy moves',
        body: "Try a doorway chest stretch, a cross-body shoulder stretch, child's pose, a figure-four hip stretch and a lying twist. Hold each for about 30 to 45 seconds and breathe slowly.",
      },
      {
        heading: 'Go gently',
        body: 'Stretch until you feel a mild pull, never pain. Don’t bounce. If a stretch feels wrong, skip it and move to the next one.',
      },
      {
        heading: 'When to do it',
        body: 'Any time works: in the morning, after a walk, or before bed. A few minutes on most days does more than one long session once a week.',
      },
    ],
    remember: 'Ease into a mild pull, breathe, and hold. No bouncing.',
    sources: [],
    questions: [
      {
        question: 'How long should I hold each stretch?',
        answer:
          'About 30 to 45 seconds. Breathe slowly, and let the stretch ease a little as you go.',
        from: 'Five easy moves',
        kind: 'answer',
      },
      {
        question: 'Should I stretch before lifting?',
        answer:
          'Before lifting, easy movement and a few lighter sets of your first exercise warm you up well. Longer held stretches fit better after a workout or on a day off.',
        from: 'When to do it',
        kind: 'answer',
      },
      {
        question: "What if I can't reach very far?",
        answer:
          "That's fine. Go only as far as a mild pull. Over a few weeks, you'll find you can go a little further.",
        from: 'Go gently',
        kind: 'answer',
      },
    ],
  },

  protein: {
    id: 'protein',
    coach: 'sage',
    order: 1,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Protein, in plain numbers',
    moment: 'For dinner',
    lead: 'Protein helps your muscles repair and grow after training. You can get enough from everyday food.',
    sections: [
      {
        heading: 'How much helps',
        body: 'For people who lift, research finds the muscle-building benefit levels off at around 1.6 g of protein per kg of body weight a day. Eating more than that adds little.',
      },
      {
        heading: 'Spread it through the day',
        body: 'Some protein at each meal is easier than one huge serving. A palm-sized portion of chicken, fish, tofu, eggs or Greek yogurt is a good start.',
      },
      {
        heading: 'Food first',
        body: 'Everyday foods cover it for most people: meat, fish, eggs, dairy, beans, lentils and tofu. Pick the ones you like, since those are the ones you will eat.',
      },
    ],
    remember: 'Some protein at every meal, mostly from food you enjoy.',
    sources: [MORTON],
    questions: [
      {
        question: 'What are some easy protein foods?',
        answer:
          'Eggs, Greek yogurt, cottage cheese, chicken, tuna, tofu, beans and lentils are all easy wins. Keep a couple of them in the kitchen.',
        from: 'Food first',
        kind: 'answer',
      },
      {
        question: 'Is it bad to eat most of it in one meal?',
        answer:
          "It's not bad, but spreading it out is easier, and it helps you feel full through the day. Aim for some at each meal.",
        from: 'Spread it through the day',
        kind: 'answer',
        leadsTo: 'around-training',
      },
      {
        question: 'How do I know how much I eat?',
        answer:
          'Snap your meals in Muvlet and Sage counts the protein for you. The ring on Today shows how much is left.',
        from: 'How much helps',
        kind: 'answer',
      },
    ],
  },

  breakfasts: {
    id: 'breakfasts',
    coach: 'sage',
    order: 3,
    place: 'any',
    releasedOn: LAUNCH,
    title: '3 quick high-protein breakfasts',
    moment: 'For tomorrow',
    lead: 'Starting the day with some protein makes the rest of the day easier. Each of these takes five minutes or less.',
    sections: [
      {
        heading: 'Greek yogurt bowl',
        body: 'Greek yogurt topped with berries and a handful of oats or nuts. Greek yogurt has about twice the protein of regular yogurt, and it keeps you full until lunch.',
      },
      {
        heading: 'Eggs on toast',
        body: 'Two or three eggs, scrambled or fried, on whole-grain toast. Add spinach or tomatoes if you have them.',
      },
      {
        heading: 'Overnight oats',
        body: 'Mix oats with milk and a scoop of Greek yogurt in a jar the night before. In the morning it is ready to grab on the way out.',
      },
    ],
    remember: 'Pick the one you like most, and keep what it needs in the kitchen.',
    sources: [],
    questions: [
      {
        question: "I'm not hungry in the morning. What should I do?",
        answer:
          "That's common. Start small, like a yogurt or a glass of milk, or eat a little later. Protein later in the day counts too.",
        from: 'Greek yogurt bowl',
        kind: 'answer',
      },
      {
        question: 'Can I make these without dairy?',
        answer:
          'Yes. Use soy yogurt or soy milk, which have more protein than most other plant milks. The eggs on toast work as they are.',
        from: 'Overnight oats',
        kind: 'answer',
      },
      {
        question: 'How can I add more protein to toast?',
        answer:
          'Top it with eggs, cottage cheese, smoked salmon or peanut butter. Each one adds protein with no extra cooking.',
        from: 'Eggs on toast',
        kind: 'answer',
      },
    ],
  },
  'reps-and-stopping': {
    id: 'reps-and-stopping',
    coach: 'rex',
    order: 2,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'How many reps, and when to stop a set',
    moment: 'Before your workout',
    lead: 'Most beginner sets land somewhere between 8 and 12 reps. Stop a set when your form starts to slip, not when you can no longer move the weight.',
    sections: [
      {
        heading: 'A range, not a magic number',
        body: 'Each workout gives you a target, like 3 sets of 10. Anywhere from about 8 to 12 reps builds strength for a beginner, as long as the last few feel like work.',
      },
      {
        heading: 'Stop when form slips',
        body: 'End the set when a rep looks different from the first ones: your back rounds, your hips twist, or the weight drops fast. That is a good set, not a failed one.',
      },
      {
        heading: 'Rest, then go again',
        body: 'Rest about one to three minutes between sets, a little longer for heavier lifts. Start the next set once your breathing has settled.',
      },
    ],
    remember: 'Aim for the target reps, and stop a set when your form starts to slip.',
    sources: [ACSM],
    questions: [
      {
        question: "What if I can't finish all my reps?",
        answer:
          'That is fine. Stop where your form slips, note what you did, and keep the same weight next time. If it keeps happening, go one step lighter.',
        from: 'Stop when form slips',
        kind: 'answer',
      },
      {
        question: 'Should I keep going until I can lift no more?',
        answer:
          'No need. For beginners, stopping a rep or two before that point builds strength well, and it keeps your form clean.',
        from: 'Stop when form slips',
        kind: 'answer',
        leadsTo: 'how-heavy',
      },
      {
        question: 'How long should I rest between sets?',
        answer:
          'Usually one to three minutes. Rest a little longer for heavier lifts, and start again once your breathing has settled.',
        from: 'Rest, then go again',
        kind: 'answer',
      },
    ],
  },

  'missed-workout': {
    id: 'missed-workout',
    coach: 'rex',
    order: 4,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Missed a workout? What to do next',
    moment: 'Before your workout',
    lead: 'Missing a workout happens to everyone. One missed day changes very little, so pick up with the next one.',
    sections: [
      {
        heading: "One day doesn't undo anything",
        body: "Strength builds over weeks. A single missed workout won't take away what you've gained, and neither will a few days off.",
      },
      {
        heading: "Don't double up",
        body: 'There is no need to squeeze two workouts into one day to catch up. Do the next workout as normal, at your usual weights.',
      },
      {
        heading: 'If it keeps happening',
        body: 'If the same day keeps slipping, move it. A week you can keep beats a perfect week you can’t. You can move a workout to another day from Today.',
      },
    ],
    remember: 'Missed one? Skip the guilt and do the next workout as normal.',
    sources: [],
    questions: [
      {
        question: 'Should I do two workouts tomorrow to catch up?',
        answer:
          'No need. Do the next workout as normal. Two in one day mostly leaves you more tired, not stronger.',
        from: "Don't double up",
        kind: 'answer',
      },
      {
        question: 'Will I lose strength after a week off?',
        answer:
          'Very little. Strength fades slowly and comes back quickly. Start a little lighter if you like, and build back up over a few workouts.',
        from: "One day doesn't undo anything",
        kind: 'answer',
        leadsTo: 'how-heavy',
      },
      {
        question: 'What if I keep missing the same day?',
        answer:
          'Move that workout to a day that suits you better. A week you can keep beats a perfect one you can’t.',
        from: 'If it keeps happening',
        kind: 'answer',
      },
    ],
  },

  'first-session': {
    id: 'first-session',
    coach: 'axel',
    order: 1,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Your first session, step by step',
    moment: 'Before your workout',
    lead: 'Your first session is about learning your way around, not lifting a lot. Here is what to expect, start to finish.',
    sections: [
      {
        heading: 'Before you start',
        body: 'Bring water and a small towel. Take a minute to see where the dumbbells, benches and machines are. At a gym, staff are happy to show you how a machine works.',
      },
      {
        heading: 'Warm up, then go light',
        body: 'Walk or cycle for about five minutes, then do a lighter set of your first exercise. Keep every exercise light while you learn the moves.',
      },
      {
        heading: 'When you finish',
        body: 'Put the weights back where they came from and wipe down anything you used. Feeling a little tired is normal. That is a good first session.',
      },
    ],
    remember: 'Today is for learning the moves: light weights and slow reps.',
    sources: [],
    questions: [
      {
        question: "What if I don't know how to use a machine?",
        answer:
          'Ask a staff member. Showing people how machines work is part of their job. Many machines also have a picture guide on the side.',
        from: 'Before you start',
        kind: 'answer',
        leadsTo: 'machine-taken',
      },
      {
        question: 'How long should my first session be?',
        answer:
          'Keep it short, around 25 to 45 minutes. It is better to finish feeling you could do more than to overdo it.',
        from: 'Warm up, then go light',
        kind: 'answer',
      },
      {
        question: 'What if people are watching me?',
        answer:
          'Most people are busy with their own workout, and everyone was new once. Pick a quieter spot if it helps, and think about your next set.',
        from: 'Before you start',
        kind: 'answer',
      },
    ],
  },

  'home-corner': {
    id: 'home-corner',
    coach: 'axel',
    order: 3,
    place: 'home',
    releasedOn: LAUNCH,
    title: 'Set up a corner to train at home',
    moment: 'Before your workout',
    lead: "You don't need much to train well at home. A clear spot and kit you can reach make it easy to start.",
    sections: [
      {
        heading: 'Find your spot',
        body: 'Pick a space about the size of a yoga mat, with room to stretch your arms out. A flat floor that doesn’t slip matters more than a big room.',
      },
      {
        heading: 'Keep your kit close',
        body: "Keep your dumbbells, bands or mat in one place near your spot. When you don't have to go looking, it's easier to start.",
      },
      {
        heading: 'Make it safe',
        body: 'Check nothing is above or behind you before you lift. Put weights down gently, and keep pets and small children out of the way while you train.',
      },
    ],
    remember: 'One clear spot, kit within reach, and you are ready to go.',
    sources: [],
    questions: [
      {
        question: 'What if I only have my body weight?',
        answer:
          'That is plenty to start. Squats, push-ups against a wall or bench, lunges and glute bridges all build strength.',
        from: 'Keep your kit close',
        kind: 'answer',
      },
      {
        question: 'Do I need a mat?',
        answer:
          'It helps for floor moves and grip, but a carpet or towel works too. Make sure whatever you use doesn’t slide.',
        from: 'Find your spot',
        kind: 'answer',
      },
      {
        question: 'What should I get first?',
        answer:
          'A pair of adjustable dumbbells or a set of resistance bands gives you the most options for the money.',
        from: 'Keep your kit close',
        kind: 'answer',
      },
    ],
  },

  sleep: {
    id: 'sleep',
    coach: 'luna',
    order: 3,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'Sleep and your training',
    moment: 'After your workout',
    lead: 'Your body does a lot of its repair work while you sleep. Better sleep makes training feel easier.',
    sections: [
      {
        heading: 'Why sleep matters',
        body: 'After a workout, your body repairs your muscles and builds them back stronger, and much of that happens overnight. Short nights can make the next workout feel harder than it should.',
      },
      {
        heading: 'How much to aim for',
        body: 'Most adults need seven or more hours a night. Going to bed and getting up at about the same time helps more than the odd long lie-in.',
      },
      {
        heading: 'Easy wins',
        body: 'Keep your room dark and cool, and put your phone down a little before bed. A hard workout late at night keeps some people awake, so notice how it affects you.',
      },
    ],
    remember: 'Aim for seven or more hours, at about the same time each night.',
    sources: [AASM],
    questions: [
      {
        question: 'Is it bad to train after a bad night?',
        answer:
          'Not usually. Go a little lighter or do fewer sets, and keep your form clean. If you feel unwell, rest instead.',
        from: 'Why sleep matters',
        kind: 'answer',
      },
      {
        question: 'Should I nap after training?',
        answer:
          'A short nap of 20 to 30 minutes can help if you are tired. Keep it earlier in the day so it doesn’t get in the way of your night.',
        from: 'Easy wins',
        kind: 'answer',
      },
      {
        question: 'Does training help me sleep?',
        answer:
          'For many people, regular exercise makes it easier to fall asleep. Some find a hard workout late at night does the opposite, so see what works for you.',
        from: 'Easy wins',
        kind: 'answer',
      },
    ],
  },

  'around-training': {
    id: 'around-training',
    coach: 'sage',
    order: 2,
    place: 'any',
    releasedOn: LAUNCH,
    title: 'What to eat around training',
    moment: 'Around your workout',
    lead: "You don't need special foods around a workout. A normal meal a few hours before, and some protein after, does the job.",
    sections: [
      {
        heading: 'Before',
        body: 'Eat a normal meal two to three hours before, or a small snack like a banana or a yogurt if it is closer. Training very hungry can leave you feeling weak.',
      },
      {
        heading: 'After',
        body: 'Have a meal with some protein within a few hours, like chicken and rice, eggs on toast, or yogurt with fruit. There is no need to rush to eat the minute you finish.',
      },
    ],
    remember: 'A normal meal before, some protein after. No special foods needed.',
    sources: [],
    questions: [
      {
        question: 'Can I train on an empty stomach?',
        answer:
          'Some people feel fine, others feel weak. If you train first thing, a small snack like a banana can help. If you ever feel dizzy or faint while training, stop and sit down.',
        from: 'Before',
        kind: 'answer',
      },
      {
        question: 'Is there a time I have to eat in after training?',
        answer:
          'Not a strict one. Some protein within a few hours is plenty. What you eat across the whole day matters more than the exact timing.',
        from: 'After',
        kind: 'answer',
        leadsTo: 'protein',
      },
      {
        question: 'What is a good snack before training?',
        answer:
          'Something light: a banana, a yogurt, or a slice of toast with peanut butter. Give it 30 to 60 minutes to settle.',
        from: 'Before',
        kind: 'answer',
      },
    ],
  },

  water: {
    id: 'water',
    coach: 'sage',
    order: 4,
    place: 'any',
    releasedOn: '2026-12-14',
    title: 'Drinking enough water',
    moment: 'Around your workout',
    lead: 'Drinking enough helps you feel and train better. For most people, drinking with meals and when thirsty is enough.',
    sections: [
      {
        heading: 'How much',
        body: 'There is no single number for everyone. Drinking with each meal and whenever you are thirsty covers most people. Pale yellow urine is a good sign.',
      },
      {
        heading: 'During a workout',
        body: 'Bring a water bottle and take sips between sets. You will need more on hot days or if you sweat a lot.',
      },
      {
        heading: 'Plain water is enough',
        body: 'For a normal workout, water is all you need. Sports drinks are made for long, hard sessions in the heat.',
      },
    ],
    remember: 'Drink with meals and when you are thirsty, and bring water to your workout.',
    sources: [],
    questions: [
      {
        question: 'How much water should I drink in a day?',
        answer:
          'There is no one right amount. Drinking with meals and when you are thirsty works for most people. Pale yellow urine is a good sign.',
        from: 'How much',
        kind: 'answer',
      },
      {
        question: 'Can I drink too much water?',
        answer:
          'It is rare, but it can happen if you drink a huge amount very quickly. Sipping through the day is the better habit.',
        from: 'How much',
        kind: 'answer',
      },
      {
        question: 'Do I need a sports drink?',
        answer:
          'Not for a normal workout. Water is all you need. Sports drinks are made for long, hard sessions in the heat.',
        from: 'Plain water is enough',
        kind: 'answer',
      },
    ],
  },
};

/** Every read, by coach in For you's order, then by its place in the series. */
export const READ_IDS: ReadId[] = [
  'how-heavy',
  'reps-and-stopping',
  'add-a-little',
  'missed-workout',
  'first-session',
  'bench-setup',
  'home-corner',
  'machine-taken',
  'sore-or-hurt',
  'rest-days',
  'sleep',
  'easy-stretch',
  'protein',
  'around-training',
  'breakfasts',
  'water',
];

/** A coach's reads in series order. */
export function seriesOf(coach: CoachName): ReadId[] {
  return READ_IDS.filter((id) => READS[id].coach === coach).sort(
    (a, b) => READS[a].order - READS[b].order,
  );
}

const WORDS_A_MINUTE = 200;

/** Minutes to read, from the words in the lead, the sections and the remember line. */
export function readingMinutes(read: Read): number {
  const text = [read.lead, ...read.sections.map((section) => section.body), read.remember].join(
    ' ',
  );
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / WORDS_A_MINUTE));
}

export function isReadId(value: unknown): value is ReadId {
  return typeof value === 'string' && Object.hasOwn(READS, value);
}
