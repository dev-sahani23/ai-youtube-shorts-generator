import type { Request, Response, NextFunction } from "express";
import { prisma, UnauthorizedError, type UserDTO } from "@youtube-short/shared";

export async function authMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.session?.userId;
    if (!userId) {
      next(new UnauthorizedError("Authentication required. Please log in."));
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      req.session.destroy(() => {});
      next(new UnauthorizedError("User account no longer exists."));
      return;
    }

    req.user = user as UserDTO;
    next();
  } catch (error: unknown) {
    next(error);
  }
}
