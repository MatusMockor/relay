import { type InspectedApplication, installLink } from '../../setup';
import { type CliContext, ExitCode } from '../cli-context';
import { runDoctor } from '../commands/doctor';
import { registerCommands } from '../commands/register-commands';
import { signInWithCode } from '../commands/t3-sign-in';
import type { Dialog } from './dialog';
import type { SetupStep, StepOutcome } from './setup-step';

export interface SetupStepsOptions {
  readonly context: CliContext;
  readonly dialog: Dialog;
  readonly application: InspectedApplication;
  readonly launcher: string;
}

const pairingHelp = (allowEdits: boolean): string =>
  [
    'Párovací kód vytvoríš v T3 Code v Settings > Sharing & access,',
    allowEdits ? '  úroveň zvoľ takú, ktorá povoľuje úpravy súborov.' : '  úroveň zvoľ Supervised.',
    'Alebo príkazom:',
    '  t3 auth pairing create --scope orchestration:read --scope orchestration:operate --ttl 5m --label agent-bridge',
  ].join('\n');

const outcomeOf = (exitCode: ExitCode): StepOutcome =>
  exitCode === ExitCode.ok ? 'done' : 'failed';

const registration = ({
  context,
  dialog,
  application,
  launcher,
}: SetupStepsOptions): SetupStep => ({
  title: 'Registrácia príkazov',
  later: `${launcher} register-commands`,
  run: async () => {
    dialog.tell(
      `Registrácia nahradí VŠETKY príkazy aplikácie ${application.name} (${application.id}).`,
    );
    if (!(await dialog.confirm('Zaregistrovať príkazy teraz?', false))) {
      return 'skipped';
    }
    return outcomeOf(await registerCommands(context));
  },
});

const installation = ({ dialog, application }: SetupStepsOptions): SetupStep => {
  const link = installLink(application.id);
  return {
    title: 'Pridanie aplikácie do Discordu',
    later: link,
    run: async () => {
      dialog.tell(`Otvor tento odkaz a pridaj si aplikáciu:\n  ${link}`);
      dialog.tell('Ak to pri vypnutom Public Bot zlyhá, zapni ho, pridaj si ju a znova ho vypni.');
      return (await dialog.confirm('Máš aplikáciu pridanú?', false)) ? 'done' : 'skipped';
    },
  };
};

const signIn = ({ context, dialog, launcher }: SetupStepsOptions): SetupStep => ({
  title: 'Prihlásenie do T3 Code',
  later: `${launcher} t3-sign-in`,
  run: async () => {
    if (!(await dialog.confirm('Prihlásiť službu do T3 Code teraz?', true))) {
      return 'skipped';
    }
    const allowEdits = await dialog.confirm(
      'Povoliť aj akciu Opraviť vo vlastnej vetve (úpravy súborov)?',
      false,
    );
    dialog.tell(pairingHelp(allowEdits));
    for (let attempt = 0; attempt < dialog.maxAttempts; attempt += 1) {
      const code = await dialog.askSecret('Párovací kód (nezobrazí sa, Enter preskočí): ');
      if (code === '') {
        return 'skipped';
      }
      if ((await signInWithCode(context, code, allowEdits)) === ExitCode.ok) {
        return 'done';
      }
    }
    return 'failed';
  },
});

const check = ({ context, dialog, launcher }: SetupStepsOptions): SetupStep => ({
  title: 'Kontrola',
  later: `${launcher} doctor`,
  run: async () => {
    if (!(await dialog.confirm('Skontrolovať nastavenie a spojenia teraz?', true))) {
      return 'skipped';
    }
    return outcomeOf(await runDoctor(context));
  },
});

export const setupSteps = (options: SetupStepsOptions): SetupStep[] =>
  [registration, installation, signIn, check].map((create) => create(options));
