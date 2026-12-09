import { accountHue } from '@relay/client';
import type { MailAccount } from '@relay/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';
import { AccountDot } from '../inbox/AccountDot';
import { type AccountProblemKind, type LoginRepair, loginRepairOf } from './account-problems';
import { AccountFixStatus, type LoginFixStatus } from './AccountFixStatus';

export const PRIMARY_MARK = 'Hlavný';

const PROBLEM_TEXT: Record<AccountProblemKind, string> = {
  login: 'Účet sa nevie prihlásiť',
  configuration: 'Prihlásenie cez Google je nesprávne nastavené',
  sync: 'Účet sa nepodarilo synchronizovať',
};

const FIX_HINTS: Record<LoginRepair, string> = {
  password: 'Otvorí opravu hesla',
  google: 'Otvorí prihlásenie cez Google',
};

export interface AccountRowProps {
  readonly account: MailAccount;
  readonly problem: AccountProblemKind | null;
  readonly onFixLogin: (() => void) | null;
  readonly fixStatus?: LoginFixStatus;
  readonly onRemove: () => void;
}

const IDLE: LoginFixStatus = { busy: false, problem: null };

const labelOf = (account: MailAccount, problem: string | null): string =>
  [account.displayName, account.email, account.isPrimary ? PRIMARY_MARK : null, problem]
    .filter((part): part is string => part !== null)
    .join(', ');

function AccountInfo({ account, problem }: { account: MailAccount; problem: string | null }) {
  return (
    <>
      <View style={styles.nameLine}>
        <AccountDot color={accountHue(account.color)} />
        <Text numberOfLines={1} style={styles.name}>
          {account.displayName}
        </Text>
        {account.isPrimary ? <Text style={styles.primary}>{PRIMARY_MARK}</Text> : null}
      </View>
      <Text numberOfLines={1} style={styles.email}>
        {account.email}
      </Text>
      {problem === null ? null : <Text style={styles.problem}>{problem}</Text>}
    </>
  );
}

export function AccountRow({
  account,
  problem,
  onFixLogin,
  fixStatus = IDLE,
  onRemove,
}: AccountRowProps) {
  const problemText = problem === null ? null : PROBLEM_TEXT[problem];
  const label = labelOf(account, problemText);
  const repair = loginRepairOf(account);
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {problem === 'login' && onFixLogin !== null && repair !== null ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={FIX_HINTS[repair]}
            accessibilityState={{ busy: fixStatus.busy }}
            disabled={fixStatus.busy}
            onPress={onFixLogin}
            testID="account-row"
            style={({ pressed }) => [styles.info, pressed ? styles.pressed : null]}
          >
            <AccountInfo account={account} problem={problemText} />
          </Pressable>
        ) : (
          <View
            accessible
            accessibilityRole="text"
            accessibilityLabel={label}
            testID="account-row"
            style={styles.info}
          >
            <AccountInfo account={account} problem={problemText} />
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Odobrať ${account.email}`}
          onPress={onRemove}
          hitSlop={4}
          style={({ pressed }) => [styles.remove, pressed ? styles.pressed : null]}
        >
          <Text style={styles.removeLabel}>Odobrať</Text>
        </Pressable>
      </View>
      <AccountFixStatus busy={fixStatus.busy} problem={fixStatus.problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  info: { flex: 1, minHeight: 44, justifyContent: 'center', gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { ...typography.label, flexShrink: 1, color: palette.fg },
  primary: {
    ...typography.caption,
    fontFamily: fontFamily.medium,
    paddingHorizontal: 8,
    borderRadius: 8,
    overflow: 'hidden',
    color: palette.accent,
    backgroundColor: palette.raised,
  },
  email: { ...typography.caption, color: palette.fg3 },
  problem: { ...typography.caption, color: palette.bad },
  remove: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: palette.raised,
  },
  removeLabel: { ...typography.label, color: palette.bad },
  pressed: { opacity: 0.7 },
});
