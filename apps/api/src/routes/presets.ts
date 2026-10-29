import { Router, type Request, type Response } from "express";
import { SUBTITLE_PRESETS } from "@youtube-short/shared";

const router = Router();

// GET /api/subtitle-presets
router.get("/", (_req: Request, res: Response): void => {
  res.status(200).json({ presets: SUBTITLE_PRESETS });
});

export default router;

