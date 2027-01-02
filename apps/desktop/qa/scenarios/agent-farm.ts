import { runAgentFarmScenario } from '../agent-farm/agent-farm-scenario';
import { reportScenario } from './app-session';

await reportScenario('agent-farm', runAgentFarmScenario);
