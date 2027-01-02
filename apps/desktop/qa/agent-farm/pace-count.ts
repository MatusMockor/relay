import type { AgentWorld } from '../agents/agent-world';

export interface Pace {
  readonly paperclip: number;
  readonly hermes: number;
  readonly hermesSignIns: number;
  readonly t3: number;
}

const MINUTE_MS = 60_000;
const TICKET = '/api/auth/ws-ticket';

const countsOf = ({ hermes, paperclip, t3 }: AgentWorld): Pace => ({
  paperclip: paperclip.requests.length,
  hermes: hermes.calls.length,
  hermesSignIns: hermes.paths.filter((path) => path.includes(TICKET)).length,
  t3: t3.calls.length,
});

const perMinute = (after: number, before: number, ms: number): number =>
  Math.round(((after - before) / ms) * MINUTE_MS * 10) / 10;

export const measurePace = async (
  agents: AgentWorld,
  ms: number,
  wait: (ms: number) => Promise<void>,
): Promise<Pace> => {
  const before = countsOf(agents);
  await wait(ms);
  const after = countsOf(agents);
  return {
    paperclip: perMinute(after.paperclip, before.paperclip, ms),
    hermes: perMinute(after.hermes, before.hermes, ms),
    hermesSignIns: perMinute(after.hermesSignIns, before.hermesSignIns, ms),
    t3: perMinute(after.t3, before.t3, ms),
  };
};
