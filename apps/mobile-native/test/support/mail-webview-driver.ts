import { act, screen } from '@testing-library/react-native';
import { type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import { z } from 'zod';

type Handler = (event: { readonly nativeEvent: Record<string, unknown> }) => void;

const isFunction = (value: unknown): boolean => typeof value === 'function';

const MailWebViewSchema = z.object({
  newSource: z.object({ html: z.string(), baseUrl: z.string() }),
  onShouldStartLoadWithRequest: z.custom<Handler>(isFunction),
  onOpenWindow: z.custom<Handler>(isFunction),
  onMessage: z.custom<Handler>(isFunction),
  onContentProcessDidTerminate: z.custom<Handler>(isFunction),
  style: z.custom<StyleProp<ViewStyle>>(() => true),
});

const HeightSchema = z.object({ height: z.number() });
const BackgroundSchema = z.object({ backgroundColor: z.string() });
const StyledSchema = z.object({ style: z.custom<StyleProp<ViewStyle>>(() => true) });

export const MAIL_FRAME = 'mail-frame';

export interface LoadRequest {
  readonly url: string;
  readonly navigationType: string;
  readonly isTopFrame?: boolean;
  readonly hasTargetFrame?: boolean;
}

export const MAIL_WEBVIEW = 'mail-webview';

export const mailWebViewProps = (): Readonly<Record<string, unknown>> =>
  z.record(z.string(), z.unknown()).parse(screen.getByTestId(MAIL_WEBVIEW).props);

const mailWebView = () => MailWebViewSchema.parse(screen.getByTestId(MAIL_WEBVIEW).props);

export const mailWebViewHtml = (): string => mailWebView().newSource.html;

export const mailWebViewHeight = (): number =>
  HeightSchema.parse(StyleSheet.flatten(mailWebView().style)).height;

const backgroundOf = (testId: string): string => {
  const styled = StyledSchema.safeParse(screen.getByTestId(testId).props);
  const background = BackgroundSchema.safeParse(
    styled.success ? StyleSheet.flatten(styled.data.style) : null,
  );
  expect(background.success).toBe(true);
  return background.success ? background.data.backgroundColor : '';
};

export const mailWebViewBackground = (): string => backgroundOf(MAIL_WEBVIEW);

export const mailFrameBackground = (): string => backgroundOf(MAIL_FRAME);

let lockIdentifier = 0;

export const sendWindowEvent = async (nativeEvent: Record<string, unknown>): Promise<void> => {
  await act(() => {
    mailWebView().onOpenWindow({ nativeEvent });
  });
};

export const requestWindow = (targetUrl: string): Promise<void> => sendWindowEvent({ targetUrl });

export const sendLoadEvent = async (nativeEvent: Record<string, unknown>): Promise<number> => {
  lockIdentifier += 1;
  const lock = lockIdentifier;
  await act(() => {
    mailWebView().onShouldStartLoadWithRequest({
      nativeEvent: { ...nativeEvent, lockIdentifier: lock },
    });
  });
  return lock;
};

export const requestLoad = async ({
  hasTargetFrame = true,
  ...request
}: LoadRequest): Promise<number | null> => {
  if (!hasTargetFrame) {
    await requestWindow(request.url);
    return null;
  }
  return sendLoadEvent({ isTopFrame: true, ...request, hasTargetFrame });
};

export const terminateContentProcess = async (): Promise<void> => {
  await act(() => {
    mailWebView().onContentProcessDidTerminate({ nativeEvent: {} });
  });
};

export const postFrameMessage = async (data: unknown): Promise<void> => {
  await act(() => {
    mailWebView().onMessage({ nativeEvent: { data } });
  });
};
