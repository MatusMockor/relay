import { Icon, type StrokeIconName } from '@relay/ui';

interface SourcePlaceholderProps {
  readonly icon: StrokeIconName;
  readonly title: string;
  readonly text: string;
}

export function SourcePlaceholder({ icon, title, text }: SourcePlaceholderProps) {
  return (
    <div className="a-list">
      <div className="zero small">
        <div className="zero-in">
          <span className="zero-ic" aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
      </div>
    </div>
  );
}
