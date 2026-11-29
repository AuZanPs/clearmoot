import { zValidator } from '@hono/zod-validator';
import type { ZodType } from 'zod';

/** zValidator with this API's error shape: 422 `{ error: 'invalid', issues }`. */
export const json = <T extends ZodType>(schema: T) =>
  zValidator('json', schema, (result, c) => {
    if (!result.success) {
      return c.json(
        { error: 'invalid', message: 'Some fields need fixing.', issues: result.error.issues },
        422,
      );
    }
  });
