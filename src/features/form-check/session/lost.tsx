import { StyleSheet, Text, View } from 'react-native';

import { fonts, MAX_TEXT_GROWTH } from '@/constants/theme';

import { formCheckColors } from '../palette';
import type { SessionState } from '../session';
import type { Joint, PoseFrame } from '../tracking';
import { BigCount, LiveFooter, LiveScreen, LiveStage, StatusRow } from './live-parts';
import { GoalDashes, moveLine, yours } from './parts';

const { adjust, onDarkDone, onDarkGlass } = formCheckColors;

/** 'left arm', 'hips', 'right leg': what the hidden joints belong to, joined with 'and'. */
function hiddenWords(hidden: Joint[]) {
  const words: string[] = [];
  for (const joint of hidden) {
    const side = joint.startsWith('left') ? 'left' : 'right';
    const part = joint.slice(side.length);
    const word = part === 'Hip' ? 'hips' : part === 'Knee' || part === 'Ankle' ? `${side} leg` : `${side} arm`;
    if (!words.includes(word)) words.push(word);
  }
  return words.join(' and ');
}

/** Why counting stopped, said so it can be read from 2 m. */
function whatHappened(state: SessionState) {
  const { problem, hidden } = state.tracking;
  if (problem === 'crowd') {
    return { title: 'Only you in frame, please', body: `Counting starts again once it's just you. ${yours(state, 'safe')}.` };
  }
  const words = problem === 'hidden' && hidden?.length ? hiddenWords(hidden) : '';
  if (words) {
    return {
      title: `I can't see your ${words}`,
      body: `Step back a little. ${yours(state, 'safe')}, and counting starts again once you're back.`,
    };
  }
  return { title: 'Get back into position', body: `${yours(state, 'safe')}, and counting starts again once you're back.` };
}

/** Lost sight of you mid-set: counting waits, the count stays in view, dimmed. */
export function Lost({ state, frame, onPause }: { state: SessionState; frame?: PoseFrame; onPause: () => void }) {
  const { title, body } = whatHappened(state);
  return (
    <LiveScreen
      testID="lost"
      onPause={onPause}
      footer={<LiveFooter title="Walk to the phone to end the set" note="Or to get help if something hurts." onPause={onPause} />}>
      <StatusRow paused label="Counting paused" line={moveLine(state.move, state.side)} />
      <BigCount state={state} dim />
      <GoalDashes state={state} done={onDarkDone} todo={onDarkGlass} />
      <LiveStage frame={frame} move={state.move} ghost />
      <View accessibilityRole="alert" style={styles.card}>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.title}>{title}</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT_GROWTH} style={styles.body}>{body}</Text>
      </View>
    </LiveScreen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4, paddingTop: 14, paddingHorizontal: 16, paddingBottom: 16, borderRadius: 22, backgroundColor: adjust.wash },
  title: { fontFamily: fonts.bodyExtraBold, fontSize: 24, lineHeight: 29, color: adjust.ink },
  body: { fontFamily: fonts.bodySemiBold, fontSize: 17, lineHeight: 22, color: adjust.ink },
});
