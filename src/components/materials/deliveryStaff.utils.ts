import * as z from "zod";
import type { DeliveryStaff, DeliveryStaffContact, StaffReminder } from "../../types/projects.types";

const DEFAULT_STAFF_REMINDER: Required<Omit<StaffReminder, "channels">> & {
  channels: { email: boolean; sms: boolean };
} = {
  enabled: true,
  daysBeforeStart: 3,
  dailyUntilDelivery: true,
  reminderDayOffsets: [3, 2, 1],
  channels: { email: true, sms: true },
};

/** One-line summary, e.g. "Daily from 3 days before delivery · Email + SMS". */
export function describeStaffReminder(reminder?: StaffReminder | null): string {
  const r = { ...DEFAULT_STAFF_REMINDER, ...(reminder || {}) };
  if (!r.enabled) return "Automatic reminders off";

  const channels = [r.channels?.email !== false && "Email", r.channels?.sms !== false && "SMS"]
    .filter(Boolean)
    .join(" + ");

  const days = r.reminderDayOffsets?.length ? r.reminderDayOffsets : DEFAULT_STAFF_REMINDER.reminderDayOffsets;
  const schedule = r.dailyUntilDelivery
    ? `Daily from ${r.daysBeforeStart} day${r.daysBeforeStart === 1 ? "" : "s"} before delivery`
    : `${days.join(", ")} day${days.length === 1 && days[0] === 1 ? "" : "s"} before delivery`;

  return channels ? `${schedule} · ${channels}` : schedule;
}

const E164_REGEX = /^\+[1-9]\d{6,14}$/;

/** Strips spaces, dashes, dots and brackets so "+1 (555) 123-4567" passes. */
const normalizePhone = (value: string) => value.replace(/[\s().-]/g, "");

export const staffContactSchema = z.object({
  directoryContactId: z.string().nullable(),
  name: z.string().trim(),
  phone: z
    .string()
    .trim()
    .refine((v) => !v || E164_REGEX.test(normalizePhone(v)), {
      message: "Use international format, e.g. +15551234567",
    }),
  email: z
    .string()
    .trim()
    .refine((v) => !v || z.email().safeParse(v).success, {
      message: "Enter a valid email address",
    }),
});

/** Parses "3, 2, 1" into [3, 2, 1]; returns null if any entry is invalid. */
export const parseReminderDays = (input: string): number[] | null => {
  const parts = input
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const days = parts.map(Number);
  if (days.some((d) => !Number.isInteger(d) || d < 1 || d > 60)) return null;
  return Array.from(new Set(days)).sort((a, b) => b - a);
};

const reminderSchema = z
  .object({
    enabled: z.boolean(),
    dailyUntilDelivery: z.boolean(),
    daysBeforeStart: z.string(),
    reminderDays: z.string(),
    channels: z.object({ email: z.boolean(), sms: z.boolean() }),
  })
  .superRefine((value, ctx) => {
    if (!value.enabled) return;

    if (value.dailyUntilDelivery) {
      const days = Number(value.daysBeforeStart);
      if (!value.daysBeforeStart.trim() || !Number.isInteger(days) || days < 1 || days > 60) {
        ctx.addIssue({
          code: "custom",
          path: ["daysBeforeStart"],
          message: "Enter a whole number from 1 to 60",
        });
      }
    } else if (!parseReminderDays(value.reminderDays)) {
      ctx.addIssue({
        code: "custom",
        path: ["reminderDays"],
        message: "Enter days from 1 to 60, separated by commas (e.g. 3, 2, 1)",
      });
    }

    if (!value.channels.email && !value.channels.sms) {
      ctx.addIssue({
        code: "custom",
        path: ["channels"],
        message: "Choose at least one channel",
      });
    }
  });

export const deliveryStaffSchema = z.object({
  projectManager: staffContactSchema,
  installer: staffContactSchema,
  staffReminder: reminderSchema,
});

