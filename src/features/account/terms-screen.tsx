import { LegalDocument } from './legal-document';
import { TERMS_OF_USE, TERMS_UPDATED } from './terms-of-use';

/** muvlet's Terms of Use (its EULA), marked as a draft until it's signed off. */
export function TermsScreen() {
  return <LegalDocument title="Terms of Use" updated={TERMS_UPDATED} sections={TERMS_OF_USE} />;
}
