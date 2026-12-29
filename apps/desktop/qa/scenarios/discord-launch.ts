import { runDiscordLaunchScenario } from '../discord-launch/discord-launch-scenario';
import { reportScenario } from './app-session';

await reportScenario('discord-launch', runDiscordLaunchScenario);
