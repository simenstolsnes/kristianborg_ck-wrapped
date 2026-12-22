import type { Side } from '../ramme.ts';
import { aapning } from './aapning.ts';
import { lister } from './lister.ts';
import { vaer } from './vaer.ts';
import { kudos } from './kudos.ts';
import { varmekart } from './varmekart.ts';
import { samlet } from './samlet.ts';
export const sider: Side[] = [...aapning, ...varmekart, ...lister, ...vaer, ...kudos, ...samlet];
