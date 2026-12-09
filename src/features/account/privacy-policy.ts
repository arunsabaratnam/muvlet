/**
 * The privacy policy: a DRAFT for the team's review (spec §13). Testers can use it; public
 * release needs the final text, a named contact, and the email provider once chosen.
 */

export const PRIVACY_UPDATED = '2026-12-09';
/** Flagged for the team: who answers privacy questions (PIPEDA wants a named contact). */
export const CONTACT_EMAIL = '(team email to be decided)';

export const PRIVACY_POLICY: { heading: string; paragraphs: string[] }[] = [
  {
    heading: 'Who we are',
    paragraphs: [
      `muvlet is made by a small team in Canada. Questions about your data: ${CONTACT_EMAIL}.`,
    ],
  },
  {
    heading: 'What we collect',
    paragraphs: [
      'If you make an account: your email, the name you give (if any), and how you sign in (Apple, Google, or email and password).',
      'Your plan and details from onboarding: your goal, experience, training days, where and how long you train, and, if you share them, your age, sex, height, weight and anything we should go easy on.',
      'Your food log, the meals you save and the foods you add.',
      'Meal photos stay on your phone. They are not backed up yet.',
    ],
  },
  {
    heading: 'Why',
    paragraphs: [
      'To run your account, keep a backup of your data, and show it on every phone you sign in on.',
      'To work out your food targets and plan.',
      'Never for advertising, and we never sell your data.',
    ],
  },
  {
    heading: 'Your consent',
    paragraphs: [
      'Some of this is about your health. muvlet needs an account, and by making one you agree to muvlet keeping a backup of your health and fitness details (age, weight, food log) in it, so they’re safe and follow you to a new phone.',
      'You can delete your account, and everything backed up to it, at any time in the app.',
    ],
  },
  {
    heading: 'Where it’s kept',
    paragraphs: [
      'On your phone, and, if you have an account, with our database provider Supabase in Canada (Montréal). It is encrypted on the way and where it is stored. Your sign-in on the phone is encrypted with a key that never leaves it.',
      'Some providers work outside Canada: the service that emails your sign-in codes, and later the service that answers questions to your coach. They only handle your data on our instructions. This is a transfer outside Canada under PIPEDA and Quebec’s Law 25.',
    ],
  },
  {
    heading: 'How long we keep it',
    paragraphs: [
      'As long as you have an account. Something you delete is kept for 180 days so all your phones hear about it, then removed.',
      'Deleting your account deletes everything backed up to it straight away. Our backups can hold it for up to 7 days more.',
    ],
  },
  {
    heading: 'Your choices',
    paragraphs: [
      'See and change your details in the app. Sign out, or delete your account, in Account. You can also delete it on our website (link coming).',
      'muvlet is for people 14 and over.',
    ],
  },
  {
    heading: 'Changes',
    paragraphs: ['If we change how we use your data in a way that matters, we’ll ask for your OK again.'],
  },
];
