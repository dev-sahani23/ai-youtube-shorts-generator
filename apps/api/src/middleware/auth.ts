import { Request, Response, NextFunction } from "express";
import { prisma, User } from "@youtube-short/shared";
import { UnauthorizedError } from "../lib/errors";

declare module "express-session" {
  interface SessionData {
    userId?: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export async function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      return next(new UnauthorizedError("Authentication required. Please log in."));
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      // Invalidate invalid session
      req.session.destroy(() => {});
      return next(new UnauthorizedError("User account no longer exists."));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
