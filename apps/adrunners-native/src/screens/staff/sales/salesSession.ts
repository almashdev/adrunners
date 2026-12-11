import { createSalesApi } from './salesApi';
import { staffClient } from '../session';

/** The staff sales API with the staff token. */
export const salesApi = createSalesApi(staffClient);
