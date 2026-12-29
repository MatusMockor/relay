import type { BridgeConfig } from '../config/bridge-config';
import { type DiscordLoginStatus, checkDiscordLogin } from '../discord';
import { type CheckResult, type DoctorCheck, failed, passed } from './doctor-check';

const RESULTS: Readonly<Record<DiscordLoginStatus, CheckResult>> = {
  ok: passed('token platí'),
  'invalid-token': failed('Discord token odmietol. Vytvor nový v Developer Portáli.'),
  unreachable: failed('Discord neodpovedá. Skontroluj pripojenie na internet.'),
};

export const discordCheck = ({ botToken }: BridgeConfig, apiUrl?: string): DoctorCheck => ({
  name: 'Discord',
  run: async () => RESULTS[await checkDiscordLogin(botToken, apiUrl)],
});
