import { configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { resetMobile } from './render-mobile';
import { installPointerEvent } from './test-pointer-event';

configure({ asyncUtilTimeout: 5_000 });
installPointerEvent();

afterEach(resetMobile);
