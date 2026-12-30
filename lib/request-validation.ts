import { z } from "zod";
import { Language, ServiceType } from "../generated/prisma/enums.ts";

const indiaDateParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayInIndia(now = new Date()): string {
  const parts = Object.fromEntries(
    indiaDateParts.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const phoneSchema = z
  .string()
  .trim()
  .min(10, "Enter a 10-digit Indian mobile number")
  .max(20, "Phone number is too long")
  .transform((value) => value.replace(/[\s-]/g, ""))
  .pipe(
    z
      .string()
      .regex(/^(?:\+91|0)?[6-9]\d{9}$/, "Enter a valid Indian mobile number")
      .transform((value) => value.replace(/^(?:\+91|0)/, "")),
  );

export const publicRequestSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(2, "Enter your name")
    .max(100, "Name is too long"),
  phone: phoneSchema,
  serviceType: z.enum(ServiceType, { error: "Choose a service" }),
  city: z
    .string()
    .trim()
    .min(2, "Enter your city")
    .max(100, "City is too long"),
  area: z
    .string()
    .trim()
    .min(2, "Enter your area")
    .max(150, "Area is too long"),
  preferredDate: z.iso
    .date({ error: "Choose a valid date" })
    .refine(
      (value) => value >= todayInIndia(),
      "Choose today or a future date",
    ),
  language: z.enum(Language, { error: "Choose a language" }),
  notes: z
    .string()
    .trim()
    .max(1000, "Notes must be 1,000 characters or fewer")
    .optional(),
});

export type PublicRequestInput = z.input<typeof publicRequestSchema>;
export type PublicRequestData = z.output<typeof publicRequestSchema>;
