import { runAskSelectionScenario } from '../selection/ask-selection-scenario';
import { reportScenario } from './app-session';

await reportScenario('ask-selection', runAskSelectionScenario);
