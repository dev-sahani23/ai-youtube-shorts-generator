import type { UserDTO } from "@youtube-short/shared";

declare module "express-session" {
  interface SessionData {
    userId?: string;
    csrfToken?: string;
  }
}

declare global {
  namespace Express {
    interface Request {
      user?: UserDTO;
      requestId?: string;
    }
  }
}

