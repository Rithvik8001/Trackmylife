import { Hono } from "hono";
import signupController from "../../controllers/auth/signup-controller";

const authRouter = new Hono();

authRouter.post(`/signup`, signupController);

export default authRouter;
