import { PaperclipGuide } from '../../connect/guides/AgentGuides';
import { AgentSourceSection } from '../agents/AgentSourceSection';
import { AgentSourceSettings } from '../agents/AgentSourceSettings';
import { describePaperclip } from '../agents/paperclip-form';
import { PaperclipConfigForm } from '../agents/PaperclipConfigForm';

export function PaperclipSection({ adding }: { readonly adding: boolean }) {
  return (
    <AgentSourceSection
      source="paperclip"
      lead="Priebeh úloh, schválenia a zlyhania z Paperclipu. Relay ich len číta."
    >
      {(client, { config }) => (
        <AgentSourceSettings
          client={client}
          source="paperclip"
          config={config.paperclip}
          address={describePaperclip}
          Form={PaperclipConfigForm}
          guide={<PaperclipGuide />}
          focusFirst={adding}
        />
      )}
    </AgentSourceSection>
  );
}
