export const Prompt = {
  token: 'Token bota (nezobrazí sa): ',
  storedToken: 'Použiť uložený token bota?',
  isOwner: 'Si to ty?',
  keepOwner: 'Ponechať používateľa z nastavenia',
  ownerId: 'ID používateľa: ',
  replace: 'Prepísať existujúce nastavenie?',
  register: 'Zaregistrovať príkazy teraz?',
  installed: 'Máš aplikáciu pridanú?',
  signIn: 'Prihlásiť službu do T3 Code teraz?',
  allowEdits: 'Povoliť aj akciu',
  pairing: 'Párovací kód (nezobrazí sa, Enter preskočí): ',
  doctor: 'Skontrolovať nastavenie a spojenia teraz?',
} as const;

export const SKIP_STEPS = [
  [Prompt.register, 'n'],
  [Prompt.installed, 'n'],
  [Prompt.signIn, 'n'],
  [Prompt.doctor, 'n'],
] as const;
