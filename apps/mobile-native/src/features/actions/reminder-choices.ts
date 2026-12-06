import { describeWhen, remindPresets } from '@relay/client';

export interface ReminderChoice {
  readonly label: string;
  readonly date: Date;
  readonly detail: string;
  readonly spoken: string;
}

export const reminderChoices = (openedAt: Date): ReminderChoice[] =>
  remindPresets(openedAt).map(({ label, date }) => {
    const { short, phrase } = describeWhen(date, openedAt);
    return { label, date, detail: short, spoken: `${label}, ${phrase}` };
  });
