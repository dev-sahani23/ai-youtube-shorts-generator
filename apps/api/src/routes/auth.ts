import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcrypt";
import {
  prisma,
  AuthRegisterRequestSchema,
  AuthLoginRequestSchema,
  AuthChangePasswordSchema,
  AuthUpdateProfileSchema,
  ConflictError,
  UnauthorizedError,
  ValidationError,
  type UserDTO,
} from "@youtube-short/shared";
import { validate } from "../middleware/validate.js";
import { authMiddleware } from "../middleware/auth.js";
import { authLimiter } from "../middleware/rateLimit.js";

const router = Router();

// POST /api/auth/register
router.post(
  "/register",
  authLimiter,
  validate({ body: AuthRegisterRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password } = req.body as { email: string; password: string };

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
          updatedAt: true,
        },
      });

      req.session.regenerate((err) => {
        if (err) {
          next(err);
          return;
        }
        req.session.userId = user.id;
        req.session.save((saveErr) => {
          if (saveErr) {
            console.error("Session save error:", saveErr);
            next(saveErr);
            return;
          }
          res.status(201).json({
            message: "User registered successfully",
            user: user as UserDTO,
          });
        });
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/auth/login
router.post(
  "/login",
  authLimiter,
  validate({ body: AuthLoginRequestSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password } = req.body as { email: string; password: string };

      const user = await prisma.user.findUnique({
        where: { email },
      });

      if (!user) {
        throw new UnauthorizedError("Invalid email or password");
      }

      const validPassword = await bcrypt.compare(password, user.passwordHash);
      if (!validPassword) {
        throw new UnauthorizedError("Invalid email or password");
      }

      req.session.regenerate((err) => {
        if (err) {
          next(err);
          return;
        }
        req.session.userId = user.id;
        req.session.save((saveErr) => {
          if (saveErr) {
            console.error("Session save error:", saveErr);
            next(saveErr);
            return;
          }
          const userDto: UserDTO = {
            id: user.id,
            email: user.email,
            role: user.role,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
          };

          res.status(200).json({
            message: "Logged in successfully",
            user: userDto,
          });
        });
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/auth/logout
router.post("/logout", (req: Request, res: Response, next: NextFunction): void => {
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie("connect.sid");
    res.status(200).json({ message: "Logged out successfully" });
  });
});

// GET /api/auth/me
router.get("/me", authMiddleware, (req: Request, res: Response): void => {
  res.status(200).json({ user: req.user });
});

// PATCH /api/auth/me
router.patch(
  "/me",
  authMiddleware,
  validate({ body: AuthUpdateProfileSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email } = req.body as { email?: string };

      if (email && email !== req.user?.email) {
        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
          throw new ConflictError("Email is already taken by another account");
        }
      }

      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: {
          ...(email ? { email } : {}),
        },
        select: {
          id: true,
          email: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      res.status(200).json({
        message: "Profile updated successfully",
        user: updated as UserDTO,
      });
    } catch (error: unknown) {
      next(error);
    }
  }
);

// POST /api/auth/change-password
router.post(
  "/change-password",
  authMiddleware,
  authLimiter,
  validate({ body: AuthChangePasswordSchema }),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { currentPassword, newPassword } = req.body as {
        currentPassword: string;
        newPassword: string;
      };

      const user = await prisma.user.findUnique({
        where: { id: req.user!.id },
      });

      if (!user) {
        throw new UnauthorizedError("User not found");
      }

      const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isValid) {
        throw new ValidationError("Current password does not match");
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      });

      res.status(200).json({ message: "Password changed successfully" });
    } catch (error: unknown) {
      next(error);
    }
  }
);

export default router;
