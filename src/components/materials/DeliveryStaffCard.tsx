import { BellRing, Mail, Phone, SquarePen, UserPlus } from "lucide-react";
import type { DeliveryStaff, DeliveryStaffContact } from "../../types/projects.types";
import { describeStaffReminder, hasStaffContact } from "./deliveryStaff.utils";
import type { DeliveryStaffSlot } from "./AssignDeliveryStaffDialog";

interface StaffContactRowProps {
  role: string;
  contact?: DeliveryStaffContact | null;
  onAssign?: () => void;
}

function StaffContactRow({ role, contact, onAssign }: StaffContactRowProps) {
  const assigned = hasStaffContact(contact);
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gray-500">{role}</p>
        {assigned && onAssign && (
          <button
            type="button"
            onClick={onAssign}
            aria-label={`Change ${role.toLowerCase()}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-accent hover:underline cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/40 rounded"
          >
            <SquarePen className="w-3 h-3" /> Change
          </button>
        )}
      </div>
      {assigned ? (
        <>
          <p className="text-xs sm:text-sm font-semibold text-gray-900 break-words">{contact?.name || "-"}</p>
          <p className="flex items-start gap-2 text-xs text-gray-600 font-medium">
            <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
            <span className="break-all">{contact?.phone || "-"}</span>
          </p>
          <p className="flex items-start gap-2 text-xs text-gray-600 font-medium">
            <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
            <span className="break-all">{contact?.email || "-"}</span>
          </p>
        </>
      ) : onAssign ? (
        <button
          type="button"
          onClick={onAssign}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-brand-blue/30 bg-brand-light/40 px-3 py-2 text-xs sm:text-sm font-semibold text-brand-blue hover:bg-brand-light transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/40"
        >
          <UserPlus className="w-4 h-4" /> Assign {role.toLowerCase().replace(" / unloading", "")}
        </button>
      ) : (
        <p className="text-xs sm:text-sm text-gray-500">Not assigned</p>
      )}
    </div>
  );
}

interface DeliveryStaffCardProps extends DeliveryStaff {
  /** Opens the assign dialog; leave out for a read-only card. */
  onAssign?: (slot: DeliveryStaffSlot) => void;
}

/** Project manager, installer and reminder summary; sits inside the page's Card shell. */
export default function DeliveryStaffCard({
  projectManager,
  installer,
  staffReminder,
  onAssign,
}: DeliveryStaffCardProps) {
  return (
    <div className="space-y-4">
      <StaffContactRow
        role="Project Manager"
        contact={projectManager}
        onAssign={onAssign && (() => onAssign("projectManager"))}
      />
      <div className="border-t border-gray-100" />
      <StaffContactRow
        role="Installer / Unloading"
        contact={installer}
        onAssign={onAssign && (() => onAssign("installer"))}
      />
      <div className="flex items-start gap-2 rounded-lg bg-gray-50 border border-gray-100 p-3 text-xs font-semibold text-gray-500">
        <BellRing className="w-3.5 h-3.5 shrink-0 mt-0.5 text-brand-accent" />
        <span className="min-w-0">{describeStaffReminder(staffReminder)}</span>
      </div>
    </div>
  );
}
