import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import type { TraderBrief } from "../types.js";

export class ReportStore {
  constructor(private readonly filePath: string) {}

  async list(): Promise<TraderBrief[]> {
    try {
      const contents = await readFile(this.filePath, "utf8");
      return JSON.parse(contents) as TraderBrief[];
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") {
        return [];
      }

      throw error;
    }
  }

  async add(report: TraderBrief): Promise<void> {
    const reports = await this.list();
    const nextReports = [
      report,
      ...reports.filter((existingReport) => existingReport.id !== report.id),
    ].slice(0, 100);

    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, `${JSON.stringify(nextReports, null, 2)}\n`, "utf8");
  }
}
