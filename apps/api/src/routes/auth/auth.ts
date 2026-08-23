import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import bcrypt from "bcrypt";
import { eq, or } from "drizzle-orm";
import { db } from "../../database/config/connection";
import { usersTable } from "../../database/models/schema";
import { signupSchema } from "../../validations/auth";
import ApiError from "../../utils/api-error";
import ApiResponse from "../../utils/api-response";
import { SALT_ROUNDS } from "../../utils/env";

const authRouter = new Hono();

authRouter.post(
  "/signup",
  zValidator("json", signupSchema, (result) => {
    if (!result.success) {
      throw new ApiError(
        400,
        "Validation failed",
        result.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      );
    }
  }),
  async (c) => {
    const { userName, email, password } = c.req.valid("json");

    const existing = await db
      .select({ userName: usersTable.userName, email: usersTable.email })
      .from(usersTable)
      .where(or(eq(usersTable.userName, userName), eq(usersTable.email, email)))
      .limit(1);

    if (existing.length > 0) {
      const isEmailConflict = existing[0].email === email;
      throw new ApiError(409, "Signup failed", [
        {
          path: isEmailConflict ? "email" : "userName",
          message: isEmailConflict
            ? "Email is already registered"
            : "Username is already taken",
        },
      ]);
    }

    const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

    let newUser;
    try {
      [newUser] = await db
        .insert(usersTable)
        .values({ userName, email, password: hashedPassword })
        .returning({
          userId: usersTable.userId,
          userName: usersTable.userName,
          email: usersTable.email,
          createdAt: usersTable.createdAt,
        });
    } catch (err) {
      // Race guard: two concurrent signups can both pass the pre-check above
      // and hit the DB's unique constraint at insert time instead.
      const message = err instanceof Error ? err.message : "";
      if (message.includes("UNIQUE constraint failed")) {
        const isEmailConflict = message.includes("users.email");
        throw new ApiError(409, "Signup failed", [
          {
            path: isEmailConflict ? "email" : "userName",
            message: isEmailConflict
              ? "Email is already registered"
              : "Username is already taken",
          },
        ]);
      }
      throw err;
    }

    return c.json(
      new ApiResponse(201, true, "Account created successfully", {
        user: newUser,
      }),
      201,
    );
  },
);

export default authRouter;
