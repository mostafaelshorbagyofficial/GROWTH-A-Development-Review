"use client";

import * as React from "react";
import { Upload, Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  STORAGE_LIMITS,
  validateUploadFile,
  type StorageBucketName,
} from "@/lib/constants";
import { formatBytes, sanitizeFileName } from "@/lib/utils";
import { getSignedDownloadUrlAction } from "@/lib/actions/projects";
import { Button } from "@/components/ui/button";

export function FileUploadButton({
  bucket,
  pathPrefix,
  label = "رفع ملف",
  onUploaded,
}: {
  bucket: StorageBucketName;
  pathPrefix: string;
  label?: string;
  onUploaded: (meta: {
    storage_path: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
  }) => Promise<void> | void;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = React.useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const err = validateUploadFile(bucket, file);
    if (err) {
      toast.error(err);
      return;
    }

    setUploading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const safeName = sanitizeFileName(file.name);
      const uniquePath = `${pathPrefix.replace(/\/$/, "")}/${Date.now()}_${safeName}`;

      const { error } = await supabase.storage
        .from(bucket)
        .upload(uniquePath, file, {
          contentType: file.type || "application/octet-stream",
          upsert: false,
        });

      if (error) {
        toast.error(`تعذر رفع الملف: ${error.message}`);
        return;
      }

      await onUploaded({
        storage_path: uniquePath,
        file_name: file.name,
        mime_type: file.type || "application/octet-stream",
        size_bytes: file.size,
      });
      toast.success("تم رفع الملف بنجاح");
    } catch {
      toast.error("حدث خطأ أثناء رفع الملف");
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={STORAGE_LIMITS[bucket].accept}
        onChange={handleFileChange}
        className="hidden"
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Upload className="h-4 w-4" />
        )}
        <span>{uploading ? "جارٍ الرفع..." : label}</span>
      </Button>
    </>
  );
}

export function PrivateFileRow({
  bucket,
  storagePath,
  fileName,
  sizeBytes,
}: {
  bucket: StorageBucketName;
  storagePath: string;
  fileName: string;
  sizeBytes?: number | null;
}) {
  const [loading, setLoading] = React.useState(false);

  async function handleDownload() {
    setLoading(true);
    try {
      const res = await getSignedDownloadUrlAction(bucket, storagePath);
      if (!res.ok || !res.data?.url) {
        toast.error(res.error ?? "تعذر فتح الملف");
        return;
      }
      window.open(res.data.url, "_blank", "noopener,noreferrer");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E2DDD0] bg-[#FAF8F3] px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <FileText className="h-4 w-4 shrink-0 text-[#0F3E2E]" />
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[#151515]">{fileName}</p>
          {sizeBytes != null && (
            <p className="text-[11px] text-[#575B58]">{formatBytes(sizeBytes)}</p>
          )}
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleDownload}
        disabled={loading}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
        <span>تحميل</span>
      </Button>
    </div>
  );
}
