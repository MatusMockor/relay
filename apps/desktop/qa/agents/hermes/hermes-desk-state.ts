import { HermesConversation, type ConversationSeed } from './hermes-conversation';

export class HermesDeskState {
  readonly profiles = new Map<string, string>();
  readonly conversations: HermesConversation[] = [];

  add(seed: ConversationSeed): HermesConversation {
    const conversation = new HermesConversation(seed);
    this.conversations.push(conversation);
    return conversation;
  }

  conversationsOf(profile: string, isLive: boolean): HermesConversation[] {
    return this.conversations.filter(
      (conversation) => conversation.profile === profile && conversation.isLive === isLive,
    );
  }
}
