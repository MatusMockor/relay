import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { createFrameHeightSettler } from './frame-height-settler';
import { measureMailFrame } from './measure-mail-frame';

const INITIAL_HEIGHT = 160;

export function useFrameHeight(ref: RefObject<HTMLIFrameElement | null>, minZoom?: number) {
  const [height, setHeight] = useState(INITIAL_HEIGHT);
  const observer = useRef<ResizeObserver | null>(null);

  useEffect(
    () => () => {
      observer.current?.disconnect();
    },
    [],
  );

  const onLoad = useCallback(() => {
    const frame = ref.current;
    const document = frame?.contentDocument;
    observer.current?.disconnect();
    observer.current = null;
    if (frame === null || document === null || document === undefined) {
      return;
    }
    const settle = createFrameHeightSettler();
    const measure = () => {
      setHeight(settle(frame.clientWidth, measureMailFrame(frame, document, minZoom)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    observer.current = new ResizeObserver(measure);
    observer.current.observe(document.body);
    observer.current.observe(frame);
  }, [ref, minZoom]);

  return { height, onLoad };
}
