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
  style: z.custom<StyleProp<ViewStyle>>(() => true),
});

const HeightSchema = z.object({ height: z.number() });

export interface LoadRequest {
  readonly url: string;
  readonly navigationType: string;
  readonly isTopFrame?: boolean;
}

export const MAIL_WEBVIEW = 'mail-webview';

export const mailWebViewProps = (): Readonly<Record<string, unknown>> =>
  z.record(z.string(), z.unknown()).parse(screen.getByTestId(MAIL_WEBVIEW).props);

const mailWebView = () => MailWebViewSchema.parse(screen.getByTestId(MAIL_WEBVIEW).props);

export const mailWebViewHtml = (): string => mailWebView().newSource.html;

export const mailWebViewHeight = (): number =>
  HeightSchema.parse(StyleSheet.flatten(mailWebView().style)).height;

let lockIdentifier = 0;

export const requestLoad = async (request: LoadRequest): Promise<number> => {
  lockIdentifier += 1;
  const lock = lockIdentifier;
  await act(() => {
    mailWebView().onShouldStartLoadWithRequest({
      nativeEvent: { isTopFrame: true, ...request, lockIdentifier: lock },
    });
  });
  return lock;
};

export const requestWindow = async (targetUrl: string): Promise<void> => {
  await act(() => {
    mailWebView().onOpenWindow({ nativeEvent: { targetUrl } });
  });
};

export const postFrameMessage = async (data: unknown): Promise<void> => {
  await act(() => {
    mailWebView().onMessage({ nativeEvent: { data } });
  });
};
