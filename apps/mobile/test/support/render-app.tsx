import { act, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { vi } from 'vitest';
import { App } from '../../src/App';
import { actionClient } from './action-client';
import { fillNewMail } from './composer';
import { testDependencies } from './render-mobile';
import { sendRecorder } from './send-recorder';

export const renderWrittenMail = async (onSend?: () => Promise<void>) => {
  const recorder = sendRecorder(onSend);
  const { base } = actionClient();
  const dependencies = testDependencies({ client: recorder.wrap(base) });
  const view = render(
    <StrictMode>
      <App dependencies={dependencies} />
    </StrictMode>,
  );
  await screen.findByRole('button', { name: 'Napísať mail' });
  fillNewMail();
  vi.useFakeTimers();
  const background = () =>
    act(async () => {
      dependencies.platform.goToBackground();
      await Promise.resolve();
    });
  return { ...recorder, ...view, background, platform: dependencies.platform };
};
