import {
  FOLDER_ICONS,
  type FolderIconName,
  SPARK_PATH,
  STROKE_ICONS,
  type StrokeIconName,
} from './paths';

export interface IconProps {
  readonly name: StrokeIconName;
  readonly size?: number;
  readonly strokeWidth?: number;
}

interface IconMarkup {
  readonly __html: string;
}

const markupOf = <Name extends string>(
  icons: Readonly<Record<Name, string>>,
): ReadonlyMap<string, IconMarkup> =>
  new Map(Object.entries<string>(icons).map(([name, __html]) => [name, { __html }]));

const STROKE_MARKUP = markupOf(STROKE_ICONS);
const FOLDER_MARKUP = markupOf(FOLDER_ICONS);

export function Icon({ name, size = 15, strokeWidth = 1.6 }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={STROKE_MARKUP.get(name)}
    />
  );
}

export function FolderIcon({ name }: { readonly name: FolderIconName }) {
  return (
    <svg
      className="ico"
      viewBox="0 0 24 24"
      aria-hidden="true"
      dangerouslySetInnerHTML={FOLDER_MARKUP.get(name)}
    />
  );
}

export function Spark() {
  return (
    <svg className="spark" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d={SPARK_PATH} />
    </svg>
  );
}
