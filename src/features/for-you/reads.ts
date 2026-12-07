import type { CoachName } from '@/features/welcome/coach';

/*
 * The coaches' short reads. The text is the same on every day and for everyone: the day only
 * decides which reads For you picks. Each read ends with three questions and the coach's
 * written answers. Drafts until a qualified person reviews them.
 */

export type ReadId =
  | 'how-heavy'
  | 'add-a-little'
  | 'bench-setup'
  | 'machine-taken'
  | 'sore-or-hurt'
  | 'rest-days'
  | 'easy-stretch'
  | 'protein'
  | 'breakfasts';

export type Question = {
  question: string;
  answer: string;
  /** The heading of the section the answer comes from. */
  from: string;
  /** A stop answer sends you to a professional instead of advising. */
  kind: 'answer' | 'stop';
  /** On a stop: when to get help the same day. */
  urgent?: string;
};

export type Read = {
  id: ReadId;
  coach: CoachName;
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

const ACSM =
  'American College of Sports Medicine (2009). Progression models in resistance training for healthy adults. Medicine & Science in Sports & Exercise, 41(3), 687–708.';
const WHO =
  'Bull, F. C., et al. (2020). World Health Organization 2020 guidelines on physical activity and sedentary behaviour. British Journal of Sports Medicine, 54(24), 1451–1462.';
const MORTON =
  'Morton, R. W., et al. (2018). A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults. British Journal of Sports Medicine, 52(6), 376–384.';
const SCHOENFELD =
  'Schoenfeld, B. J., & Contreras, B. (2013). Is postexercise muscle soreness a valid indicator of muscular adaptations? Strength and Conditioning Journal, 35(5), 16–21.';

export const READS: Record<ReadId, Read> = {
  'how-heavy': {
    id: 'how-heavy',
    coach: 'rex',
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
      },
    ],
  },

  'machine-taken': {
    id: 'machine-taken',
    coach: 'axel',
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
};

/** All reads, in the order All reads lists them: Rex's, Axel's, Luna's, then Sage's. */
export const READ_IDS: ReadId[] = [
  'how-heavy',
  'add-a-little',
  'bench-setup',
  'machine-taken',
  'sore-or-hurt',
  'rest-days',
  'easy-stretch',
  'protein',
  'breakfasts',
];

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
