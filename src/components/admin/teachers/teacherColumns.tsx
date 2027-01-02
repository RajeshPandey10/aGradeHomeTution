import type { Column } from "@/components/admin/DataTable";
import { StatusBadge, TeacherAvatar } from "@/components/admin/UI";
import { getImageUrl } from "@/lib/image";
import type { TeacherProfile } from "@/services/teacherService";

const Cut = ({ text, width }: { text?: string | null; width: string }) => (
  <span className={`block truncate text-slate-700 ${width}`} title={text || undefined}>
    {text || "—"}
  </span>
);

/** The columns every list of teachers shows; the rest is in the teacher's own view. */
export const teacherColumns: Column<TeacherProfile>[] = [
  {
    key: "name",
    header: "Name",
    render: (t) => {
      const name = t.name || t.user?.name || "—";
      return (
        <span className="flex max-w-60 items-center gap-2.5">
          <TeacherAvatar name={name} src={t.profilePicture ? getImageUrl(t.profilePicture) : null} size={30} />
          <span className="truncate font-medium text-slate-900" title={name}>{name}</span>
        </span>
      );
    },
  },
  { key: "address", header: "Address", render: (t) => <Cut text={t.address} width="max-w-56 xl:max-w-80" /> },
  { key: "qualification", header: "Qualification", render: (t) => <Cut text={t.academicQualification} width="max-w-64" /> },
  {
    key: "phone",
    header: "Phone",
    render: (t) => <span className="tabular-nums text-slate-700">{t.phone || t.user?.phoneNumber || "—"}</span>,
  },
  { key: "gender", header: "Gender", render: (t) => <span className="text-slate-700">{t.gender || "—"}</span> },
  { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} kind="teacherStatus" /> },
];
