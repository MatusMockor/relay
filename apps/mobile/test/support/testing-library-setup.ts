import { configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { resetMobile } from './render-mobile';

configure({ asyncUtilTimeout: 5_000 });

afterEach(resetMobile);
