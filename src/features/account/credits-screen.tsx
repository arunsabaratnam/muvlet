import * as Linking from 'expo-linking';
import { Text } from 'react-native';

import { AuthFrame, authText } from './auth-frame';

const SOURCE = 'https://github.com/everkinetic/data';
const LICENCE = 'https://creativecommons.org/licenses/by-sa/4.0/';

/** Where the app's borrowed work comes from, as its licences ask. */
export function CreditsScreen() {
  return (
    <AuthFrame title="Credits">
      <Text style={authText.body}>
        Exercise drawings adapted from Everkinetic (Greg Priday), CC BY-SA 4.0. Muvlet recoloured them
        and removed their background; the adapted drawings are shared under the same licence.
      </Text>
      <Text accessibilityRole="link" onPress={() => Linking.openURL(SOURCE)} style={authText.link}>
        Everkinetic
      </Text>
      <Text accessibilityRole="link" onPress={() => Linking.openURL(LICENCE)} style={authText.link}>
        The licence
      </Text>
    </AuthFrame>
  );
}
