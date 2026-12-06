import { useClient } from '@relay/client/react';
import { useQueryClient } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { useAppServices } from '../../app/app-services';
import { checkSentMail } from './check-sent-mail';
import type { UncertainRow } from './journal-recovery';
import { openRecovered } from './open-recovered';
import type { SendContext } from './send-attempt';
import { appToasts } from '../../ui/toasts';
import { retryDelivered } from './retry-delivered';
import {
  CONFIRMED_RETRY_FAILED,
  CONFIRMED_TITLE,
  OPEN_LABEL,
  RETRY_LABEL,
  UNCERTAIN_CARD,
  UNKNOWN_TITLE,
} from './send-texts';
import { unsentRowStyles } from './unsent-row-styles';
import { UnsentRowAction } from './UnsentRowAction';
import type { JournalView } from './use-journal-view';
import { useUncertainSends } from './use-uncertain-sends';

interface UncertainSendRowProps {
  readonly row: UncertainRow;
  readonly context: SendContext;
}

const TITLES = {
  'maybe-sent': UNCERTAIN_CARD,
  unknown: UNKNOWN_TITLE,
  confirmed: CONFIRMED_TITLE,
} as const;

const retryConfirmed = async (context: SendContext, entry: UncertainRow['entry']) => {
  if ((await retryDelivered(context, entry)) !== 'failed') {
    return;
  }
  appToasts.show(CONFIRMED_RETRY_FAILED);
};

function ConfirmedSendAction({ row: { entry }, context }: UncertainSendRowProps) {
  return (
    <UnsentRowAction
      label={RETRY_LABEL}
      about={`${CONFIRMED_TITLE}, ${entry.subject}, ${RETRY_LABEL}`}
      onPress={() => {
        void retryConfirmed(context, entry);
      }}
    />
  );
}

function UncertainSendRow({ row, context }: UncertainSendRowProps) {
  const { entry, kind } = row;
  const title = TITLES[kind];
  const about = (label: string): string => `${title}, ${entry.subject}, ${label}`;
  return (
    <View style={unsentRowStyles.row}>
      <View style={unsentRowStyles.marker} />
      <View style={unsentRowStyles.text}>
        <Text style={unsentRowStyles.title}>{title}</Text>
        <Text style={unsentRowStyles.subject} numberOfLines={1}>
          {entry.subject}
        </Text>
      </View>
      {kind === 'confirmed' ? <ConfirmedSendAction row={row} context={context} /> : null}
      {kind === 'unknown' ? (
        <UnsentRowAction
          label={RETRY_LABEL}
          about={about(RETRY_LABEL)}
          onPress={() => {
            void checkSentMail(context, entry);
          }}
        />
      ) : null}
      {kind === 'confirmed' ? null : (
        <UnsentRowAction
          label={OPEN_LABEL}
          about={about(OPEN_LABEL)}
          onPress={() => {
            void openRecovered(context, entry, kind === 'unknown');
          }}
        />
      )}
    </View>
  );
}

interface UncertainSendsProps {
  readonly view: JournalView;
}

export function UncertainSends({ view }: UncertainSendsProps) {
  const rows = useUncertainSends(view);
  const context: SendContext = {
    client: useClient(),
    queryClient: useQueryClient(),
    services: useAppServices(),
  };
  if (rows.length === 0) {
    return null;
  }
  return (
    <View style={styles.list}>
      {rows.map((row) => (
        <UncertainSendRow key={row.entry.id} row={row} context={context} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
});
