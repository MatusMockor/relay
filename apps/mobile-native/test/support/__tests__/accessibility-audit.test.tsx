import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { auditAccessibility } from '../accessibility-audit';

const noop = (): void => undefined;

const auditOf = async (element: ReactElement) => {
  await render(element);
  return auditAccessibility(screen.container);
};

describe('auditAccessibility', () => {
  it('reports a control without a name or a role', async () => {
    const problems = await auditOf(
      <View>
        <Pressable testID="unnamed" accessibilityRole="button" onPress={noop} />
        <Pressable accessibilityLabel="Bez roly" onPress={noop} />
        <TextInput testID="field" />
        <Text testID="empty-link" accessibilityRole="link" onPress={noop} />
      </View>,
    );

    expect(problems).toEqual([
      { label: null, testID: 'unnamed', problem: 'unnamed' },
      { label: 'Bez roly', testID: null, problem: 'no-role' },
      { label: null, testID: 'field', problem: 'unnamed' },
      { label: null, testID: 'empty-link', problem: 'unnamed' },
    ]);
  });

  it('reports a fixed size target below 44 points unless its hit slop makes up for it', async () => {
    const problems = await auditOf(
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Malé"
          onPress={noop}
          style={{ width: 30, height: 30 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="S presahom"
          hitSlop={7}
          onPress={noop}
          style={{ width: 30, height: 30 }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Podľa obsahu"
          onPress={noop}
          style={{ minHeight: 44 }}
        />
      </View>,
    );

    expect(problems).toEqual([{ label: 'Malé', testID: null, problem: 'small' }]);
  });

  it('reports a control hidden from VoiceOver without a named control inside', async () => {
    const problems = await auditOf(
      <Pressable testID="hidden-control" accessible={false} onPress={noop}>
        <Text>x</Text>
      </Pressable>,
    );

    expect(problems).toEqual([{ label: null, testID: 'hidden-control', problem: 'unnamed' }]);
  });

  it('does not count a named header inside a control hidden from VoiceOver', async () => {
    const problems = await auditOf(
      <Pressable testID="header-only" accessible={false} onPress={noop}>
        <Text accessibilityRole="header">T</Text>
      </Pressable>,
    );

    expect(problems).toEqual([{ label: null, testID: 'header-only', problem: 'unnamed' }]);
  });

  it('does not count a named control that is itself hidden from VoiceOver', async () => {
    const problems = await auditOf(
      <Pressable testID="hidden-inner" accessible={false} onPress={noop}>
        <View accessibilityElementsHidden>
          <Pressable accessibilityRole="button" accessibilityLabel="Skryté" onPress={noop} />
        </View>
      </Pressable>,
    );

    expect(problems).toEqual([{ label: null, testID: 'hidden-inner', problem: 'unnamed' }]);
  });

  it('reports a control inside an accessible element as unreachable', async () => {
    const problems = await auditOf(
      <View accessible accessibilityRole="header" accessibilityLabel="Riadok">
        <Pressable accessibilityRole="button" accessibilityLabel="Vnorené" onPress={noop} />
      </View>,
    );

    expect(problems).toEqual([{ label: 'Vnorené', testID: null, problem: 'nested' }]);
  });

  it('skips hidden and non accessible elements and names a text link by its text', async () => {
    const problems = await auditOf(
      <View>
        <View accessibilityElementsHidden>
          <Pressable onPress={noop} />
        </View>
        <Pressable accessible={false} onPress={noop}>
          <Pressable accessibilityRole="button" accessibilityLabel="Vnútri" onPress={noop} />
        </Pressable>
        <Text accessibilityRole="link" onPress={noop}>
          https://a.example
        </Text>
        <TextInput accessibilityLabel="Názov" />
      </View>,
    );

    expect(problems).toEqual([]);
  });
});
