import {
  type PaperclipAgentConfig,
  PaperclipAgentConfigSchema,
  type PaperclipConnection,
} from '@relay/shared';
import {
  type FormFieldRule,
  type FormResult,
  optionalText,
  portOf,
  validateForm,
} from './validate-form';

export type PaperclipKind = PaperclipConnection['kind'];

export type PaperclipField = 'baseUrl' | 'host' | 'user' | 'port' | 'servicePort' | 'webUrl';

export type PaperclipValues = Readonly<Record<PaperclipField, string>>;

const PORT_MESSAGE = 'Zadaj číslo portu od 1 do 65535.';

const RULES: readonly FormFieldRule<PaperclipField>[] = [
  { path: 'connection.baseUrl', field: 'baseUrl', message: 'Zadaj celú adresu Paperclipu.' },
  { path: 'connection.target.host', field: 'host', message: 'Zadaj platný názov alebo IP adresu.' },
  { path: 'connection.target.user', field: 'user', message: 'Používateľ má neplatný názov.' },
  { path: 'connection.target.port', field: 'port', message: PORT_MESSAGE },
  { path: 'connection.servicePort', field: 'servicePort', message: PORT_MESSAGE },
  { path: 'webUrl', field: 'webUrl', message: 'Zadaj celú adresu webu.' },
];

const textOf = (value: number | null | undefined): string =>
  value === null || value === undefined ? '' : String(value);

export const paperclipValuesOf = (
  config: PaperclipAgentConfig | null,
): Record<PaperclipField, string> => {
  const connection = config?.connection;
  const ssh = connection?.kind === 'ssh' ? connection : null;
  return {
    baseUrl: connection?.kind === 'direct' ? connection.baseUrl : '',
    host: ssh?.target.host ?? '',
    user: ssh?.target.user ?? '',
    port: textOf(ssh?.target.port),
    servicePort: textOf(ssh?.servicePort),
    webUrl: config?.webUrl ?? '',
  };
};

const connectionOf = (kind: PaperclipKind, values: PaperclipValues) => {
  if (kind === 'direct') {
    return { kind, baseUrl: values.baseUrl.trim() };
  }
  return {
    kind,
    target: {
      host: values.host.trim(),
      user: optionalText(values.user),
      port: optionalText(values.port) === null ? null : portOf(values.port),
    },
    servicePort: portOf(values.servicePort),
  };
};

export const parsePaperclipForm = (
  kind: PaperclipKind,
  values: PaperclipValues,
): FormResult<PaperclipAgentConfig, PaperclipField> =>
  validateForm(
    PaperclipAgentConfigSchema,
    { connection: connectionOf(kind, values), webUrl: optionalText(values.webUrl) },
    RULES,
  );

export const describePaperclip = ({ connection }: PaperclipAgentConfig): string => {
  if (connection.kind === 'direct') {
    return connection.baseUrl;
  }
  const { host, user } = connection.target;
  return `Cez SSH ${user === null ? host : `${user}@${host}`}, port ${String(connection.servicePort)}`;
};
