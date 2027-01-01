import type { LauncherRepeatRisk } from '@relay/shared';

export const THREAD_COPY = {
  placeholder: 'Opíš, čo má agent v projekte spraviť.',
  note: 'V T3 Code vznikne nové vlákno a agent sa do zadania hneď pustí. Odkaz naň dostaneš hneď po spustení.',
  withoutFiles: 'Prílohy sa do T3 Code neposielajú. Zostanú tu pre Hermes a Paperclip.',
  uncertain: 'T3 Code nepotvrdil, či vlákno vzniklo.',
  signedOut: 'T3 Code nepotvrdil, či vlákno vzniklo. Po prihlásení sa to dá skontrolovať.',
  failed: 'Vlákno v T3 Code nevzniklo.',
} as const;

const UNCONFIRMED = 'T3 Code stále nepotvrdil, či vlákno vzniklo.';

export const REPEAT_RISK: Readonly<Record<LauncherRepeatRisk, string>> = {
  none: `${UNCONFIRMED} Poslať znova je bezpečné. Ak už vzniklo, T3 Code vráti to isté a druhé nevytvorí.`,
  'new-sign-in': `${UNCONFIRMED} Relay sa odvtedy prihlásil nanovo a pôvodné spustenie už T3 Code nespozná. Pozri sa najprv do projektu v T3 Code. Ak tam vlákno je, „Poslať znova“ vytvorí druhé.`,
  'linked-machine': `${UNCONFIRMED} Projekt je na prepojenom počítači. Ak sa prepojenie odvtedy obnovilo, „Poslať znova“ môže vytvoriť druhé vlákno. Pozri sa najprv do projektu v T3 Code.`,
};
