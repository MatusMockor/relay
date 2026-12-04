import { type RefObject, useEffect } from 'react';
import { AccessibilityInfo, type HostInstance, type ScrollViewInstance } from 'react-native';
import type { FieldRefs } from './field-refs';
import type { FieldError } from './use-add-account';

const SCROLL_MARGIN = 56;

export interface RevealTargets {
  readonly refs: FieldRefs;
  readonly scroll: RefObject<ScrollViewInstance | null>;
  readonly content: RefObject<HostInstance | null>;
}

export const useRevealFieldError = (
  fieldError: FieldError | null,
  { refs, scroll, content }: RevealTargets,
): void => {
  useEffect(() => {
    if (fieldError === null || fieldError.field === 'name') {
      return;
    }
    AccessibilityInfo.announceForAccessibility(fieldError.message);
    const input = refs[fieldError.field].current;
    const container = content.current;
    if (input === null || container === null) {
      return;
    }
    input.measureLayout(container, (_left, top) => {
      scroll.current?.scrollTo({ y: Math.max(0, top - SCROLL_MARGIN), animated: true });
    });
    input.focus();
  }, [fieldError, refs, scroll, content]);
};
