import { runAgentWorkScenario } from '../agent-work/agent-work-scenario';
import { reportScenario } from './app-session';

await reportScenario('agent-work', runAgentWorkScenario);