type StaffContactFormValues = z.infer<typeof staffContactSchema>;
export type StaffReminderFormValues = z.infer<typeof reminderSchema>;

export interface DeliveryStaffFormValues {
  projectManager: StaffContactFormValues;
  installer: StaffContactFormValues;
  staffReminder: StaffReminderFormValues;
}

export const toContactFormValues = (contact?: DeliveryStaffContact | null): StaffContactFormValues => ({
  directoryContactId: contact?.directoryContactId || null,
  name: contact?.name || "",
  phone: contact?.phone || "",
  email: contact?.email || "",
});

/** Form defaults from a delivery; new deliveries get the default schedule. */
export function getDeliveryStaffFormValues(delivery?: DeliveryStaff): DeliveryStaffFormValues {
  const reminder = delivery?.staffReminder || {};
  const offsets = reminder.reminderDayOffsets?.length
    ? reminder.reminderDayOffsets
    : DEFAULT_STAFF_REMINDER.reminderDayOffsets;

  return {
    projectManager: toContactFormValues(delivery?.projectManager),
    installer: toContactFormValues(delivery?.installer),
    staffReminder: {
      enabled: reminder.enabled ?? DEFAULT_STAFF_REMINDER.enabled,
      dailyUntilDelivery: reminder.dailyUntilDelivery ?? DEFAULT_STAFF_REMINDER.dailyUntilDelivery,
      daysBeforeStart: String(reminder.daysBeforeStart ?? DEFAULT_STAFF_REMINDER.daysBeforeStart),
      reminderDays: offsets.join(", "),
      channels: {
        email: reminder.channels?.email ?? DEFAULT_STAFF_REMINDER.channels.email,
        sms: reminder.channels?.sms ?? DEFAULT_STAFF_REMINDER.channels.sms,
      },
    },
  };
}

export const toContactPayload = (contact: StaffContactFormValues): DeliveryStaffContact => ({
  directoryContactId: contact.directoryContactId || null,
  name: contact.name.trim(),
  phone: normalizePhone(contact.phone.trim()),
  email: contact.email.trim().toLowerCase(),
});

/** API body fields (`projectManager`, `installer`, `staffReminder`) from form values. */
export function buildDeliveryStaffPayload(values: DeliveryStaffFormValues): {
  projectManager: DeliveryStaffContact;
  installer: DeliveryStaffContact;
  staffReminder: StaffReminder;
} {
  const { staffReminder: r } = values;
  const offsets = parseReminderDays(r.reminderDays);

  return {
    projectManager: toContactPayload(values.projectManager),
    installer: toContactPayload(values.installer),
    staffReminder: {
      enabled: r.enabled,
      daysBeforeStart: Number(r.daysBeforeStart) || DEFAULT_STAFF_REMINDER.daysBeforeStart,
      dailyUntilDelivery: r.dailyUntilDelivery,
      ...(offsets ? { reminderDayOffsets: offsets } : {}),
      channels: { email: r.channels.email, sms: r.channels.sms },
    },
  };
}

export const hasStaffContact = (contact?: DeliveryStaffContact | null): boolean =>
  Boolean(contact?.name || contact?.phone || contact?.email);

/** Reminders only go out when they are on and someone has a phone or email. */
export const willSendStaffReminders = (staff: DeliveryStaff): boolean =>
  staff.staffReminder?.enabled !== false &&
  [staff.projectManager, staff.installer].some((c) => Boolean(c?.phone || c?.email));

/** Staff for display: the saved card wins, falling back to the delivery record. */
export function getDeliveryStaff(card?: DeliveryStaff | null, delivery?: DeliveryStaff | null): DeliveryStaff {
  return {
    projectManager: card?.projectManager || delivery?.projectManager,
    installer: card?.installer || delivery?.installer,
    // `card` may leave out custom reminder days that are on `delivery`.
    staffReminder: card?.staffReminder
      ? { ...delivery?.staffReminder, ...card.staffReminder }
      : delivery?.staffReminder,
  };
}
