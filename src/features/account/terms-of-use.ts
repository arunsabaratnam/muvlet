/**
 * muvlet's Terms of Use, its EULA: a DRAFT for a lawyer's review (sign-in-required design). The
 * same text serves both phones, and it's uploaded to App Store Connect as the custom EULA, so it
 * carries Apple's minimum terms. Public release needs the owner's three answers below.
 */
import type { LegalSection } from './legal-document';
import { CONTACT_EMAIL } from './privacy-policy';

export const TERMS_UPDATED = '2026-12-08';
/** Flagged for the owner: the person or company that owns muvlet. */
export const LEGAL_OWNER = '(legal owner to be decided)';
/** Flagged for the owner: the province or country whose law applies. */
export const GOVERNING_LAW = '(governing law to be decided)';

export const TERMS_OF_USE: LegalSection[] = [
  {
    heading: 'Who these terms are with',
    paragraphs: [
      `These terms are an agreement between you and ${LEGAL_OWNER} ("we"), who make muvlet. By making an account or using the app, you agree to them. Questions: ${CONTACT_EMAIL}.`,
    ],
  },
  {
    heading: 'Your licence to use muvlet',
    paragraphs: [
      'We give you a personal, non-transferable, revocable licence to use muvlet on phones you own or control, for your own non-commercial use, under these terms and your app store’s rules.',
      'muvlet, its coaches, art, plans and other content stay ours. You may not copy, change, sell, rent or reverse engineer the app, except where the law allows it.',
    ],
  },
  {
    heading: 'Using it fairly',
    paragraphs: [
      'Don’t try to break into or overload muvlet or its servers, use automated tools to access it, use someone else’s account, or use it for anything unlawful.',
    ],
  },
  {
    heading: 'Your account',
    paragraphs: [
      'You must be at least 14 to make an account. An account is for one person. Keep your sign-in safe; you’re responsible for what happens under your account. Tell us if you think someone else has used it.',
    ],
  },
  {
    heading: 'Not medical advice',
    paragraphs: [
      'muvlet’s plans, food targets and coaches are general fitness and nutrition guidance, not medical advice. Check with a doctor before starting a new exercise or eating plan, especially if you are pregnant, injured or have a health condition. If something hurts, stop.',
    ],
  },
  {
    heading: 'Your data',
    paragraphs: ['How we handle your data is in our Privacy Policy.'],
  },
  {
    heading: 'Subscriptions',
    paragraphs: [
      'If you buy muvlet Pro, it’s billed by the App Store or Google Play, which handle renewals, cancelling and refunds under their own terms. You can cancel any time in your store account’s settings.',
    ],
  },
  {
    heading: 'Ending your account',
    paragraphs: [
      'You can delete your account at any time in the app, or on our web page if you use Android. We may suspend or close an account that breaks these terms.',
    ],
  },
  {
    heading: 'No guarantees',
    paragraphs: [
      'muvlet is provided as it is. We work to keep it running and accurate, but we can’t promise it will always be available or free of mistakes. As far as the law allows, we aren’t liable for indirect or unforeseeable losses. Nothing here takes away rights you have under consumer law.',
    ],
  },
  {
    heading: 'If you got muvlet from the App Store',
    paragraphs: [
      'These terms are between you and us, not Apple. Apple isn’t responsible for muvlet or its content, and has no duty to maintain or support it.',
      'If muvlet fails to meet a warranty that applies, you can tell Apple, and Apple will refund what you paid for it; Apple has no other warranty duty. We, not Apple, are responsible for any claims about muvlet, including product liability, legal or regulatory compliance, consumer protection, and claims that it infringes someone’s intellectual property.',
      'You confirm you aren’t in a country under a US government embargo and aren’t on a US government list of prohibited or restricted parties. Apple and its subsidiaries can enforce these terms against you.',
    ],
  },
  {
    heading: 'Changes to these terms',
    paragraphs: [
      'We may update these terms. If a change matters, we’ll tell you in the app before it applies. Using muvlet after that means you accept the new terms.',
    ],
  },
  {
    heading: 'The law that applies',
    paragraphs: [`These terms are governed by the laws of ${GOVERNING_LAW}.`],
  },
  {
    heading: 'Contact',
    paragraphs: [`Questions about these terms: ${CONTACT_EMAIL}.`],
  },
];
