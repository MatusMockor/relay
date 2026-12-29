import type { ServiceReport } from '@relay/discord-bridge';

type FatalReason = Extract<ServiceReport, { event: 'gateway-fatal' }>['reason'];

const FATAL: Readonly<Record<FatalReason, string>> = {
  'invalid-token': 'Discord token odmietol. Vlož nový token bota.',
  'invalid-intents':
    'Discord odmietol oprávnenia služby. V Developer Portáli skontroluj časť Bot > Privileged Gateway Intents.',
  rejected: 'Discord spojenie odmietol. Skontroluj aplikáciu v Developer Portáli.',
};

export const UNEXPECTED_END = 'Služba nečakane skončila.';
const UNREACHABLE = 'Spojenie s Discordom zlyhalo, služba to skúša znova.';
const UNSAVED_COUNT =
  'Počet spojení s Discordom sa nedá prečítať alebo uložiť, preto sa služba nepripojí.';

export const problemOf = (report: ServiceReport): string | null => {
  if (report.event === 'gateway-fatal') {
    return FATAL[report.reason];
  }
  if (report.event === 'gateway-retry' && report.failure !== null) {
    return UNREACHABLE;
  }
  if (report.event === 'persistence-failed' && report.step === 'identify-count') {
    return UNSAVED_COUNT;
  }
  if (report.event !== 'service-failed') {
    return null;
  }
  return report.reason === 'crashed' ? UNEXPECTED_END : (report.message ?? UNEXPECTED_END);
};
