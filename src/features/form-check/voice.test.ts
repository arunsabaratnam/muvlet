import { moveById } from './moves/profiles';
import { DEFAULT_SETTINGS, type FormCheckSettings } from './store';
import { createVoice, needsHeadphones, type Speaker } from './voice';

const curl = moveById('bicep-curl')!;
const squat = moveById('bodyweight-squat')!;
const [elbow, torso] = curl.cues;
const kneesIn = squat.cues.find(cue => cue.safety)!;

/** A speaker that keeps what it was asked to say; nothing finishes until the test says so. */
function fakeSpeaker() {
  const lines: { text: string; onDone: () => void }[] = [];
  const speaker: Speaker & { stop: jest.Mock } = {
    speak: (text, onDone) => {
      lines.push({ text, onDone });
    },
    stop: jest.fn(),
  };
  return {
    speaker,
    said: () => lines.map(line => line.text),
    finish: (text: string) => lines.filter(line => line.text === text).forEach(line => line.onDone()),
    /** The `i`th line said reports its end. */
    end: (i: number) => lines[i].onDone(),
  };
}

const settings = (over: Partial<FormCheckSettings> = {}): FormCheckSettings => ({ ...DEFAULT_SETTINGS, ...over });

test('voice is silent when off', () => {
  const { speaker, said } = fakeSpeaker();
  for (const route of ['speaker', 'headphones'] as const) {
    const voice = createVoice(speaker, settings({ voice: 'off' }), route);
    voice.rep(1, 10);
    voice.cue(elbow, 0);
    voice.cue(kneesIn, 0);
    voice.secondsLeft(3);
    voice.test();
  }
  expect(said()).toEqual([]);
});

test('headphones-only is silent on the speaker', () => {
  const { speaker, said } = fakeSpeaker();
  const quiet = createVoice(speaker, settings({ voice: 'headphones' }), 'speaker');
  quiet.rep(1, 10);
  quiet.cue(elbow, 0);
  quiet.secondsLeft(3);
  quiet.test();
  expect(said()).toEqual([]);
  expect(needsHeadphones('headphones', 'speaker')).toBe(true);
  // With headphones in, it speaks; out loud speaks on either.
  createVoice(speaker, settings({ voice: 'headphones' }), 'headphones').rep(1, 10);
  createVoice(speaker, settings({ voice: 'out-loud' }), 'speaker').rep(2, 10);
  expect(said()).toEqual(['1', '2']);
  expect(needsHeadphones('headphones', 'headphones')).toBe(false);
  expect(needsHeadphones('out-loud', 'speaker')).toBe(false);
  expect(needsHeadphones('off', 'speaker')).toBe(false);
});

test("the same cue isn't repeated within 6 s", () => {
  const { speaker, said, finish } = fakeSpeaker();
  const voice = createVoice(speaker, settings(), 'speaker');
  voice.cue(elbow, 10_000);
  finish(elbow.text);
  voice.cue(elbow, 15_999);
  // Another cue is its own.
  voice.cue(torso, 13_000);
  finish(torso.text);
  voice.cue(elbow, 16_000);
  expect(said()).toEqual([elbow.text, torso.text, elbow.text]);
});

test('counts give way to cues', () => {
  const { speaker, said, finish } = fakeSpeaker();
  const voice = createVoice(speaker, settings(), 'speaker');
  // A count while a cue is speaking is dropped.
  voice.cue(elbow, 0);
  voice.rep(1, 10);
  voice.secondsLeft(3);
  expect(said()).toEqual([elbow.text]);
  finish(elbow.text);
  // Once it's said, counts carry on, one after another.
  voice.rep(2, 10);
  voice.rep(3, 10);
  expect(said()).toEqual([elbow.text, '2', '3']);
  expect(speaker.stop).not.toHaveBeenCalled();
  // A cue while a count is speaking stops it and speaks.
  voice.cue(torso, 1000);
  expect(speaker.stop).toHaveBeenCalledTimes(1);
  expect(said()).toEqual([elbow.text, '2', '3', torso.text]);
  // The stopped counts report in late; the cue is still speaking, so the next count waits its turn.
  finish('2');
  finish('3');
  voice.rep(4, 10);
  expect(said()).toEqual([elbow.text, '2', '3', torso.text]);
  finish(torso.text);
  voice.rep(5, 10);
  expect(said()).toEqual([elbow.text, '2', '3', torso.text, '5']);
});

