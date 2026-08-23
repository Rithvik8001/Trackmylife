import { Context } from "hono";

export default function signupController(c: Context) {
  return c.json({ message: "not implemented" }, 501);
}
