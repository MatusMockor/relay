export interface SlackLabels {
  member(id: string): string | null;
  conversation(id: string): string | null;
  group(id: string): string | null;
}
