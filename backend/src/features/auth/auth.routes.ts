import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { authRateLimiter } from "../../middleware/rate-limiter.js";
import { validateBody } from "../../middleware/validate.js";
import {
  handleGetRoles,
  handleLogin,
  handleLogout,
  handleMe,
  handleRegister,
} from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";
import { loginSchema, registerSchema } from "./auth.validation.js";

export const authRouter = Router();

authRouter.post(
  "/register",
  authRateLimiter,
  validateBody(registerSchema),
  asyncHandler(handleRegister),
);

authRouter.post(
  "/login",
  authRateLimiter,
  validateBody(loginSchema),
  asyncHandler(handleLogin),
);

authRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(handleLogout),
);

authRouter.get(
  "/me",
  requireAuth,
  handleMe,
);

authRouter.get(
  "/roles",
  requireAuth,
  asyncHandler(handleGetRoles),
);
