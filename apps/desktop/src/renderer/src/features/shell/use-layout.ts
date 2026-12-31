import { useEffect, useState } from 'react';
import { useUiStore } from '../../state/ui-store';
import { type LayoutModel, layoutOf } from './layout-model';

const useViewportWidth = (): number => {
  const [width, setWidth] = useState(window.innerWidth);
  useEffect(() => {
    const onResize = () => {
      setWidth(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return width;
};

export const useLayout = (): LayoutModel => {
  const viewport = useViewportWidth();
  return layoutOf(viewport, useUiStore());
};
