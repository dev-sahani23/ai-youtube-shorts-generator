import { Router, Request, Response, NextFunction } from "express";
import bcrypt from "bcrypt";
import { prisma, AuthRegisterRequestSchema, AuthLoginRequestSchema } from "@youtube-short/shared";
import { validate } from "../middleware/validate";
import { ConflictError, UnauthorizedError } from "../lib/errors";
import { authMiddleware } from "../middleware/auth";

const router = Router();

// POST /api/auth/register
router.post(
  "/register",
  validate({ body: AuthRegisterRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;

      const existingUser = await prisma.user.findUnique({
        where: { email },
      });

      if (existingUser) {
        throw new ConflictError("An account with this email already exists");
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
        },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });

      // Automatically log in
      req.session.userId = user.id;

      return res.status(201).json({
        message: "User registered successfully",
        user,
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/auth/login
router.post(
  "/login",
  validate({ body: AuthLoginRequestSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;

      const user = await prisma.user.findUnique({
        where: { email },
      });

      if (!user) {
        throw new UnauthorizedError("Invalid email or password");
      }

      const isValidPassword = await bcrypt.compare(password, user.passwordHash);
      if (!isValidPassword) {
        throw new UnauthorizedError("Invalid email or password");
      }

      req.session.userId = user.id;

      return res.status(200).json({
        message: "Logged in successfully",
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/auth/logout
router.post("/logout", (req: Request, res: Response) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: { message: "Failed to logout" } });
    }
    res.clearCookie("connect.sid");
    return res.status(200).json({ message: "Logged out successfully" });
  });
});

// GET /api/auth/me
router.get("/me", authMiddleware, (req: Request, res: Response) => {
  const user = req.user!;
  return res.status(200).json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    },
  });
});

export default router;
