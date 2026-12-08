import { Platform } from 'react-native';

import FormCheckScreen from '@/features/form-check/form-check-screen';
import FormPreviewScreen from '@/features/form-check/form-preview-screen';

export default function FormCheckRoute() {
  return Platform.OS === 'android' ? <FormPreviewScreen /> : <FormCheckScreen />;
}
