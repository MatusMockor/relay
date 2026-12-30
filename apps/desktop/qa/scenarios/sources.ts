import { runSourcesScenario } from '../sources/sources-scenario';
import { reportScenario } from './app-session';

await reportScenario('sources', runSourcesScenario);
