"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, Loader2, X } from "lucide-react";
import { couponService, Coupon } from "@/services/couponService";
import { useToast } from "@/hooks/useToast";
import { PageHeader, DataTable } from "@/components/admin/DataTable";
import {
  ActionButton,
  Loading,
  EmptyState,
  StatusBadge,
} from "@/components/admin/UI";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { SearchInput } from "@/components/admin/SearchInput";
import { matchesSearch } from "@/lib/search";
import { fromLocalInput, toLocalInput } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/errors";
import { isAxiosError } from "axios";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { optionsFor, type CouponType } from "@/lib/enums";

type FormData = {
  code: string;
  couponType: CouponType;
  couponValue: string;
  maxUses: string;
  expiresAt: string;
};

const emptyForm: FormData = {
  code: "",
  couponType: "percentage",
  couponValue: "",
  maxUses: "",
  expiresAt: "",
};

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toast = useToast();

  const fetchData = useCallback(async () => {
    try {
      const res = await couponService.getAll();
      setCoupons(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load coupons"));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setShowForm(true);
  };

  const openEdit = (coupon: Coupon) => {
    setEditing(coupon);
    setForm({
      code: coupon.code,
      couponType: coupon.couponType,
      couponValue: String(coupon.couponValue),
      maxUses: coupon.maxUses !== null ? String(coupon.maxUses) : "",
      expiresAt: toLocalInput(coupon.expiresAt),
    });
    setErrors({});
    setShowForm(true);
  };

  /** Same rules as the backend (couponController.readCouponForm). */
  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (!editing) {
      const code = form.code.trim();
      if (!code) next.code = "Code is required";
      else if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code)) next.code = "Use 2–40 letters, numbers, - or _ (no spaces)";
    }
    const value = Number(form.couponValue);
    if (form.couponValue === "" || !Number.isFinite(value)) next.couponValue = "Value is required";
    else if (value <= 0) next.couponValue = "Value must be more than 0";
    else if (form.couponType === "percentage" && value > 100) next.couponValue = "Percentage cannot exceed 100";
    if (form.maxUses !== "") {
      const n = Number(form.maxUses);
      if (!Number.isInteger(n) || n < 1) next.maxUses = "A whole number of 1 or more (empty = unlimited)";
    }
    if (form.expiresAt) {
      const iso = fromLocalInput(form.expiresAt);
      const unchanged = editing?.expiresAt && iso && Math.abs(new Date(iso).getTime() - new Date(editing.expiresAt).getTime()) < 60_000;
      if (!iso) next.expiresAt = "Enter a valid date and time";
      else if (!unchanged && new Date(iso).getTime() <= Date.now()) next.expiresAt = "Expiry must be in the future";
    }
    return next;
  };

  const handleSave = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error(Object.values(found)[0]);
      return;
    }
    const value = Number(form.couponValue);

    setSaving(true);
    try {
      if (editing) {
        await couponService.update(editing._id, {
          couponType: form.couponType,
          couponValue: value,
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          expiresAt: fromLocalInput(form.expiresAt),
        });
        toast.success("Coupon updated");
      } else {
        await couponService.create({
          code: form.code.trim(),
          couponType: form.couponType,
          couponValue: value,
          maxUses: form.maxUses ? Number(form.maxUses) : null,
          expiresAt: fromLocalInput(form.expiresAt),
        });
        toast.success("Coupon created");
      }
      setShowForm(false);
      setForm(emptyForm);
      setEditing(null);
      setErrors({});
      fetchData();
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 400) {
        const fieldErrors = (err.response.data as { errors?: Record<string, string> })?.errors;
        if (fieldErrors) setErrors(fieldErrors);
      }
      toast.error(
        getErrorMessage(
          err,
          editing ? "Failed to update coupon" : "Failed to create coupon",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await couponService.delete(deleteTarget._id);
      toast.success("Coupon deleted");
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete coupon"));
    } finally {
      setDeleting(false);
    }
  };

  const handleToggle = async (coupon: Coupon) => {
    setToggling(coupon._id);
    try {
      await couponService.update(coupon._id, { isActive: !coupon.isActive });
      toast.success(
        coupon.isActive ? "Coupon deactivated" : "Coupon activated",
      );
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to update coupon"));
    } finally {
      setToggling(null);
    }
  };

  const filtered = coupons.filter((c) =>
    matchesSearch(search, [
      c.code,
      c.couponType,
      c.couponValue,
      c.couponType === "percentage" ? `${c.couponValue}%` : `Rs. ${c.couponValue}`,
      // "deactivated" rather than "inactive" so searching "active" finds only active coupons
      c.isActive ? "active" : "deactivated",
      c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now() && "expired",
      c.maxUses !== null && c.usedCount >= c.maxUses && "used up",
    ]),
  );

  return (
    <div>
      <PageHeader
        title="Coupons"
        subtitle="Manage discount coupons for teachers"
      />

      <div className="mb-5">
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
        >
          <Plus size={16} /> Create Coupon
        </button>
      </div>

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search code, type, value, status…"
        shown={filtered.length}
        total={coupons.length}
      />

      {/* Create/Edit Form Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => {
              if (!saving) setShowForm(false);
            }}
          />
          <div
            className="relative bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setShowForm(false)}
              disabled={saving}
              className="absolute top-4 right-4 p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
            >
              <X size={18} />
            </button>
            <h2 className="text-lg font-semibold text-slate-900 mb-4">
              {editing ? "Edit Coupon" : "Create Coupon"}
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) =>
                    setForm({ ...form, code: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. WELCOME10"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent uppercase"
                  disabled={saving || !!editing}
                />
                  {errors.code && <p className="mt-1 text-xs text-red-600">{errors.code}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Type <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.couponType}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        couponType: e.target.value as CouponType,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={saving}
                  >
                    {optionsFor("couponType").map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Value <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={form.couponValue}
                    onChange={(e) =>
                      setForm({ ...form, couponValue: e.target.value })
                    }
                    placeholder={
                      form.couponType === "percentage" ? "e.g. 10" : "e.g. 500"
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={saving}
                    min={0}
                    max={form.couponType === "percentage" ? 100 : undefined}
                  />
                  {errors.couponValue && <p className="mt-1 text-xs text-red-600">{errors.couponValue}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Max Uses <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="number"
                    value={form.maxUses}
                    onChange={(e) =>
                      setForm({ ...form, maxUses: e.target.value })
                    }
                    placeholder="Unlimited"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={saving}
                    min={1}
                    step={1}
                  />
                  {errors.maxUses && <p className="mt-1 text-xs text-red-600">{errors.maxUses}</p>}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Expires At{" "}
                    <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={(e) =>
                      setForm({ ...form, expiresAt: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    disabled={saving}
                  />
                  {errors.expiresAt ? (
                    <p className="mt-1 text-xs text-red-600">{errors.expiresAt}</p>
                  ) : form.expiresAt ? (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, expiresAt: "" })}
                      className="mt-1 cursor-pointer text-xs font-medium text-blue-600 hover:underline"
                    >
                      Clear (never expires)
                    </button>
                  ) : (
                    <p className="mt-1 text-xs text-slate-400">Empty = never expires</p>
                  )}
                </div>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => {
                  setShowForm(false);
                  setForm(emptyForm);
                  setEditing(null);
                }}
                disabled={saving}
                className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-40 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving || !form.code.trim() || form.couponValue === ""}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {saving && <Loader2 size={16} className="animate-spin" />}
                {saving ? "Saving..." : editing ? "Update" : "Create"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Coupon"
        message={`Are you sure you want to delete coupon "${deleteTarget?.code}"? This action cannot be undone.`}
        confirmLabel="Delete"
        confirmColor="red"
        loading={deleting}
      />

      {loading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState
          message={
            search.trim()
              ? `No coupons match "${search.trim()}"`
              : "No coupons created yet"
          }
        />
      ) : (
        <DataTable
          columns={[
            {
              key: "code",
              header: "Code",
              render: (c) => (
                <span className="font-mono font-semibold text-slate-900">
                  {c.code}
                </span>
              ),
            },
            {
              key: "type",
              header: "Type",
              render: (c) => (
                <span className="text-slate-600">
                  {c.couponType === "percentage"
                    ? `${c.couponValue}%`
                    : `Rs. ${c.couponValue}`}
                </span>
              ),
            },
            {
              key: "usage",
              header: "Uses",
              render: (c) => (
                <span className="text-slate-600 tabular-nums">
                  {c.usedCount}
                  {c.maxUses !== null ? ` / ${c.maxUses}` : " / unlimited"}
                  {c.maxUses !== null && c.usedCount < c.maxUses && (
                    <span className="ml-1 text-xs text-slate-400">({c.maxUses - c.usedCount} left)</span>
                  )}
                </span>
              ),
            },
            {
              key: "expires",
              header: "Expires",
              render: (c) => (
                <span className="text-slate-600">
                  {c.expiresAt
                    ? `${formatShortDate(c.expiresAt)}, ${formatTime(c.expiresAt)}`
                    : "Never"}
                </span>
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (c) => (
                <span className="inline-flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggle(c)}
                    disabled={toggling === c._id}
                    className="cursor-pointer"
                    title={c.isActive ? "Click to deactivate" : "Click to activate"}
                  >
                    <StatusBadge
                      status={c.isActive ? "verified" : "rejected"}
                      label={c.isActive ? "Active" : "Deactivated"}
                    />
                  </button>
                  {c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now() && (
                    <StatusBadge status="no_revenue" label="Expired" />
                  )}
                  {c.maxUses !== null && c.usedCount >= c.maxUses && (
                    <StatusBadge status="no_revenue" label="Used up" />
                  )}
                </span>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (c) => (
                <div className="flex gap-1.5 justify-end">
                  <ActionButton
                    icon={Pencil}
                    label="Edit"
                    onClick={() => openEdit(c)}
                    color="blue"
                  />
                  <ActionButton
                    icon={Trash2}
                    label="Delete"
                    onClick={() => setDeleteTarget(c)}
                    color="red"
                  />
                </div>
              ),
            },
          ]}
          data={filtered}
        />
      )}
    </div>
  );
}
