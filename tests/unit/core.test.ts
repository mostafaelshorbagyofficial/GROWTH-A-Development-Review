import { describe, expect, it } from "vitest";
import { validateUploadFile } from "@/lib/constants";
import { translateDbError } from "@/lib/errors";
import {
  formatBytes,
  getCairoDateString,
  sanitizeFileName,
} from "@/lib/utils";
import { isSupabaseConfigured } from "@/lib/env";

describe("file upload validation & storage boundaries", () => {
  it("rejects empty files", () => {
    expect(
      validateUploadFile("profile-images", { size: 0, type: "image/png" }),
    ).toContain("فارغ");
  });

  it("enforces bucket file size limits", () => {
    expect(
      validateUploadFile("profile-images", {
        size: 6 * 1024 * 1024,
        type: "image/png",
      }),
    ).toContain("5 ميجابايت");

    expect(
      validateUploadFile("task-deliverables", {
        size: 15 * 1024 * 1024,
        type: "application/pdf",
      }),
    ).toBeNull();
  });

  it("rejects executable or disallowed MIME types", () => {
    expect(
      validateUploadFile("task-attachments", {
        size: 1024,
        type: "application/x-msdownload",
      }),
    ).toContain("غير مدعوم");

    expect(
      validateUploadFile("profile-images", {
        size: 1024,
        type: "application/pdf",
      }),
    ).toContain("غير مدعوم");
  });
});

describe("Cairo timezone & formatting helpers", () => {
  it("produces YYYY-MM-DD in Africa/Cairo timezone", () => {
    // 23:30 UTC on Dec 7 is 01:30 Dec 8 in Africa/Cairo (+02:00)
    const utcLateNight = new Date("2026-12-07T23:30:00Z");
    expect(getCairoDateString(utcLateNight)).toBe("2026-12-08");
  });

  it("sanitizes unsafe filenames while keeping Arabic and safe chars", () => {
    expect(sanitizeFileName("../../evil<script>.pdf")).not.toContain("/");
    expect(sanitizeFileName("تقرير اليوم.pdf")).toContain("تقرير");
  });

  it("formats byte sizes in Arabic", () => {
    expect(formatBytes(0)).toBe("0 بايت");
    expect(formatBytes(2048)).toContain("ك.ب");
  });
});

describe("error translation & env guard", () => {
  it("translates PostgreSQL RLS and auth errors into clean Arabic", () => {
    expect(
      translateDbError('new row violates row-level security policy for table "tasks"'),
    ).toContain("الصلاحية");
    expect(translateDbError("Invalid login credentials")).toContain(
      "كلمة المرور",
    );
  });

  it("detects unconfigured placeholder Supabase env", () => {
    const prev = process.env.NEXT_PUBLIC_SUPABASE_URL;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://YOUR-PROJECT-REF.supabase.co";
    expect(isSupabaseConfigured()).toBe(false);
    process.env.NEXT_PUBLIC_SUPABASE_URL = prev;
  });
});
