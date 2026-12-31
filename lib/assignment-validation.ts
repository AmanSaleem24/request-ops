import { z } from "zod";

// PostgreSQL UUID columns accept UUID text regardless of version or variant.
export const databaseUuid = z.string().regex(
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  "Enter a valid UUID.",
);

export const assignmentBody = z.strictObject({ providerId: databaseUuid });
