const createPointerEvent = () =>
  class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;

    constructor(type: string, options: PointerEventInit = {}) {
      super(type, options);
      this.pointerId = options.pointerId ?? 0;
      this.pointerType = options.pointerType ?? '';
      this.isPrimary = options.isPrimary ?? false;
    }
  };

export const installPointerEvent = (): void => {
  if (typeof window === 'undefined' || 'PointerEvent' in window) {
    return;
  }
  Object.defineProperty(window, 'PointerEvent', {
    configurable: true,
    value: createPointerEvent(),
  });
};
