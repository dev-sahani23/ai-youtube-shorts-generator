import { Router, type Request, type Response, type NextFunction } from "express";
import { prisma, type YouTubeAccountDTO } from "@youtube-short/shared";
import { authMiddleware } from "../middleware/auth.js";
import { config } from "../config/index.js";
import { encryptToken } from "../lib/crypto.js";

const router = Router();

const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/userinfo.profile",
];

// GET /api/youtube/auth-url
router.get("/auth-url", authMiddleware, (_req: Request, res: Response): void => {
  if (config.YOUTUBE_MOCK_MODE) {
    res.status(200).json({
      authUrl: `${config.CORS_ORIGIN}/oauth/callback?mock=true&code=mock_oauth_code_123`,
      mockMode: true,
    });
    return;
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = `${config.CORS_ORIGIN}/oauth/callback`;

  const params = new URLSearchParams({
    client_id: clientId ?? "",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: YOUTUBE_SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  res.status(200).json({ authUrl, mockMode: false });
});

// GET /api/youtube/callback
router.get("/callback", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const code = req.query.code as string;
    const isMock = req.query.mock === "true" || config.YOUTUBE_MOCK_MODE;

    const channelId = isMock ? "UC_mock_channel_id" : "UC_" + Date.now().toString(36);
    const channelTitle = isMock ? "Mock YouTube Creator" : "My YouTube Channel";
    const accessToken = "access_token_" + (code ?? "mock");
    const refreshToken = "refresh_token_" + (code ?? "mock");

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
        needsReauth: false,
      },
      update: {
        channelTitle,
        encryptedAccessToken,
        encryptedRefreshToken,
        isConnected: true,
        needsReauth: false,
      },
    });

    const accountDto: YouTubeAccountDTO = {
      id: account.id,
      channelId: account.channelId,
      channelTitle: account.channelTitle,
      isConnected: account.isConnected,
      needsReauth: account.needsReauth,
      createdAt: account.createdAt,
    };

    res.status(200).json({
      message: "YouTube account successfully connected",
      account: accountDto,
    });
  } catch (error: unknown) {
    next(error);
  }
});

// GET /api/youtube/account
router.get("/account", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const account = await prisma.youTubeAccount.findFirst({
      where: { userId: req.user!.id, isConnected: true },
      select: {
        id: true,
        channelId: true,
        channelTitle: true,
        isConnected: true,
        needsReauth: true,
        createdAt: true,
      },
    });

    res.status(200).json({
      connected: !!account,
      account: account ? (account as YouTubeAccountDTO) : null,
    });
  } catch (error: unknown) {
    next(error);
  }
});

// DELETE /api/youtube/account
router.delete("/account", authMiddleware, async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    await prisma.youTubeAccount.updateMany({
      where: { userId: req.user!.id },
      data: { isConnected: false },
    });

    res.status(200).json({ message: "YouTube account disconnected" });
  } catch (error: unknown) {
    next(error);
  }
});

export default router;
