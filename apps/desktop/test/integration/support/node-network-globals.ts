import './node-abort-globals';
import { URL as NodeUrl, URLSearchParams as NodeSearchParams } from 'node:url';

Object.assign(globalThis, { URL: NodeUrl, URLSearchParams: NodeSearchParams });
