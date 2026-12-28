import { PROJECTION_KEY } from '../shared/billing.js';

import { foldEvent } from './projection/fold.js';
import { stateSchema, viewSchema } from './projection/schemas.js';
import { createInitialState } from './projection/state.js';
import { viewState } from './projection/view.js';

/** Projection definition; exported so tests and inspect can refer to it. */
export const billingProjection = {
  key: PROJECTION_KEY,
  stateVersion: 1,
  stateSchema,
  init: createInitialState,
  apply: foldEvent,
  wire: {
    viewSchema,
    view: viewState,
  },
};
