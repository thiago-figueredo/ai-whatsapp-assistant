import { z } from "zod";

const PHONE = z
  .string()
  .regex(/^\+?[\d\s()-]*\d[\d\s()-]*$/, "must be phone numbers separated by commas")
  .transform((phone) => phone.replace(/\D/g, ""));

export const ALLOWED_PHONES_SCHEMA = z
  .string()
  .default("")
  .transform((list) => list.split(",").map((phone) => phone.trim()).filter(Boolean))
  .pipe(z.array(PHONE));
