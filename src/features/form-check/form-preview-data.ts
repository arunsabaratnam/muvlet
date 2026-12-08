export type Cue = { positive: boolean; title: string; detail: string; joint: string };

type Point = readonly [number, number];
type MoveDetails = {
  title: string; view: string; phone: string;
  pose: { head: Point; body: string; limbs: string; floor: number; joints: Record<string, readonly Point[]>; weights: readonly (readonly [number, number, number])[] };
  cues: readonly Cue[]; good: string; improve: string;
};

export const moves = {
  squat: {
    title: "Squat",
    view: "Front view",
    phone: "Set your phone at hip height. Step back until your shoulders and feet fit in the frame.",
    pose: {
      head: [92,35],
      body: "M92 43 V50 M74 53 Q92 47 110 53 M92 52 V78 M82 78 H102",
      limbs: "M74 53 L69 69 L84 62 M110 53 L115 69 L100 62 M82 78 L67 102 L74 126 H60 M102 78 L117 102 L110 126 H124",
      floor: 128,
      joints: {"Knees":[[67,102],[117,102]],"Shoulders":[[74,53],[110,53]],"Hips":[[82,78],[102,78]]},
      weights: [[92,62,0]],
    },
    cues: [
      {"positive":false,"title":"Bend your knees a little more","detail":"Lower slowly within a comfortable range.","joint":"Knees"},
      {"positive":true,"title":"You finished tall","detail":"Keep standing fully between reps.","joint":"Hips"},
      {"positive":false,"title":"Keep your chest facing forward","detail":"Keep both shoulders visible as you rise.","joint":"Shoulders"},
      {"positive":true,"title":"Steady on the way down","detail":"Keep that same pace for the next rep.","joint":"Knees"},
      {"positive":false,"title":"Stand tall between reps","detail":"Finish standing before you start the next squat.","joint":"Hips"},
      {"positive":true,"title":"Nice, steady rhythm","detail":"Keep that rhythm.","joint":"Pace"},
    ],
    good: "Your setup stayed centered through the set.",
    improve: "You moved down less on the last reps. Lower slowly and keep your range consistent.",
  },
  curl: {
    title: "Bicep curl",
    view: "Side view",
    phone: "Set your phone at waist height. Turn sideways so the working shoulder, elbow, and wrist are visible.",
    pose: {
      head: [91,33],
      body: "M90 41 L88 49 L89 83",
      limbs: "M88 49 L90 75 L107 60 M89 83 L92 104 L91 126 H104",
      floor: 128,
      joints: {"Elbow":[[90,75]],"Wrist":[[107,60]],"Torso":[[89,67]]},
      weights: [[109,58,0]],
    },
    cues: [
      {"positive":false,"title":"Keep your elbow near your side","detail":"Let your forearm move while your upper arm stays still.","joint":"Elbow"},
      {"positive":true,"title":"Your elbow stayed close","detail":"Keep your upper arm there for the next curl.","joint":"Elbow"},
      {"positive":false,"title":"Lower the weight more slowly","detail":"Take a steady two-count on the way down.","joint":"Wrist"},
      {"positive":true,"title":"Nice controlled lowering","detail":"Keep that pace on the next rep.","joint":"Wrist"},
      {"positive":false,"title":"Keep your torso still","detail":"Finish the curl without leaning back.","joint":"Torso"},
      {"positive":true,"title":"Elbow stayed steady","detail":"Keep that rhythm.","joint":"Pace"},
    ],
    good: "Your upper arm stayed close to your side in the sample set.",
    improve: "Your last curls came down fast. Take two counts to lower the weight.",
  },
  plank: {
    title: "Plank",
    view: "Low side view",
    phone: "Place your phone near floor level. Frame your body from shoulders to ankles.",
    pose: {
      head: [38,83],
      body: "M45 86 L55 89 L92 94",
      limbs: "M55 89 L56 123 H32 M92 94 L122 103 L151 111 L157 125 H149",
      floor: 127,
      joints: {"Hips":[[92,94]],"Shoulder":[[55,89]],"Head":[[38,83]]},
      weights: [],
    },
    cues: [
      {"positive":false,"title":"Lower your hips slightly","detail":"Bring them closer to the line from shoulders to ankles.","joint":"Hips"},
      {"positive":true,"title":"Your hips are steady","detail":"Keep this position as you breathe.","joint":"Hips"},
      {"positive":false,"title":"Set your elbow under your shoulder","detail":"Shift until your elbow sits below the highlighted shoulder.","joint":"Shoulder"},
      {"positive":true,"title":"Your shoulders are stacked","detail":"Keep your elbow right under your shoulder.","joint":"Shoulder"},
      {"positive":false,"title":"Keep your head in line","detail":"Look at the floor just ahead of your hands.","joint":"Head"},
      {"positive":true,"title":"Steadier hip position","detail":"Keep that rhythm.","joint":"Pace"},
    ],
    good: "Your shoulder-to-ankle line looked steady early in the hold.",
    improve: "Your hips rose near the end. Try a shorter hold with steadier hips.",
  },
  pushup: {
    title: "Push-up",
    view: "Low side view",
    phone: "Set the phone low enough to see your shoulders, elbows, and feet.",
    pose: {
      head: [37,98],
      body: "M45 98 L55 97 L92 102",
      limbs: "M55 97 L70 90 L70 123 H59 M92 102 L122 108 L152 113 L158 125 H150",
      floor: 127,
      joints: {"Hips":[[92,102]],"Elbow":[[70,90]],"Shoulder":[[55,97]]},
      weights: [],
    },
    cues: [
      {"positive":false,"title":"Keep your hips level","detail":"Let your chest and hips lower together.","joint":"Hips"},
      {"positive":true,"title":"Your hips and chest moved together","detail":"Keep that same body line on the next rep.","joint":"Hips"},
      {"positive":false,"title":"Slow down on the way down","detail":"Bend your elbow at a steady pace.","joint":"Elbow"},
      {"positive":true,"title":"You lowered with control","detail":"Keep the same speed on the way down.","joint":"Elbow"},
      {"positive":false,"title":"Press up evenly","detail":"Raise your chest and hips together.","joint":"Shoulder"},
      {"positive":true,"title":"Steady body line","detail":"Keep that rhythm.","joint":"Pace"},
    ],
    good: "Your shoulders and hips moved together early in the sample set.",
    improve: "Your last reps came down fast. Lower at the same pace each time.",
  },
  lunge: {
    title: "Reverse lunge",
    view: "Side view",
    phone: "Set the phone at hip height. Leave room in the frame for the step back.",
    pose: {
      head: [90,39],
      body: "M91 47 L93 55 L92 87",
      limbs: "M93 55 L84 71 L91 80 M92 87 L64 88 L64 125 H49 M92 87 L112 119 L138 117 L145 125",
      floor: 127,
      joints: {"Back foot":[[145,125]],"Front foot":[[64,125]],"Torso":[[93,67]]},
      weights: [],
    },
    cues: [
      {"positive":false,"title":"Make your next step back slower","detail":"Pause before you bring the back foot forward.","joint":"Back foot"},
      {"positive":true,"title":"Your front foot stayed planted","detail":"Keep that stance for the next step back.","joint":"Front foot"},
      {"positive":false,"title":"Keep your front foot still","detail":"Reset your stance before the next rep.","joint":"Front foot"},
      {"positive":true,"title":"You finished upright","detail":"Take the next step from the same position.","joint":"Torso"},
      {"positive":false,"title":"Stand tall before stepping back","detail":"Finish each rep upright before the next step.","joint":"Torso"},
      {"positive":true,"title":"Consistent step back","detail":"Keep that rhythm.","joint":"Pace"},
    ],
    good: "Your back foot landed at a similar distance each rep.",
    improve: "Your steps sped up near the end. Reset your stance between reps.",
  },
  raise: {
    title: "Lateral raise",
    view: "Front view",
    phone: "Set the phone at chest height. Leave room for both arms when extended.",
    pose: {
      head: [92,33],
      body: "M92 41 V49 M76 52 Q92 46 108 52 M92 50 V84 M82 84 H102",
      limbs: "M76 52 L60 54 L45 58 M108 52 L124 54 L139 58 M82 84 L78 105 L76 125 H64 M102 84 L106 105 L108 125 H120",
      floor: 127,
      joints: {"Arms":[[60,54],[124,54]],"Shoulders":[[76,52],[108,52]]},
      weights: [[44,58,-15],[140,58,15]],
    },
    cues: [
      {"positive":false,"title":"Lower your arms more slowly","detail":"Keep the lowering pace even on both sides.","joint":"Arms"},
      {"positive":true,"title":"Your arms moved together","detail":"Keep that even pace as you lower.","joint":"Arms"},
      {"positive":false,"title":"Keep your shoulders relaxed","detail":"Reduce the range if your shoulders start to rise.","joint":"Shoulders"},
      {"positive":true,"title":"Your shoulders stayed relaxed","detail":"Keep that position for the next lift.","joint":"Shoulders"},
      {"positive":false,"title":"Move both arms together","detail":"Lift and lower both sides at the same pace.","joint":"Arms"},
      {"positive":true,"title":"Arms moved evenly","detail":"Keep that rhythm.","joint":"Pace"},
    ],
    good: "Both arms rose at a similar pace in the sample set.",
    improve: "Your arms came down faster near the end. Keep the lowering pace even.",
  },
} satisfies Record<string, MoveDetails>;

export type Move = keyof typeof moves;
