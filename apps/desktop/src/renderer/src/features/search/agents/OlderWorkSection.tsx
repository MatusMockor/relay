import type { AgentWorkSourceKind } from '@relay/shared';
import { Icon } from '@relay/ui';
import type { ReactNode } from 'react';
import { PaletteOption } from '../PaletteOption';
import { ProblemNote } from '../ProblemNote';
import { matchCount } from '../shown-matches';
import { SkeletonRow } from '../SkeletonRow';
import type { OlderWork } from './use-older-work';
import type { WorkMatch } from './work-matches';

export const OLDER_WORK_SECTION = 'Staršie práce';
export const OLDER_WORK_SCOPE = 'Obsah súborov sa neprehľadáva.';

const IN_SOURCE: Readonly<Record<AgentWorkSourceKind, string>> = {
  hermes: 'Hermese',
  paperclip: 'Paperclipe',
};

export interface OlderWorkSectionProps {
  readonly query: string;
  readonly older: OlderWork;
  readonly renderMatch: (match: WorkMatch) => ReactNode;
}

export function OlderWorkSection({ query, older, renderMatch }: OlderWorkSectionProps) {
  const { items, asked, pending, problems } = older;
  if (!asked) {
    return null;
  }
  const failed = !pending && items.length === 0 && problems.length > 0;
  return (
    <>
      {failed ? null : (
        <div role="group" aria-label={OLDER_WORK_SECTION} aria-busy={pending}>
          <div className="spal-sec">
            {pending ? (
              <span className="spal-spin" aria-hidden="true" />
            ) : (
              <Icon name="robot" size={14} />
            )}
            {OLDER_WORK_SECTION}
            <span className="r">{pending ? 'hľadám…' : matchCount(older)}</span>
          </div>
          {items.map(renderMatch)}
          {pending && items.length === 0 ? (
            <>
              <SkeletonRow width="66%" />
              <SkeletonRow width="54%" />
            </>
          ) : null}
          {!pending && items.length === 0 ? (
            <div className="pal-empty">{`Nič ďalšie pre „${query.trim()}“.`}</div>
          ) : null}
        </div>
      )}
      {problems.map((problem) => (
        <ProblemNote key={problem.text} {...problem} />
      ))}
      {pending ? null : <div className="spal-note quiet">{OLDER_WORK_SCOPE}</div>}
    </>
  );
}

export interface OlderWorkOptionProps {
  readonly id: string;
  readonly sources: readonly AgentWorkSourceKind[];
  readonly active: boolean;
  readonly onHover: () => void;
  readonly onPick: () => void;
}

export function OlderWorkOption({ sources, ...option }: OlderWorkOptionProps) {
  return (
    <PaletteOption className="spal-cmd spal-widen" {...option}>
      <Icon name="search" size={14} />
      {`Hľadať staršie v ${sources.map((source) => IN_SOURCE[source]).join(' a ')}`}
    </PaletteOption>
  );
}
