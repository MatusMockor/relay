export type ChannelListener = (message: unknown) => void;

export interface Channel<Outgoing> {
  post(message: Outgoing): void;
  onMessage(listener: ChannelListener): () => void;
}
