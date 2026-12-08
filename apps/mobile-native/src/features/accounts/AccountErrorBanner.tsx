import { useClient } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { type AccountProblem, accountProblemsOf, repairsPassword } from './account-problems';
import { useAnnounceNewProblems } from './use-announce-new-problems';
import { useVisibleAccounts } from './use-visible-accounts';

interface ProblemCopy {
  readonly message: string;
  readonly action: string;
}

const RETRY = 'Skúsiť znova';

const opensPasswordFix = ({ account, kind }: AccountProblem): boolean =>
  kind === 'login' && repairsPassword(account);

const copyOf = (problem: AccountProblem): ProblemCopy => {
  const { email } = problem.account;
  if (problem.kind !== 'login') {
    return { message: `Účet ${email} sa nepodarilo synchronizovať.`, action: RETRY };
  }
  const message = `Účet ${email} sa nevie prihlásiť.`;
  return { message, action: opensPasswordFix(problem) ? 'Opraviť heslo' : RETRY };
};

function ProblemRow({ problem }: { readonly problem: AccountProblem }) {
  const navigation = useNavigation<MainTabNavigation>();
  const client = useClient();
  const { message, action } = copyOf(problem);
  const act = () => {
    const accountId = problem.account.id;
    if (opensPasswordFix(problem)) {
      navigation.navigate('FixPassword', { accountId });
      return;
    }
    void client.syncNow(accountId).catch(() => undefined);
  };
  return (
    <View style={styles.row}>
      <View style={styles.marker} />
      <Text style={styles.message}>{message}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={action}
        accessibilityHint={message}
        onPress={act}
        style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
      >
        <Text style={styles.actionLabel}>{action}</Text>
      </Pressable>
    </View>
  );
}

export function AccountErrorBanner() {
  const accounts = useVisibleAccounts();
  const problems = useMemo(() => accountProblemsOf(accounts), [accounts]);
  const announcements = useMemo(
    () => problems.map((problem) => ({ accountId: problem.account.id, ...copyOf(problem) })),
    [problems],
  );
  useAnnounceNewProblems(announcements);
  if (problems.length === 0) {
    return null;
  }
  return (
    <View style={styles.banner}>
      {problems.map((problem) => (
        <ProblemRow key={problem.account.id} problem={problem} />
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
  message: { ...typography.caption, flex: 1, color: palette.fg },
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
