export type ChannelListener = (message: unknown) => void;

export interface Channel<Outgoing> {
  post(message: Outgoing): boolean;
  onMessage(listener: ChannelListener): () => void;
}
