import { type RefObject, useLayoutEffect } from 'react';

const isAtEnd = (element: HTMLElement, tolerance: number): boolean =>
  element.scrollHeight - element.scrollTop - element.clientHeight <= tolerance;

export const useStayAtEnd = (list: RefObject<HTMLElement | null>, tolerance: number): void => {
  useLayoutEffect(() => {
    const element = list.current;
    if (element === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    let height = element.clientHeight;
    let atEnd = isAtEnd(element, tolerance);
    const follow = () => {
      if (element.clientHeight === height) {
        atEnd = isAtEnd(element, tolerance);
      }
    };
    const observer = new ResizeObserver(() => {
      if (element.clientHeight === height) {
        return;
      }
      height = element.clientHeight;
      if (atEnd) {
        element.scrollTop = element.scrollHeight;
      }
    });
    observer.observe(element);
    element.addEventListener('scroll', follow);
    return () => {
      observer.disconnect();
      element.removeEventListener('scroll', follow);
    };
  }, [list, tolerance]);
};
