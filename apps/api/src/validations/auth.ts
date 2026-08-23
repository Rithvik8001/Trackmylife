import { z } from "zod";

// bcrypt silently truncates past 72 bytes, so two long passwords sharing a
// 72-byte prefix would hash identically.
const MAX_PASSWORD_BYTES = 72;

const withinPasswordByteLimit = (value: string) =>
  new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES;

const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "support",
  "security",
  "help",
  "api",
  "null",
  "undefined",
]);

const email = z.email().toLowerCase().trim().max(254);

export const signupSchema = z
  .object({
    userName: z
      .string()
      .trim()
      .min(3, `Cannot be lower than 3 letters`)
      .max(12, `Cannot exceed 12 characters`)
      .regex(/^[a-zA-Z0-9_]+$/, {
        message: "Only letters, numbers and underscores are allowed",
      })
      .refine((value) => !RESERVED_USERNAMES.has(value.toLowerCase()), {
        message: "This username is reserved",
      }),
    email,
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .refine(withinPasswordByteLimit, {
        message: `Password cannot exceed ${MAX_PASSWORD_BYTES} bytes`,
      })
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
        {
          message:
            "Password must include uppercase, lowercase, number, and special character",
        },
      ),
  })
  .strict()
  .refine(
    ({ password, userName, email }) =>
      !password.toLowerCase().includes(userName.toLowerCase()) &&
      !password.toLowerCase().includes(email.split("@")[0]!.toLowerCase()),
    { path: ["password"], message: "Password cannot contain your name or email" },
  );

export type Signup = z.infer<typeof signupSchema>;

// Deliberately does not re-apply the signup complexity rules: that would lock
// out accounts made under an older policy, and a "doesn't meet requirements"
// reply tells an attacker their guess was malformed rather than merely wrong.
export const loginSchema = z
  .object({
    email,
    password: z
      .string()
      .min(1, "Password is required")
      .refine(withinPasswordByteLimit, {
        message: `Password cannot exceed ${MAX_PASSWORD_BYTES} bytes`,
      }),
  })
  .strict();

export type Login = z.infer<typeof loginSchema>;
