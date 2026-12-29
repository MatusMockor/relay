import type { AgentAction } from '../contract';

export interface ActionBrief {
  readonly label: string;
  readonly task: string;
  readonly limits: string;
}

const NO_CHANGES = 'Nemeň, nevytváraj ani nemaž žiadne súbory.';

export const ACTION_BRIEFS: Readonly<Record<AgentAction, ActionBrief>> = {
  check: {
    label: 'Iba skontrolovať',
    task: 'Over v kóde, či to, čo správy opisujú, platí, a nájdi miesto a príčinu.',
    limits: NO_CHANGES,
  },
  propose: {
    label: 'Navrhnúť opravu',
    task: 'Nájdi v kóde príčinu a navrhni opravu: postup, dotknuté súbory, riziká a testy.',
    limits: NO_CHANGES,
  },
  fix: {
    label: 'Opraviť vo vlastnej vetve',
    task: 'Nájdi v kóde príčinu, oprav ju a over opravu testami.',
    limits: 'Pracuj iba v tomto worktree. Nerob push a nevytváraj PR ani MR.',
  },
};
