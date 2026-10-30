import fs from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { config } from "../config/index.js";

export interface StorageService {
  putObject(relativeKey: string, data: Buffer | string): Promise<string>;
  getObject(relativeKey: string): Promise<Buffer>;
  getObjectStream(relativeKey: string): Promise<Readable>;
  deleteObject(relativeKey: string): Promise<void>;
  getAbsolutePath(relativeKey: string): string;
  exists(relativeKey: string): Promise<boolean>;
}

export class LocalDiskStorage implements StorageService {
  private baseDir: string;

  constructor(baseDir = config.MEDIA_ROOT || "./storage") {
    if (path.isAbsolute(baseDir)) {
      this.baseDir = path.resolve(baseDir);
    } else {
      const rootDir = path.resolve(process.cwd(), "..", "..");
      const rootStorage = path.resolve(rootDir, baseDir);
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const fsSync = require("fs");
        if (fsSync.existsSync(path.join(rootDir, "package.json"))) {
          this.baseDir = rootStorage;
        } else {
          this.baseDir = path.resolve(baseDir);
        }
      } catch {
        this.baseDir = path.resolve(baseDir);
      }
    }
  }

  public getAbsolutePath(relativeKey: string): string {
    const normalized = path.normalize(relativeKey).replace(/^(\.\.(\/|\\|$))+/, "");
    return path.join(this.baseDir, normalized);
  }

  public async putObject(relativeKey: string, data: Buffer | string): Promise<string> {
    const filePath = this.getAbsolutePath(relativeKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, data);
    return filePath;
  }

  public async getObject(relativeKey: string): Promise<Buffer> {
    const filePath = this.getAbsolutePath(relativeKey);
    return await fs.readFile(filePath);
  }

  public async getObjectStream(relativeKey: string): Promise<Readable> {
    const filePath = this.getAbsolutePath(relativeKey);
    const { createReadStream } = await import("fs");
    return createReadStream(filePath);
  }

  public async deleteObject(relativeKey: string): Promise<void> {
    const filePath = this.getAbsolutePath(relativeKey);
    try {
      await fs.unlink(filePath);
    } catch (e: unknown) {
      if ((e as { code?: string })?.code !== "ENOENT") throw e;
    }
  }

  public async exists(relativeKey: string): Promise<boolean> {
    const filePath = this.getAbsolutePath(relativeKey);
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }
}

export const storage = new LocalDiskStorage();

