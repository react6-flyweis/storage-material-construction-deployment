import { useId } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "react-hot-toast";
import { Loader2 } from "lucide-react";
import type { AxiosError } from "axios";
import * as z from "zod";
import Modal from "../common/Modal";
import { updateDeliveryApi } from "../../api/projects.api";
import { DELIVERY_QUERY_KEYS } from "../../utils/deliveryQueryKeys";
import type { DeliveryStaffContact } from "../../types/projects.types";
import { StaffContactFields } from "./DeliveryStaffFields";
import { staffContactSchema, toContactFormValues, toContactPayload } from "./deliveryStaff.utils";

export type DeliveryStaffSlot = "projectManager" | "installer";

const SLOT_LABEL: Record<DeliveryStaffSlot, string> = {
  projectManager: "project manager",
  installer: "installer",
};

/** One person; reminders need a phone or an email to reach them. */
const assignContactSchema = staffContactSchema.superRefine((value, ctx) => {
  if (!value.name.trim()) {
    ctx.addIssue({ code: "custom", path: ["name"], message: "Name is required" });
  }
  if (!value.phone.trim() && !value.email.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["phone"],
      message: "Add a phone or an email so they can get reminders",
    });
  }
});

// Only the slot being assigned is filled in.
const assignSchema = z.object({
  projectManager: assignContactSchema.optional(),
  installer: assignContactSchema.optional(),
});

type AssignFormValues = z.infer<typeof assignSchema>;

interface AssignDeliveryStaffDialogProps {
  /** Which person to assign; `null` keeps the dialog closed. */
  slot: DeliveryStaffSlot | null;
  onClose: () => void;
  deliveryId: string;
  deliveryNumber?: string;
  current?: DeliveryStaffContact | null;
}

interface AssignFormProps extends Omit<AssignDeliveryStaffDialogProps, "slot"> {
  slot: DeliveryStaffSlot;
}

const isSameContact = (a: DeliveryStaffContact, b: DeliveryStaffContact) =>
  (a.name || "") === (b.name || "") &&
  (a.phone || "") === (b.phone || "") &&
  (a.email || "").toLowerCase() === (b.email || "").toLowerCase() &&
  (a.directoryContactId || null) === (b.directoryContactId || null);

// Mounted per slot (keyed), so defaults come from `current` once and a refetch can't wipe typed input.
function AssignForm({ slot, onClose, deliveryId, deliveryNumber, current }: AssignFormProps) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const label = SLOT_LABEL[slot];
  const isChange = Boolean(current?.name || current?.phone || current?.email);

  const methods = useForm<AssignFormValues>({
    resolver: zodResolver(assignSchema),
    defaultValues: { [slot]: toContactFormValues(current) },
  });

  const mutation = useMutation({
    mutationFn: (payload: DeliveryStaffContact) => updateDeliveryApi(deliveryId, { [slot]: payload }),
    onSuccess: () => {
      toast.success(`Delivery ${label} ${isChange ? "updated" : "assigned"}`);
      DELIVERY_QUERY_KEYS.forEach((key) => queryClient.invalidateQueries({ queryKey: [key] }));
      onClose();
    },
  });
  const saving = mutation.isPending;

  const onSubmit = methods.handleSubmit((values) => {
    const contact = values[slot];
    if (!contact || saving) return;
    const payload = toContactPayload(contact);
    if (current && isSameContact(payload, toContactPayload(toContactFormValues(current)))) {
      onClose();
      return;
    }
    mutation.mutate(payload);
  });

  const errorMsg = mutation.error
    ? (mutation.error as AxiosError<{ message?: string }>).response?.data?.message ||
      `Failed to save the ${label}. Please try again.`
    : "";

  const handleClose = () => {
    if (!saving) onClose();
  };

  return (
    <Modal
      isOpen
      onClose={handleClose}
      closeOnOverlayClick={!saving}
      closeOnEsc={!saving}
      containerClassName="max-w-[520px]"
      containerProps={{ role: "dialog", "aria-modal": true, "aria-labelledby": titleId }}
    >
      <FormProvider {...methods}>
        <form onSubmit={onSubmit} noValidate className="space-y-6">
          <div className="border-b border-gray-100 pb-4">
            <h2 id={titleId} className="text-xl font-semibold text-gray-900">
              {isChange ? "Change" : "Assign"} {label}
            </h2>
            <p className="text-sm text-gray-500">
              They get reminders before delivery #{deliveryNumber || deliveryId}. Enter their name and a
              phone or email.
            </p>
          </div>

          <StaffContactFields name={slot} />

          {errorMsg && (
            <div
              role="alert"
              className="p-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="h-11 px-6 border border-gray-200 rounded-xl font-bold text-gray-700 hover:bg-gray-50 transition-colors text-sm cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 px-6 bg-blue-600 rounded-xl font-bold text-white hover:bg-blue-700 transition-colors shadow-sm text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{isChange ? "Save" : "Assign"}</span>
              )}
            </button>
          </div>
        </form>
      </FormProvider>
    </Modal>
  );
}

/** Assigns or changes the project manager or installer on one delivery. */
export default function AssignDeliveryStaffDialog({ slot, ...props }: AssignDeliveryStaffDialogProps) {
  if (!slot) return null;
  return <AssignForm key={slot} slot={slot} {...props} />;
}
