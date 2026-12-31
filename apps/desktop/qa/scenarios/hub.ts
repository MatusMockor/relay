import { runHubScenario } from '../hub/hub-scenario';
import { reportScenario } from './app-session';

await reportScenario('hub', runHubScenario);
