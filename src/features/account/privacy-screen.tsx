import { LegalDocument } from './legal-document';
import { PRIVACY_POLICY, PRIVACY_UPDATED } from './privacy-policy';

/** The privacy policy, marked as a draft until the team signs off the final text (spec §13). */
export function PrivacyScreen() {
  return <LegalDocument title="Privacy Policy" updated={PRIVACY_UPDATED} sections={PRIVACY_POLICY} />;
}
