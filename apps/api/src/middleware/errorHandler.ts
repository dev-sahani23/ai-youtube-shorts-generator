import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "@youtube-short/shared";
import { logger } from "../lib/logger.js";
import { config } from "../config/index.js";

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): Response {
  // 1. Known AppError instances
  if (err instanceof AppError) {
    logger.warn({
      code: err.code,
      message: err.message,
      statusCode: err.statusCode,
      path: req.path,
      method: req.method,
      details: err.details,
    });

    return res.status(err.statusCode).json(err.toEnvelope());
  }

  // 2. Direct ZodError
  if (err instanceof ZodError) {
    const issues = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: { issues },
      },
    });
  }

  // 3. Prisma Known Request Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case "P2002": {
        const target = (err.meta?.target as string[]) ?? [];
        return res.status(409).json({
          error: {
            code: "CONFLICT",
            message: `Unique constraint violated on field(s): ${target.join(", ")}`,
            details: { fields: target },
          },
        });
      }
      case "P2025": {
        return res.status(404).json({
          error: {
            code: "NOT_FOUND",
            message: "The requested record was not found or was deleted",
          },
        });
      }
      case "P2003": {
        return res.status(400).json({
          error: {
            code: "VALIDATION_ERROR",
            message: "Foreign key reference does not exist",
            details: err.meta,
          },
        });
      }
    }
  }

  // 4. Unhandled Errors
  const message = err instanceof Error ? err.message : String(err);
  logger.error(
    {
      err,
      path: req.path,
      method: req.method,
      body: req.body,
    },
    "Unhandled Internal Server Error"
  );

  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: config.NODE_ENV === "production" ? "An unexpected error occurred" : message,
    },
  });
}
