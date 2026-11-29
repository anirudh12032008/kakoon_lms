import { Router } from "express";
import { requireAdmin, requireAuth } from "../../middleware/auth";
import { validateBody } from "../../middleware/validate";
import { classProgress, myProgress, saveMyProgress } from "./progress.controller";
import { saveProgressSchema } from "./progress.schemas";

export const progressRouter = Router();

// All progress routes require authentication.
progressRouter.use(requireAuth);

progressRouter.get("/me", myProgress);
progressRouter.put("/me", validateBody(saveProgressSchema), saveMyProgress);

// The class view is for the instructor only.
progressRouter.get("/class", requireAdmin, classProgress);
