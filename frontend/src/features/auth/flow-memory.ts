import type { RecoveryVerificationResult } from "@/types/auth";

// In-memory hand-over between sign-in screens (lost on refresh by design). Nothing here is
// written to browser storage, the URL or history state, and codes and passwords never enter it.
const memory: { mobile: string; recovery: RecoveryVerificationResult | null } = {
  mobile: "",
  recovery: null,
};
export const flowMemory = {
  mobile: () => memory.mobile,
  rememberMobile(value: string) {
    memory.mobile = value;
  },
  recovery: () => memory.recovery,
  setRecovery(value: RecoveryVerificationResult | null) {
    memory.recovery = value;
  },
  clear() {
    memory.mobile = "";
    memory.recovery = null;
  },
};
