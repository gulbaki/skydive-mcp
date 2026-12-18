import { constants } from "node:fs";
import { link, lstat, mkdir, open, readdir, rename, rmdir, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

export const phaseSchema = z.enum(["preparing", "waiting_for_user", "submitted_unknown", "delivery_unknown", "stop_requested"]);
const metadataSchema = z.object({
  version: z.literal(1), task_id: z.uuid(), created_at: z.iso.datetime(), phase: phaseSchema
}).strict();
export type TaskMetadata = z.infer<typeof metadataSchema>;
export interface Reservation { reserved: boolean; metadata?: TaskMetadata; corrupt?: boolean }

export class StateError extends Error {
  constructor(public reason: string) { super(reason); }
}
const errno = (error: unknown) => (error as NodeJS.ErrnoException).code;
const ownerSchema = z.object({ pid: z.number().int().positive(), token: z.uuid() }).strict();

function normalizeDirectory(value: string): string {
  if (!isAbsolute(value)) throw new StateError("state_directory_not_absolute");
  if (value.includes("\0") || value.split("/").some(part => part === "." || part === ".."))
    throw new StateError("state_directory_unsafe");
  // lstat("symlink/") follows the link. Match the native helper before checking it.
  return value.replace(/\/+$/, "") || "/";
}

export function stateDirectory(env = process.env): string {
  return normalizeDirectory(env.SKYDIVE_STATE_DIR ?? join(homedir(), "Library", "Application Support", "skydive-mcp"));
}

/** Locks never expire: elapsed time is not evidence that a desktop task has finished. */
export class StateStore {
  readonly directory: string;
  readonly taskPath: string;
  private gatePath: string;
  private recoveryPath: string;
  constructor(directory: string, readonly legacyPath: string) {
    this.directory = normalizeDirectory(directory);
    this.taskPath = join(this.directory, "task-active");
    this.gatePath = join(this.directory, "operation-active");
    this.recoveryPath = join(this.directory, "operation-recovery");
  }

  async init(): Promise<void> {
    if (!isAbsolute(this.directory)) throw new StateError("state_directory_not_absolute");
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    await this.privateDirectory(this.directory);
  }

  private async privateDirectory(path: string): Promise<void> {
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink() ||
        (process.getuid && info.uid !== process.getuid()) || (info.mode & 0o077) !== 0)
      throw new StateError("state_directory_unsafe");
  }

  private async readJson(path: string): Promise<unknown> {
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    try {
      const info = await file.stat();
      if (!info.isFile() || info.size > 4096 || (process.getuid && info.uid !== process.getuid()) || (info.mode & 0o077) !== 0)
        throw new StateError("state_file_unsafe");
      return JSON.parse(await file.readFile("utf8"));
    } finally { await file.close(); }
  }

  private async writeNew(path: string, value: unknown): Promise<void> {
    const file = await open(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
    try { await file.writeFile(JSON.stringify(value) + "\n"); await file.sync(); }
    finally { await file.close(); }
  }

  async legacyReserved(): Promise<boolean> {
    try { await lstat(this.legacyPath); return true; }
    catch (error) { if (errno(error) === "ENOENT") return false; throw error; }
  }

  async reservation(): Promise<Reservation> {
    try { await this.privateDirectory(this.taskPath); }
    catch (error) {
      if (errno(error) === "ENOENT") return { reserved: false };
      return { reserved: true, corrupt: true };
    }
    try { return { reserved: true, metadata: metadataSchema.parse(await this.readJson(join(this.taskPath, "task.json"))) }; }
    catch { return { reserved: true, corrupt: true }; }
  }

  async createReservation(): Promise<TaskMetadata> {
    try { await mkdir(this.taskPath, { mode: 0o700 }); }
    catch (error) { if (errno(error) === "EEXIST") throw new StateError("reserved"); throw error; }
    const metadata: TaskMetadata = { version: 1, task_id: randomUUID(), created_at: new Date().toISOString(), phase: "preparing" };
    await this.writeNew(join(this.taskPath, "task.json"), metadata);
    return metadata;
  }

  async requireTask(taskId: string): Promise<TaskMetadata> {
    const state = await this.reservation();
    if (!state.reserved) throw new StateError("no_reservation");
    if (!state.metadata) throw new StateError("reservation_corrupt");
    if (state.metadata.task_id !== taskId) throw new StateError("task_id_mismatch");
    return state.metadata;
  }

  async phase(taskId: string, phase: TaskMetadata["phase"]): Promise<void> {
    const current = await this.requireTask(taskId);
    const temporary = join(this.taskPath, "task-" + randomUUID() + ".tmp");
    await this.writeNew(temporary, { ...current, phase });
    await rename(temporary, join(this.taskPath, "task.json"));
  }

  async release(taskId: string): Promise<void> {
    await this.requireTask(taskId);
    const files = await readdir(this.taskPath);
    if (files.length !== 1 || files[0] !== "task.json") throw new StateError("reservation_corrupt");
    await unlink(join(this.taskPath, "task.json"));
    await rmdir(this.taskPath);
  }

  async releaseCorrupt(): Promise<void> {
    const state = await this.reservation();
    if (!state.reserved) throw new StateError("no_reservation");
    if (state.metadata) throw new StateError("task_id_required");
    await this.privateDirectory(this.taskPath);
    const files = await readdir(this.taskPath);
    if (files.some(name => name !== "task.json")) throw new StateError("reservation_unrecognized_files");
    if (files.includes("task.json")) {
      const info = await lstat(join(this.taskPath, "task.json"));
      if (!info.isFile() || info.isSymbolicLink() || (process.getuid && info.uid !== process.getuid()))
        throw new StateError("state_file_unsafe");
      await unlink(join(this.taskPath, "task.json"));
    }
    await rmdir(this.taskPath);
  }

  async releaseLegacy(): Promise<void> {
    if ((await this.reservation()).reserved) throw new StateError("reserved");
    await this.privateDirectory(this.legacyPath);
    if ((await readdir(this.legacyPath)).length) throw new StateError("legacy_reservation_not_empty");
    await rmdir(this.legacyPath);
  }

  private async exists(path: string): Promise<boolean> {
    try { await lstat(path); return true; }
    catch (error) { if (errno(error) === "ENOENT") return false; throw error; }
  }

  async operationBusy(): Promise<boolean> { return this.exists(this.gatePath); }

  private async claimGate(path: string, busyReason: string): Promise<string> {
    const token = randomUUID();
    const temporary = join(this.directory, ".gate-" + token + ".tmp");
    try {
      await this.writeNew(temporary, { pid: process.pid, token });
      // Link a complete owner record atomically: a crash cannot leave an ownerless gate.
      await link(temporary, path);
      return token;
    } catch (error) {
      if (errno(error) === "EEXIST") throw new StateError(busyReason);
      throw error;
    } finally {
      try { await unlink(temporary); } catch (error) { if (errno(error) !== "ENOENT") throw error; }
    }
  }

  private async removeGate(path: string, token: string): Promise<void> {
    const owner = ownerSchema.parse(await this.readJson(path));
    if (owner.token !== token) throw new StateError("operation_owner_changed");
    await unlink(path);
  }

  async mutate<T>(operation: () => Promise<T>): Promise<T> {
    if (await this.exists(this.recoveryPath)) throw new StateError("recovery_in_progress");
    const token = await this.claimGate(this.gatePath, "operation_busy");
    try {
      if (await this.exists(this.recoveryPath)) throw new StateError("recovery_in_progress");
      return await operation();
    } finally { await this.removeGate(this.gatePath, token); }
  }

  /** Explicit local recovery. A second repair cannot race removal of an old gate. */
  async recoverOperation(verifyIdle: () => Promise<void>): Promise<void> {
    const token = await this.claimGate(this.recoveryPath, "recovery_in_progress");
    try {
      const owner = ownerSchema.parse(await this.readJson(this.gatePath));
      try { process.kill(owner.pid, 0); throw new StateError("operation_owner_alive"); }
      catch (error) { if (errno(error) !== "ESRCH") throw error; }
      await verifyIdle();
      await this.removeGate(this.gatePath, owner.token);
    } finally { await this.removeGate(this.recoveryPath, token); }
  }
}
