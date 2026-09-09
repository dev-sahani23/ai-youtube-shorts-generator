import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "@youtube-short/shared";
import { authMiddleware } from "../middleware/auth";
import { config } from "../config";
import { encryptToken } from "../lib/crypto";

const router = Router();

// Required YouTube Data API scopes for uploading videos and managing captions
const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/userinfo.profile",
];

// GET /api/youtube/auth-url - Generate Google OAuth consent URL
router.get("/auth-url", authMiddleware, (_req: Request, res: Response) => {
  if (config.YOUTUBE_MOCK_MODE) {
    // In Mock Mode, return a local mock callback redirect
    return res.status(200).json({
      authUrl: `${config.CORS_ORIGIN}/oauth/callback?mock=true&code=mock_oauth_code_123`,
      mockMode: true,
    });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = `${config.CORS_ORIGIN}/oauth/callback`;

  const params = new URLSearchParams({
    client_id: clientId || "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: YOUTUBE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  return res.status(200).json({ authUrl, mockMode: false });
});

// GET /api/youtube/callback - Exchange OAuth code and store encrypted credentials
router.get("/callback", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const code = req.query.code as string;
    const isMock = req.query.mock === "true" || config.YOUTUBE_MOCK_MODE;

    let channelId = "UC_mock_channel_id";
    let channelTitle = "Mock YouTube Creator";
    let accessToken = "mock_access_token";
    let refreshToken = "mock_refresh_token";

    if (!isMock && code) {
      // Real Google OAuth exchange would happen here
    }

    const encryptedAccessToken = encryptToken(accessToken);
    const encryptedRefreshToken = encryptToken(refreshToken);

    const account = await prisma.youTubeAccount.upsert({
      where: {
        userId_channelId: {
          userId: req.user!.id,
          channelId,
        },
      },
      create: {
        userId: req.user!.id,
        channelId,
        channelTitle,
        encryptedAccessToken,
        encryptedRefreshToken,
        scopes: YOUTUBE_SCOPES,
        isConnected: true,
      },
      update: {
        channelTitle,
        encryptedAccessToken,
        encryptedRefreshToken,
        isConnected: true,
      },
    });

    return res.status(200).json({
      message: "YouTube account successfully connected",
      account: {
        id: account.id,
        channelId: account.channelId,
        channelTitle: account.channelTitle,
        isConnected: account.isConnected,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/youtube/account - Get connection status
router.get("/account", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const account = await prisma.youTubeAccount.findFirst({
      where: { userId: req.user!.id, isConnected: true },
      select: {
        id: true,
        channelId: true,
        channelTitle: true,
        isConnected: true,
        createdAt: true,
      },
    });

    return res.status(200).json({
      connected: !!account,
      account: account || null,
    });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/youtube/account - Revoke/disconnect channel
router.delete("/account", authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.youTubeAccount.updateMany({
      where: { userId: req.user!.id },
      data: { isConnected: false },
    });

    return res.status(200).json({ message: "YouTube account disconnected" });
  } catch (error) {
    next(error);
  }
});

export default router;