test('counting out loud and the last seconds follow their switches', () => {
  const { speaker, said } = fakeSpeaker();
  const on = createVoice(speaker, settings(), 'speaker');
  on.rep(1, 10);
  on.secondsLeft(3);
  on.secondsLeft(2);
  on.secondsLeft(1);
  // Nothing past the goal, nor before the first rep.
  on.rep(11, 10);
  on.rep(0, 10);
  expect(said()).toEqual(['1', '3', '2', '1']);
  const off = createVoice(speaker, settings({ countAloud: false, lastSeconds: false }), 'speaker');
  off.rep(2, 10);
  off.secondsLeft(3);
  expect(said()).toEqual(['1', '3', '2', '1']);
});

test('a muted cue is never said, unless it is a safety cue', () => {
  const { speaker, said } = fakeSpeaker();
  const voice = createVoice(speaker, settings({ mutedCues: ['elbow-drift', 'knees-in'] }), 'speaker');
  voice.cue(elbow, 0);
  voice.cue(kneesIn, 0);
  expect(said()).toEqual([kneesIn.text]);
});

test("Test says Axel's line, and stop stops whatever is speaking", () => {
  const { speaker, said } = fakeSpeaker();
  const voice = createVoice(speaker, settings(), 'speaker');
  voice.test();
  expect(said()).toEqual(["Hi, it's Axel. This is how loud I'll be."]);
  voice.stop();
  expect(speaker.stop).toHaveBeenCalledTimes(1);
  // Stopped, so a count can speak straight away.
  voice.rep(1, 10);
  expect(said()).toEqual(["Hi, it's Axel. This is how loud I'll be.", '1']);
});

test('reaching the goal says the last count and Set done, cutting off whatever was speaking', () => {
  const { speaker, said, finish } = fakeSpeaker();
  const voice = createVoice(speaker, settings(), 'speaker');
  const over = jest.fn();
  voice.rep(9, 10);
  voice.finish({ type: 'reps', reps: 10 }, over);
  expect(speaker.stop).toHaveBeenCalledTimes(1);
  expect(said()).toEqual(['9', '10. Set done.']);
  // The stopped count reporting in late doesn't count as the end of the last line.
  finish('9');
  expect(over).not.toHaveBeenCalled();
  finish('10. Set done.');
  expect(over).toHaveBeenCalledTimes(1);
  // A hold ends on time; with counting off, a set of reps ends without its number.
  createVoice(speaker, settings(), 'speaker').finish({ type: 'hold', seconds: 30 }, () => {});
  createVoice(speaker, settings({ countAloud: false }), 'speaker').finish({ type: 'reps', reps: 10 }, () => {});
  expect(said().slice(2)).toEqual(['Time. Set done.', 'Set done.']);
});

test('a quiet voice says nothing at the end, and is over at once', () => {
  const { speaker, said } = fakeSpeaker();
  const over = jest.fn();
  createVoice(speaker, settings({ voice: 'off' }), 'speaker').finish({ type: 'reps', reps: 10 }, over);
  createVoice(speaker, settings({ voice: 'headphones' }), 'speaker').finish({ type: 'hold', seconds: 30 }, over);
  expect(said()).toEqual([]);
  expect(over).toHaveBeenCalledTimes(2);
});

test('Test reports when its line is over, and at once when Axel is quiet', () => {
  const { speaker, finish } = fakeSpeaker();
  const over = jest.fn();
  createVoice(speaker, settings(), 'speaker').test(over);
  expect(over).not.toHaveBeenCalled();
  finish("Hi, it's Axel. This is how loud I'll be.");
  expect(over).toHaveBeenCalledTimes(1);
  createVoice(speaker, settings({ voice: 'headphones' }), 'speaker').test(over);
  expect(over).toHaveBeenCalledTimes(2);
});

test("a line another one replaced doesn't report its end; the line that replaced it does", () => {
  const { speaker, end } = fakeSpeaker();
  const voice = createVoice(speaker, settings(), 'speaker');
  const first = jest.fn();
  const second = jest.fn();
  voice.test(first);
  voice.test(second);
  // The first line, cut off by the second, reports in late.
  end(0);
  expect(first).not.toHaveBeenCalled();
  expect(second).not.toHaveBeenCalled();
  end(1);
  expect(second).toHaveBeenCalledTimes(1);
  // A line stopped, not replaced, still reports its end.
  const third = jest.fn();
  voice.test(third);
  voice.stop();
  end(2);
  expect(third).toHaveBeenCalledTimes(1);
});
