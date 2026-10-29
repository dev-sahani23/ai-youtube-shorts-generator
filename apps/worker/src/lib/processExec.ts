import { execFile, type ExecFileOptions } from "child_process";
import { logger } from "./logger.js";

export interface ProcessExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

export interface ProcessExecOptions {
  timeoutMs?: number;
  maxBufferBytes?: number;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

/**
 * Safely executes a binary via child_process.execFile with argument array.
 * NEVER invokes a shell (shell: false) to prevent command injection.
 */
export async function executeProcess(
  binaryPath: string,
  args: string[],
  options: ProcessExecOptions = {}
): Promise<ProcessExecResult> {
  const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
  const maxBufferBytes = options.maxBufferBytes ?? 50 * 1024 * 1024;

  const execOptions: ExecFileOptions = {
    shell: false,
    timeout: timeoutMs,
    maxBuffer: maxBufferBytes,
    ...(options.cwd ? { cwd: options.cwd } : {}),
    env: { ...process.env, ...options.env },
  };

  logger.debug({ binaryPath, argsCount: args.length }, "Executing external process");

  return new Promise((resolve, reject) => {
    execFile(binaryPath, args, execOptions, (error, stdout, stderr) => {
      const stdoutStr = stdout ? stdout.toString() : "";
      const stderrStr = stderr ? stderr.toString() : "";

      if (error) {
        logger.error(
          {
            binaryPath,
            args: args.slice(0, 10),
            errorCode: error.code,
            errorMessage: error.message,
            stderr: stderrStr.slice(-500),
          },
          "Process execution failed"
        );
        return reject(
          new Error(
            `Process execution failed: ${error.message}. Stderr: ${stderrStr.slice(-1000)}`
          )
        );
      }

      resolve({
        stdout: stdoutStr,
        stderr: stderrStr,
        code: 0,
      });
    });
  });
}
