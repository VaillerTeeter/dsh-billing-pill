import { PROJECTION_KEY } from '../../shared/billing.js';

import { foldEvent } from './fold.js';
import { stateSchema, viewSchema } from './schemas.js';
import { createInitialState } from './state.js';
import { viewState } from './view.js';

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

export const projectionApi = Object.fromEntries([['billingProjection', billingProjection]]);
