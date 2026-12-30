import {
  ButtonStyle,
  ComponentType,
  type APIActionRowComponent,
  type APIButtonComponent,
  type APIComponentInMessageActionRow,
  type APITextDisplayComponent,
} from '@discordjs/core';

export const textBlock = (content: string): APITextDisplayComponent => ({
  type: ComponentType.TextDisplay,
  content,
});

export const actionRow = (
  components: APIComponentInMessageActionRow[],
): APIActionRowComponent<APIComponentInMessageActionRow> => ({
  type: ComponentType.ActionRow,
  components,
});

export interface ButtonInput {
  label: string;
  customId: string;
  primary?: boolean;
  disabled?: boolean;
}

export const button = ({
  label,
  customId,
  primary = false,
  disabled = false,
}: ButtonInput): APIButtonComponent => ({
  type: ComponentType.Button,
  style: primary ? ButtonStyle.Primary : ButtonStyle.Secondary,
  label,
  custom_id: customId,
  disabled,
});

export const linkButton = (label: string, url: string): APIButtonComponent => ({
  type: ComponentType.Button,
  style: ButtonStyle.Link,
  label,
  url,
});
