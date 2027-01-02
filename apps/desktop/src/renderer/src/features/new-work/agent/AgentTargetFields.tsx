import type { AgentWorkSourceKind } from '@relay/shared';
import { FilterSelect } from '../../launcher/picker/FilterSelect';
import { PickerSelect } from '../../launcher/picker/PickerSelect';
import {
  rememberAgent,
  rememberChoice,
  rememberSourceKey,
  useLastChoice,
} from '../state/last-choice';
import { agentOptions } from './agent-options';
import type { AgentTargetChoice } from './use-agent-target';

export interface AgentTargetFieldsProps {
  readonly source: AgentWorkSourceKind;
  readonly choice: AgentTargetChoice;
  readonly loading: boolean;
  readonly disabled: boolean;
  readonly onChosen: () => void;
}

export function AgentTargetFields({
  source,
  choice,
  loading,
  disabled,
  onChosen,
}: AgentTargetFieldsProps) {
  const recent = useLastChoice((state) => state.recentAgents);
  const { profiles, profile, companies, company, agent, sourceKey } = choice;
  const choose = (remember: () => void): void => {
    if (sourceKey !== null) {
      rememberSourceKey(source, sourceKey);
    }
    remember();
    onChosen();
  };
  const empty = (text: string): string => (loading ? 'Načítavam…' : text);
  if (source === 'hermes') {
    return (
      <div className="lch-flds">
        <PickerSelect
          label="Profil"
          options={profiles.map((item) => ({ value: item.profile, label: item.label }))}
          value={profile?.profile ?? null}
          emptyText={empty('V Hermese nie je žiadny profil')}
          disabled={disabled}
          onChange={(value) => {
            choose(() => {
              rememberChoice({ profile: value });
            });
          }}
        />
      </div>
    );
  }
  return (
    <div className="lch-flds">
      <PickerSelect
        label="Firma"
        options={companies.map(({ companyId, name }) => ({ value: companyId, label: name }))}
        value={company?.companyId ?? null}
        emptyText={empty('V Paperclipe nie je žiadna firma')}
        disabled={disabled}
        onChange={(value) => {
          choose(() => {
            rememberChoice({ companyId: value });
          });
        }}
      />
      <FilterSelect
        label="Agent"
        options={agentOptions(company?.agents ?? [], recent)}
        value={agent?.id ?? null}
        placeholder="Vyber agenta"
        emptyText={empty(
          company === null && companies.length > 0
            ? 'Najprv vyber firmu'
            : 'Táto firma nemá žiadneho agenta',
        )}
        disabled={disabled}
        onChange={(value) => {
          if (company !== null) {
            choose(() => {
              rememberAgent(company.companyId, value);
            });
          }
        }}
      />
    </div>
  );
}
