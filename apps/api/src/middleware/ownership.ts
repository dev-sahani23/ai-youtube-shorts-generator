import { prisma, SourceVideo, GeneratedShort, YouTubeAccount } from "@youtube-short/shared";
import { ForbiddenError, NotFoundError } from "../lib/errors";

export async function assertSourceVideoOwnership(
  sourceVideoId: string,
  userId: string
): Promise<SourceVideo> {
  const video = await prisma.sourceVideo.findUnique({
    where: { id: sourceVideoId },
  });

  if (!video) {
    throw new NotFoundError(`SourceVideo with ID ${sourceVideoId} not found`);
  }

  if (video.userId !== userId) {
    throw new ForbiddenError("You do not have permission to access this video");
  }

  return video;
}

export async function assertShortOwnership(
  shortId: string,
  userId: string
): Promise<GeneratedShort & { sourceVideo: SourceVideo }> {
  const short = await prisma.generatedShort.findUnique({
    where: { id: shortId },
    include: { sourceVideo: true },
  });

  if (!short) {
    throw new NotFoundError(`GeneratedShort with ID ${shortId} not found`);
  }

  if (short.sourceVideo.userId !== userId) {
    throw new ForbiddenError("You do not have permission to access this Short");
  }

  return short;
}

export async function assertYouTubeAccountOwnership(
  accountId: string,
  userId: string
): Promise<YouTubeAccount> {
  const account = await prisma.youTubeAccount.findUnique({
    where: { id: accountId },
  });

  if (!account) {
    throw new NotFoundError(`youTubeAccount with ID ${accountId} not found`);
  }

  if (account.userId !== userId) {
    throw new ForbiddenError("You do not have permission to access this YouTube account");
  }

  return account;
}
