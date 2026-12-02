"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, QrCode } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { AgreementDrop } from "@/components/admin/post-payments/AgreementDrop";
import { loadTeacherOptions } from "@/components/admin/post-payments/PostPayFormModal";
import { TeacherPicker } from "@/components/admin/post-payments/TeacherPicker";
import { useToast } from "@/hooks/useToast";
import { fromLocalInput, toLocalInput } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/errors";
import { formatRs, parseSalary } from "@/lib/money";
import { parentService, type ParentProfile } from "@/services/parentService";
import { fieldErrorsFromError, type TeacherOption } from "@/services/postPaymentService";

const inputClass = (invalid?: boolean) =>
  `w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 ${invalid ? "border-red-300" : "border-slate-300"}`;

function Label({ htmlFor, children, hint }: { htmlFor?: string; children: React.ReactNode; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
      {children}
      {hint && <span className="ml-1 font-normal text-slate-400">{hint}</span>}
    </label>
  );
}

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="mt-1 text-xs text-red-600">{message}</p> : null;

/**
 * QR pay: the teacher paid the platform fee by scanning the aGrade QR
 * instead of paying in the app. Recording it assigns the teacher and marks
 * the request fulfilled; the amount counts as a pre payment (QR), never as a
 * post payment.
 */
export function QrPayFormModal({
  request,
  onClose,
  onSaved,
}: {
  /** The request being paid for; null closes the form. */
  request: ParentProfile | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const open = !!request;
  const [options, setOptions] = useState<TeacherOption[] | null>(null);
  const [teacher, setTeacher] = useState<TeacherOption | null>(null);
  const [amount, setAmount] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  const salary = parseSalary(request?.salary);
  const feePercent = request?.platformFeePercent ?? 0;
  const fee = Math.round(salary * feePercent) / 100;

  useEffect(() => {
    if (!request) return;
    setTeacher(null);
    setAmount(fee ? String(fee) : "");
    setPaidAt(toLocalInput(new Date().toISOString()));
    setPaymentRef("");
    setNote("");
    setFile(null);
    setErrors({});
    setProgress(null);
    let cancelled = false;
    loadTeacherOptions()
      .then((list) => !cancelled && setOptions(list))
      .catch((err) => !cancelled && toast.error(getErrorMessage(err, "Couldn't load verified teachers")));
    return () => {
      cancelled = true;
    };
    // Reset only when a different request is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?._id]);

  const validate = () => {
    const next: Record<string, string> = {};
    if (!teacher) next.teacherId = "Choose the teacher who paid.";
    const n = Number(amount);
    if (amount === "" || !Number.isFinite(n) || n <= 0) next.amount = "Enter the amount paid (more than 0).";
    if (!fromLocalInput(paidAt)) next.paidAt = "Enter the payment date and time.";
    else if (new Date(fromLocalInput(paidAt)!).getTime() > Date.now() + 5 * 60 * 1000) next.paidAt = "The payment can't be in the future.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (!request || !validate()) return;
    setSaving(true);
    setProgress(file ? 0 : null);
    try {
      await parentService.qrPay(
        request._id,
        {
          teacherId: teacher!.userId,
          amount,
          paidAt: fromLocalInput(paidAt),
          paymentRef: paymentRef.trim(),
          note: note.trim(),
          proof: file,
        },
        file ? setProgress : undefined,
      );
      toast.success("QR payment recorded. The request is fulfilled and the teacher has the parent's contact.");
      onSaved();
      onClose();
    } catch (err) {
      const fieldErrors = fieldErrorsFromError(err);
      if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
      toast.error(getErrorMessage(err, "Couldn't record the QR payment"));
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="QR pay"
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !options}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-40"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />}
            Record QR payment
          </button>
        </div>
      }
    >
      {request && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-slate-50 px-4 py-3 text-sm">
            <QrCode size={18} className="text-teal-600" />
            <span className="font-medium text-slate-900">{request.name || "Tuition"}</span>
            {request.location && (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <MapPin size={13} /> {request.location.split(",")[0]}
              </span>
            )}
            {request.salary && <span className="text-slate-500">Salary Rs. {request.salary}</span>}
            <span className="text-xs text-slate-400 sm:ml-auto">Recording this marks the request fulfilled.</span>
          </div>

          <div>
            <Label>
              Teacher who paid <span className="text-red-500">*</span>
            </Label>
            <TeacherPicker options={options} value={teacher} onChange={setTeacher} invalid={!!errors.teacherId} disabled={saving} />
            <FieldError message={errors.teacherId} />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="qr-amount" hint={fee ? `(fee ${feePercent}% = ${formatRs(fee)})` : undefined}>
                Amount paid <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rs.</span>
                <input
                  id="qr-amount"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={amount}
                  disabled={saving}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`${inputClass(!!errors.amount)} pl-10`}
                />
              </div>
              <FieldError message={errors.amount} />
            </div>
            <div>
              <Label htmlFor="qr-paid">
                Paid on <span className="text-red-500">*</span>
              </Label>
              <div className="flex gap-2">
                <input
                  id="qr-paid"
                  type="datetime-local"
                  value={paidAt}
                  disabled={saving}
                  onChange={(e) => setPaidAt(e.target.value)}
                  className={inputClass(!!errors.paidAt)}
                />
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setPaidAt(toLocalInput(new Date().toISOString()))}
                  className="shrink-0 cursor-pointer rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Now
                </button>
              </div>
              <FieldError message={errors.paidAt} />
            </div>
            <div>
              <Label htmlFor="qr-ref" hint="(optional)">Transaction / reference no.</Label>
              <input
                id="qr-ref"
                value={paymentRef}
                maxLength={120}
                disabled={saving}
                onChange={(e) => setPaymentRef(e.target.value)}
                placeholder="e.g. 0012AB34"
                className={inputClass()}
              />
            </div>
            <div>
              <Label htmlFor="qr-note" hint="(optional)">Note</Label>
              <input
                id="qr-note"
                value={note}
                maxLength={1000}
                disabled={saving}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Paid at the office"
                className={inputClass(!!errors.note)}
              />
              <FieldError message={errors.note} />
            </div>
          </div>

          <div>
            <Label hint="(optional)">Payment screenshot</Label>
            <AgreementDrop file={file} onChange={setFile} disabled={saving} noun="payment screenshot" />
          </div>

          {progress !== null && (
            <div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-teal-600 transition-[width]" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-xs text-slate-500">Uploading screenshot… {progress}%</p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
