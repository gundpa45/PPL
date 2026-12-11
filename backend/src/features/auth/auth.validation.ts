import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254).toLowerCase(),
  password: z.string().min(1, "Password is required").max(128),
});

export const registerSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(254).toLowerCase(),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .max(128, "Password must be at most 128 characters"),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  employeeCode: z
    .string()
    .trim()
    .regex(/^[A-Z0-9-]{3,32}$/, "Employee code must be 3-32 uppercase alphanumeric/hyphen chars")
    .optional(),
  department: z.string().trim().min(2).max(100).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
