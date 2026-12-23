import { toLatinDigits } from "@/lib/digits";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DashboardModal } from "@/features/dashboard/modal";
import { workspaceApi, workspaceQueries } from "@/services/workspace-api";
import { WorkspaceApiError, type Patient, type PatientInput } from "@/types/workspace";

// Presentation-level checks only; Django performs authoritative validation.
export function validatePatientInput(input: PatientInput) {
  const errors: Record<string, string> = {};
  if (!input.firstName.trim()) errors["firstName"] = "نام را وارد کنید.";
  if (!input.lastName.trim()) errors["lastName"] = "نام خانوادگی را وارد کنید.";
  const mobile = toLatinDigits(input.mobile).replace(/\s|-/g, "");
  if (!mobile) errors["mobile"] = "شماره موبایل را وارد کنید.";
  else if (!/^09\d{9}$/.test(mobile))
    errors["mobile"] = "شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.";
  return errors;
}
export function PatientFormDialog({
  open,
  onOpenChange,
  patient,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient?: Patient;
  onSaved?: (patient: Patient) => void;
}) {
  return (
    <DashboardModal
      open={open}
      onOpenChange={onOpenChange}
      title={patient ? "اصلاح اطلاعات مراجع" : "ثبت مراجع جدید"}
      description={
        patient
          ? "اطلاعات پرونده را بازبینی و اصلاح کنید."
          : "اطلاعات پایه مراجع را وارد کنید. فیلدهای ستاره‌دار الزامی هستند."
      }
    >
      {open && (
        <PatientForm
          {...(patient ? { patient } : {})}
          onCancel={() => onOpenChange(false)}
          onSaved={(saved) => onSaved?.(saved)}
        />
      )}
    </DashboardModal>
  );
}
function PatientForm({
  patient,
  onCancel,
  onSaved,
}: {
  patient?: Patient;
  onCancel: () => void;
  onSaved: (patient: Patient) => void;
}) {
  const queryClient = useQueryClient();
  const fields = useQuery(workspaceQueries.patientFields());
  const [values, setValues] = useState<PatientInput>({
    firstName: patient?.firstName ?? "",
    lastName: patient?.lastName ?? "",
    mobile: patient?.mobile ?? "",
    demographics: { ...(patient?.demographics ?? {}) },
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Patient | null>(null);
  const mutation = useMutation({
    mutationFn: async (input: PatientInput) => {
      const api = await workspaceApi();
      return patient ? api.updatePatient(patient.id, input) : api.createPatient(input);
    },
    onSuccess: async (result) => {
      setSaved(result);
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
    },
    onError: (error) => {
      if (error instanceof WorkspaceApiError) setErrors(error.fieldErrors);
    },
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const found = validatePatientInput(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    mutation.mutate(values);
  }
  if (saved)
    return (
      <div className="ws-form-success" role="status">
        <CheckCircle2 className="size-9 text-primary" />
        <strong>
          {patient ? "اطلاعات مراجع به‌روز شد" : "مراجع ثبت شد"} · {saved.firstName}{" "}
          {saved.lastName}
        </strong>
        <span>
          کد پرونده: <bdi>{saved.code}</bdi>
        </span>
        <Button onClick={() => onSaved(saved)}>{patient ? "بستن" : "ادامه"}</Button>
      </div>
    );
  const field = (key: "firstName" | "lastName" | "mobile", label: string, extra: object = {}) => (
    <div className="ws-field">
      <label htmlFor={`patient-${key}`}>
        {label}{" "}
        <span className="text-destructive" aria-hidden="true">
          *
        </span>
      </label>
      <Input
        id={`patient-${key}`}
        value={values[key]}
        required
        aria-required="true"
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `patient-${key}-error` : undefined}
        onChange={(e) => setValues({ ...values, [key]: e.target.value })}
        {...extra}
      />
      {errors[key] && (
        <span id={`patient-${key}-error`} className="ws-field-error">
          {errors[key]}
        </span>
      )}
    </div>
  );
  const apiError = mutation.error;
  return (
    <form className="ws-form" onSubmit={submit} noValidate>
      <div className="ws-form-row">
        {field("firstName", "نام", { autoComplete: "off" })}
        {field("lastName", "نام خانوادگی", { autoComplete: "off" })}
      </div>
      {field("mobile", "شماره موبایل", {
        inputMode: "tel",
        dir: "ltr",
        placeholder: "09xxxxxxxxx",
        autoComplete: "off",
      })}
      <fieldset className="ws-optional">
        <legend>اطلاعات تکمیلی (اختیاری)</legend>
        {fields.isPending ? (
          <div className="dash-skeleton h-10" />
        ) : fields.isError ? (
          <span className="text-xs text-muted-foreground">فیلدهای تکمیلی دریافت نشد.</span>
        ) : (
          <div className="ws-form-row">
            {fields.data.map((f) => (
              <div key={f.key} className="ws-field">
                <label htmlFor={`patient-${f.key}`}>{f.label}</label>
                {f.type === "select" ? (
                  <select
                    id={`patient-${f.key}`}
                    className="ws-select"
                    value={values.demographics[f.key] ?? ""}
                    onChange={(e) =>
                      setValues({
                        ...values,
                        demographics: { ...values.demographics, [f.key]: e.target.value },
                      })
                    }
                  >
                    <option value="">انتخاب کنید</option>
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <Input
                    id={`patient-${f.key}`}
                    placeholder={f.type === "date" ? "۱۳۷۰/۰۱/۰۱" : undefined}
                    value={values.demographics[f.key] ?? ""}
                    onChange={(e) =>
                      setValues({
                        ...values,
                        demographics: { ...values.demographics, [f.key]: e.target.value },
                      })
                    }
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </fieldset>
      {apiError && (
        <div className="ws-form-alert" role="alert">
          <CircleAlert className="size-4 shrink-0" />
          {apiError instanceof WorkspaceApiError
            ? apiError.kind === "duplicate"
              ? `${apiError.message} برای ادامه، مراجع موجود را از فهرست مراجعین انتخاب کنید.`
              : apiError.message
            : "ذخیره اطلاعات ممکن نشد. دوباره تلاش کنید."}
        </div>
      )}
      <div className="ws-form-actions">
        <Button type="button" variant="outline" onClick={onCancel}>
          انصراف
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending && <Loader2 className="animate-spin" />}
          {mutation.isPending ? "در حال ذخیره…" : patient ? "ذخیره تغییرات" : "ثبت مراجع"}
        </Button>
      </div>
    </form>
  );
}
