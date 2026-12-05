import { createDemoMailClient, demoIds } from '@relay/client/demo';
import type { Address, Message } from '@relay/shared';
import { recipientsLabel, senderLabel } from '@relay/client/mobile';
import { beforeAll, describe, expect, it } from 'vitest';

const OWN = new Set(['meno@efabrica.sk', 'Meno@gmail.com']);
const jana: Address = { name: 'Jana Kováčová', email: 'jana@firma.sk' };
const tomas: Address = { name: null, email: 'tomas@firma.sk' };
const eva: Address = { name: 'Eva', email: 'eva@firma.sk' };
const me: Address = { name: 'Ján', email: 'MENO@efabrica.sk' };
const alsoMe: Address = { name: 'Ján', email: 'meno@gmail.com' };

describe('people in a message', () => {
  let message: Message;

  beforeAll(async () => {
    const { messages } = await createDemoMailClient().getThread(demoIds.thread('z-release'));
    expect(messages[0]).toBeDefined();
    message = messages[0] as Message;
  });

  const to = (recipients: readonly Address[], cc: readonly Address[] = []): string | null =>
    recipientsLabel({ ...message, to: [...recipients], cc: [...cc], bcc: [] }, OWN);

  it('names the sender', () => {
    expect(senderLabel({ ...message, from: jana }, OWN)).toBe('Jana Kováčová');
    expect(senderLabel({ ...message, from: tomas }, OWN)).toBe('tomas@firma.sk');
    expect(senderLabel({ ...message, from: me }, OWN)).toBe('Ty');
    expect(senderLabel({ ...message, from: alsoMe }, OWN)).toBe('Ty');
    expect(senderLabel({ ...message, from: null }, OWN)).toBe('Neznámy odosielateľ');
  });

  it('shortens the recipients and puts own addresses first', () => {
    expect(to([me])).toBe('Komu: ty');
    expect(to([jana, tomas])).toBe('Komu: Jana Kováčová, tomas@firma.sk');
    expect(to([jana], [me])).toBe('Komu: ty, Jana Kováčová');
    expect(to([jana, eva], [me])).toBe('Komu: ty, Jana Kováčová a 1 ďalší');
    expect(to([jana, eva, tomas], [me, alsoMe])).toBe('Komu: ty, Jana Kováčová a 2 ďalší');
    const many = [1, 2, 3, 4, 5].map((n) => ({ name: null, email: `x${String(n)}@firma.sk` }));
    expect(to([me, jana, ...many])).toBe('Komu: ty, Jana Kováčová a 5 ďalších');
  });

  it('counts an address once and says nothing without recipients', () => {
    expect(to([jana], [{ ...jana, email: 'JANA@firma.sk' }])).toBe('Komu: Jana Kováčová');
    expect(to([])).toBeNull();
  });

  it('includes hidden copies of an own message', () => {
    expect(recipientsLabel({ ...message, from: me, to: [jana], cc: [], bcc: [eva] }, OWN)).toBe(
      'Komu: Jana Kováčová, Eva',
    );
  });

  it('falls back to the e-mail for an empty or blank display name', () => {
    const empty: Address = { name: '', email: 'prazdne@firma.sk' };
    const blank: Address = { name: '  \t ', email: 'medzery@firma.sk' };

    expect(senderLabel({ ...message, from: empty }, OWN)).toBe('prazdne@firma.sk');
    expect(senderLabel({ ...message, from: blank }, OWN)).toBe('medzery@firma.sk');
    expect(to([empty, blank])).toBe('Komu: prazdne@firma.sk, medzery@firma.sk');
  });
});
