import { Router, type Request, type Response, type NextFunction } from "express";
import fs from "fs";
import path from "path";
import { ForbiddenError, NotFoundError } from "@youtube-short/shared";
import { authMiddleware } from "../middleware/auth.js";
import { assertShortOwnership, assertSourceVideoOwnership } from "../middleware/ownership.js";
import { config } from "../config/index.js";

const router = Router();

function getBaseStorageDir(): string {
  if (path.isAbsolute(config.MEDIA_ROOT)) {
    return path.resolve(config.MEDIA_ROOT);
  }
  const rootDir = path.resolve(process.cwd(), "..", "..", config.MEDIA_ROOT);
  if (fs.existsSync(rootDir)) {
    return rootDir;
  }
  const localDir = path.resolve(process.cwd(), config.MEDIA_ROOT);
  if (fs.existsSync(localDir)) {
    return localDir;
  }
  return localDir;
}

function safeResolveMediaPath(filePath: string): string {
  const baseDir = getBaseStorageDir();
  const cleanRelative = filePath
    .replace(/^(\.\/)?storage[\\/]/, "")
    .replace(/^(\.\/)?apps[\\/]api[\\/]storage[\\/]/, "");

  const resolved = path.resolve(baseDir, cleanRelative);

  if (!resolved.startsWith(baseDir)) {
    throw new ForbiddenError("Path traversal violation");
  }

  return resolved;
}

function streamFileWithRange(filePath: string, req: Request, res: Response, contentType = "video/mp4"): void {
  if (!fs.existsSync(filePath)) {
    throw new NotFoundError("Media file not found on disk");
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0] ?? "0", 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader("Content-Range", `bytes */${fileSize}`).end();
      return;
    }

    const chunksize = end - start + 1;
    const fileStream = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${fileSize}`,
      "Accept-Ranges": "bytes",
      "Content-Length": chunksize,
      "Content-Type": contentType,
    });

    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      "Content-Length": fileSize,
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
    });

    fs.createReadStream(filePath).pipe(res);
  }
}

// GET /api/media/shorts/:id/preview
router.get("/shorts/:id/preview", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const short = await assertShortOwnership(req.params.id as string, req.user!.id);
    const mediaPath = short.storagePath ?? `./storage/shorts/${short.id}.mp4`;
    const resolved = safeResolveMediaPath(mediaPath);

    streamFileWithRange(resolved, req, res, "video/mp4");
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/media/source/:id/stream
router.get("/source/:id/stream", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const video = await assertSourceVideoOwnership(req.params.id as string, req.user!.id);
    const mediaPath = video.storagePath ?? `./storage/source/${video.youtubeVideoId}.mp4`;
    const resolved = safeResolveMediaPath(mediaPath);

    streamFileWithRange(resolved, req, res, "video/mp4");
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/media/shorts/:id/thumbnail
router.get("/shorts/:id/thumbnail", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const short = await assertShortOwnership(req.params.id as string, req.user!.id);
    const thumbPath = short.thumbnailPath ?? `./storage/shorts/${short.id}-thumb.jpg`;
    const resolved = safeResolveMediaPath(thumbPath);

    if (!fs.existsSync(resolved)) {
      throw new NotFoundError("Thumbnail not found on disk");
    }

    res.setHeader("Content-Type", "image/jpeg");
    fs.createReadStream(resolved).pipe(res);
  } catch (error: unknown) {
    next(error);
  }
});

export default router;
