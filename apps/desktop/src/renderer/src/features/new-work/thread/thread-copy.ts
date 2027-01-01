export const THREAD_COPY = {
  placeholder: 'Opíš, čo má agent v projekte spraviť.',
  note: 'V T3 Code vznikne nové vlákno a agent sa do zadania hneď pustí. Odkaz naň dostaneš hneď po spustení.',
  withoutFiles: 'Prílohy sa do T3 Code neposielajú. Zostanú tu pre Hermes a Paperclip.',
  uncertain: 'T3 Code nepotvrdil, či vlákno vzniklo.',
  nothingFound:
    'T3 Code stále nepotvrdil, či vlákno vzniklo. Ak ho spustíš aj tak, môžu bežať dve.',
  signedOut: 'T3 Code nepotvrdil, či vlákno vzniklo. Po prihlásení sa to dá skontrolovať.',
  failed: 'Vlákno v T3 Code nevzniklo.',
} as const;
