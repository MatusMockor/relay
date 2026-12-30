export interface ResultRowProps {
  readonly id: string;
  readonly query: string;
  readonly active: boolean;
  readonly now: Date;
  readonly onHover: () => void;
  readonly onPick: () => void;
}
