export interface Dialog {
  readonly maxAttempts: number;
  tell(text: string): void;
  confirm(question: string, suggested: boolean): Promise<boolean>;
  ask(question: string): Promise<string>;
  askSecret(question: string): Promise<string>;
}
