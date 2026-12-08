export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export function okResult<T = undefined>(data?: T): ActionResult<T> {
  return { ok: true, data };
}

export function errResult<T = undefined>(error: unknown): ActionResult<T> {
  if (typeof error === "string") {
    return { ok: false, error };
  }
  if (error && typeof error === "object" && "message" in error) {
    const msg = String((error as { message?: unknown }).message || "حدث خطأ غير متوقع");
    return { ok: false, error: translateDbError(msg) };
  }
  return { ok: false, error: "حدث خطأ غير متوقع" };
}

export function translateDbError(message: string): string {
  if (message.includes("row-level security")) {
    return "لا تملك الصلاحية اللازمة لتنفيذ هذه العملية.";
  }
  if (message.includes("duplicate key")) {
    return "يوجد سجل مماثل بالفعل ولا يمكن تكراره.";
  }
  if (message.includes("Invalid login credentials")) {
    return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  }
  if (message.includes("Email not confirmed")) {
    return "يرجى تأكيد البريد الإلكتروني أولاً.";
  }
  if (message.includes("User already registered")) {
    return "هذا البريد الإلكتروني مسجل مسبقاً.";
  }
  return message;
}
