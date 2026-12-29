import { useClient, useUserSettings } from '@relay/client/react';
import type { Address } from '@relay/shared';
import { useEffect, useRef, useState } from 'react';
import { systemTimeZone } from '../calendar/calendar-time';
import { type ChatTurn, newTurn, type TurnInput } from './chat-turn';
import { reduceTurn } from './chat-turn-reducer';
import { RUNNER_LABELS } from '../ai/model-choice/model-labels';

export const contextQuestion = (recipient: Address): string =>
  `Na čom sme s touto osobou zostali? Osoba: ${recipient.name ?? recipient.email} <${recipient.email}>. ` +
  'Pozri si našu poslednú spoločnú poštu a odpovedz jednou až dvoma vetami: o čom bola reč a čo ostalo otvorené.';

export const useContactContext = (recipient: Address) => {
  const client = useClient();
  const settings = useUserSettings();
  const [turn, setTurn] = useState<ChatTurn | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const email = recipient.email.toLowerCase();
  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
      setTurn(null);
    },
    [email],
  );
  const run = () => {
    stop.current?.();
    const runner = settings.data?.ai.defaultModel.runner ?? 'claude';
    const question = contextQuestion(recipient);
    const started = performance.now();
    const input: TurnInput = {
      kind: 'chatAnswer',
      question,
      threadId: null,
      history: [],
      timeZone: systemTimeZone(),
    };
    setTurn(newTurn(question, input));
    stop.current = client.runAi({ input, runner }, (event) => {
      setTurn((current) =>
        current === null
          ? null
          : { ...current, ...reduceTurn(event, RUNNER_LABELS[runner], started)(current) },
      );
    });
  };
  return { turn, run, running: turn?.status === 'running' };
};
