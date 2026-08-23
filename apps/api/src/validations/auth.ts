import { z } from "zod";

export const signupSchema = z
  .object({
    userName: z
      .string()
      .trim()
      .min(3, `Cannot be lower than 3 letters`)
      .max(12, `Cannot exceed 12 characters`),
    email: z.email().toLowerCase().trim(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
        {
          message:
            "Password must include uppercase, lowercase, number, and special character",
        },
      ),
  })
  .strict();

export type Signup = z.infer<typeof signupSchema>;
