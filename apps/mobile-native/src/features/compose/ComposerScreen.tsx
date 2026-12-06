import { entriesOf } from '@relay/client';
import { isReply } from '@relay/client/mobile';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { Screen } from '../../ui/Screen';
import { ComposerHeader } from './ComposerHeader';
import { composeStyles } from './compose-styles';
import { FieldProblem } from './FieldProblem';
import { RecipientField } from './RecipientField';
import { SenderField } from './SenderField';
import { useComposer } from './use-composer';
import { useDiscardGuard } from './use-discard-guard';
import { useSendMail } from './use-send-mail';

export type ComposerScreenProps = NativeStackScreenProps<RootStackParamList, 'Compose'>;

const SCREEN_EDGES = ['right', 'bottom', 'left'] as const;

const INPUT_LOOK = {
  keyboardAppearance: 'dark',
  selectionColor: palette.accent,
  placeholderTextColor: palette.muted,
} as const;

export function ComposerScreen({ route, navigation }: ComposerScreenProps) {
  const { sessionId } = route.params;
  const send = useSendMail();
  const composer = useComposer(sessionId, (id) => {
    void send(id);
  });
  const subjectField = useRef<TextInputInstance>(null);
  const bodyField = useRef<TextInputInstance>(null);
  useDiscardGuard(sessionId, navigation);
  if (composer === null) {
    return <Screen edges={SCREEN_EDGES}>{null}</Screen>;
  }
  const { session, problem } = composer;
  const { content } = session;
  const reply = isReply(session);
  return (
    <Screen edges={SCREEN_EDGES}>
      <ComposerHeader
        title={reply ? 'Odpoveď' : 'Nový mail'}
        canSend={composer.sender !== null}
        onCancel={composer.cancel}
        onSend={composer.submit}
      />
      <ScrollView
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
      >
        {composer.warning === null ? null : <FieldProblem text={composer.warning} tone="notice" />}
        {composer.notice === null ? null : <FieldProblem text={composer.notice} tone="notice" />}
        <SenderField
          accounts={composer.accounts}
          accountId={content.accountId}
          sender={composer.sender}
          onOpen={() => {
            navigation.navigate('SenderPicker', { sessionId });
          }}
        />
        <RecipientField
          entries={entriesOf(content.to)}
          text={session.recipientText}
          problem={problem?.field === 'recipients' ? problem.message : null}
          onChange={composer.changeRecipients}
          autoFocus={!reply}
          onNext={() => {
            subjectField.current?.focus();
          }}
        />
        <View style={composeStyles.field}>
          <View style={composeStyles.row}>
            <Text style={composeStyles.label} accessible={false}>
              Predmet
            </Text>
            <TextInput
              {...INPUT_LOOK}
              ref={subjectField}
              accessibilityLabel="Predmet"
              accessibilityHint={problem?.field === 'subject' ? problem.message : undefined}
              value={content.subject}
              onChangeText={composer.changeSubject}
              onSubmitEditing={() => {
                bodyField.current?.focus();
              }}
              submitBehavior="submit"
              returnKeyType="next"
              autoCapitalize="sentences"
              style={composeStyles.input}
            />
          </View>
          {problem?.field === 'subject' ? <FieldProblem text={problem.message} /> : null}
        </View>
        <TextInput
          {...INPUT_LOOK}
          ref={bodyField}
          accessibilityLabel="Text"
          accessibilityHint={problem?.field === 'body' ? problem.message : undefined}
          value={content.body}
          onChangeText={composer.changeBody}
          autoFocus={reply}
          multiline
          scrollEnabled={false}
          textAlignVertical="top"
          autoCapitalize="sentences"
          style={[composeStyles.input, styles.body]}
        />
        {problem?.field === 'body' ? <FieldProblem text={problem.message} /> : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  body: { minHeight: 240, paddingHorizontal: 20, paddingTop: 14 },
});
