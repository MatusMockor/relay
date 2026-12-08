import { useClient } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { type AccountProblem, accountProblemsOf, loginRepairOf } from './account-problems';
import { type GoogleReloginState, useGoogleRelogin } from './google/use-google-relogin';
import { useAnnounceNewProblems } from './use-announce-new-problems';
import { useVisibleAccounts } from './use-visible-accounts';

type ProblemAction = 'password' | 'google' | 'retry';

const ACTION_LABELS: Record<ProblemAction, string> = {
  password: 'Opraviť heslo',
  google: 'Prihlásiť sa znova',
  retry: 'Skúsiť znova',
};

const actionOf = ({ account, kind }: AccountProblem): ProblemAction | null => {
  if (kind === 'configuration') {
    return null;
  }
  if (kind === 'sync') {
    return 'retry';
  }
  return loginRepairOf(account) ?? 'retry';
};

const messageOf = ({ account, kind }: AccountProblem): string => {
  if (kind === 'configuration') {
    return `Prihlásenie cez Google pre ${account.email} je v tejto verzii aplikácie nesprávne nastavené.`;
  }
  if (kind === 'sync') {
    return `Účet ${account.email} sa nepodarilo synchronizovať.`;
  }
  return `Účet ${account.email} sa nevie prihlásiť.`;
};

interface ProblemRowProps {
  readonly problem: AccountProblem;
  readonly relogin: GoogleReloginState;
}

function ProblemRow({ problem, relogin }: ProblemRowProps) {
  const navigation = useNavigation<MainTabNavigation>();
  const client = useClient();
  const action = actionOf(problem);
  const message = messageOf(problem);
  const ownsRelogin = relogin.accountId === problem.account.id;
  const busy = ownsRelogin && relogin.busy;
  const reloginProblem = ownsRelogin ? relogin.problem : null;
  const act = () => {
    const { account } = problem;
    if (action === 'password') {
      navigation.navigate('FixPassword', { accountId: account.id });
      return;
    }
    if (action === 'google') {
      relogin.start(account);
      return;
    }
    void client.syncNow(account.id).catch(() => undefined);
  };
  return (
    <View style={styles.row}>
      <View style={styles.marker} />
      <View style={styles.texts}>
        <Text style={styles.message}>{message}</Text>
        {reloginProblem === null ? null : (
          <Text accessibilityLiveRegion="polite" style={styles.problem}>
            {reloginProblem}
          </Text>
        )}
      </View>
      {action === null ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ACTION_LABELS[action]}
          accessibilityHint={message}
          accessibilityState={{ busy }}
          disabled={busy}
          onPress={act}
          style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
        >
          <Text style={styles.actionLabel}>{ACTION_LABELS[action]}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function AccountErrorBanner() {
  const accounts = useVisibleAccounts();
  const problems = useMemo(() => accountProblemsOf(accounts), [accounts]);
  const relogin = useGoogleRelogin(accounts);
  const announcements = useMemo(
    () =>
      problems.map((problem) => ({ accountId: problem.account.id, message: messageOf(problem) })),
    [problems],
  );
  useAnnounceNewProblems(announcements);
  if (problems.length === 0) {
    return null;
  }
  return (
    <View style={styles.banner} testID="account-error-banner">
      {problems.map((problem) => (
        <ProblemRow key={problem.account.id} problem={problem} relogin={relogin} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingLeft: 12,
    paddingRight: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: `${palette.bad}59`,
    backgroundColor: `${palette.bad}14`,
  },
  marker: { alignSelf: 'stretch', width: 3, borderRadius: 2, backgroundColor: palette.bad },
  texts: { flex: 1, gap: 4 },
  message: { ...typography.caption, color: palette.fg },
  problem: { ...typography.caption, color: palette.bad },
  action: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: palette.raised,
  },
  actionLabel: { ...typography.label, color: palette.fg },
  pressed: { opacity: 0.7 },
});
