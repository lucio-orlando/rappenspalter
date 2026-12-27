/** Who can be tried out without a password while DEMO_MODE is on. */
export const DEMO_EMAILS = { lea: 'lea@example.com', marco: 'marco@example.com' } as const
/** In the demo on the internet, every visitor has a Lea and a Marco of their own. */
export const demoEmail = (who: keyof typeof DEMO_EMAILS, house?: string) => (house ? `${who}+${house}@example.com` : DEMO_EMAILS[who])
