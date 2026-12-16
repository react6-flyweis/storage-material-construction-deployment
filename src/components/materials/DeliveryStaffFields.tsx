import { useEffect, useId, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { AlertCircle, AlertTriangle, BookUser, Mail, Phone, Smartphone, User } from "lucide-react";
import { getDeliveryStaffContactsApi } from "../../api/projects.api";
import type { DeliveryStaffRole, SavedDeliveryStaffContact } from "../../types/projects.types";
import {
  parseReminderDays,
  type DeliveryStaffFormValues,
  type StaffReminderFormValues,
} from "./deliveryStaff.utils";

const inputClass =
  "w-full h-11 border border-gray-200 rounded-xl pl-10 pr-4 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all text-sm font-medium text-gray-900 placeholder:text-gray-400 aria-invalid:border-red-400";
const labelClass = "block mb-1.5 text-xs font-bold text-gray-700 tracking-wide";
const iconClass =
  "absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none";

const FieldError = ({ message }: { message?: string }) =>
  message ? <p className="text-xs text-red-500 mt-1">{message}</p> : null;

const smallInputClass =
  "w-full px-3 py-2 bg-white border border-gray-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-blue-500";
const smallLabelClass = "block text-xs text-gray-700";

/** On/off switch. */
const Toggle = ({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 ${
      checked ? "bg-blue-600" : "bg-gray-300"
    }`}
  >
    <span
      className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
        checked ? "translate-x-4" : "translate-x-0"
      }`}
    />
  </button>
);

interface StaffContactFieldsProps {
  name: "projectManager" | "installer";
  title?: string;
}

const STAFF_ROLE: Record<StaffContactFieldsProps["name"], DeliveryStaffRole> = {
  projectManager: "project_manager",
  installer: "installer",
};

function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Name (with saved-contact suggestions), phone and email for one staff member. */
export function StaffContactFields({ name, title }: StaffContactFieldsProps) {
  const {
    register,
    control,
    setValue,
    getValues,
    trigger,
    formState: { errors },
  } = useFormContext<DeliveryStaffFormValues>();
  const id = useId();
  const listId = `${id}-contacts`;
  const fieldErrors = errors[name];
  const role = STAFF_ROLE[name];

  const [isOpen, setIsOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Only text typed since focusing narrows the list.
  const [typed, setTyped] = useState("");
  const debouncedTyped = useDebouncedValue(typed.trim(), 300);
  const search = typed.trim() ? debouncedTyped : "";
  const directoryContactId = useWatch({ control, name: `${name}.directoryContactId` });

  const { data, isFetching, isError } = useQuery({
    queryKey: ["delivery-staff-contacts", { role, search }],
    queryFn: async () => (await getDeliveryStaffContactsApi({ role, search: search || undefined })).data,
    enabled: isOpen,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    retry: 1,
  });
  const contacts = data?.data?.contacts ?? [];
  const activeContact = contacts.find((c) => c._id === activeId);
  const optionId = (contactId: string) => `${id}-option-${contactId}`;

  useEffect(() => {
    if (isOpen && activeId) {
      document.getElementById(`${id}-option-${activeId}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [id, isOpen, activeId]);

  // Edited details no longer match the directory contact they came from.
  const clearDirectoryLink = () => {
    if (getValues(`${name}.directoryContactId`)) setValue(`${name}.directoryContactId`, null);
  };

  const selectContact = (contact: SavedDeliveryStaffContact) => {
    const opts = { shouldDirty: true };
    setValue(`${name}.directoryContactId`, contact._id, opts);
    setValue(`${name}.name`, contact.name || "", opts);
    setValue(`${name}.phone`, contact.phone || "", opts);
    setValue(`${name}.email`, contact.email || "", opts);
    // Validate once all are filled; "phone or email" needs both values.
    void trigger(name);
    setIsOpen(false);
    setActiveId(null);
    setTyped("");
  };

  const moveActive = (step: 1 | -1) => {
    const index = contacts.findIndex((c) => c._id === activeId);
    const next = index === -1 ? (step === 1 ? 0 : contacts.length - 1) : (index + step + contacts.length) % contacts.length;
    setActiveId(contacts[next]._id);
  };

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (isOpen) {
        e.stopPropagation();
        setIsOpen(false);
      }
      return;
    }
    if (!isOpen) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }
    if (contacts.length === 0) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" && activeContact) {
      e.preventDefault();
      selectContact(activeContact);
    }
  };

  const nameField = register(`${name}.name`, {
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      clearDirectoryLink();
      setTyped(e.target.value);
      setActiveId(null);
      setIsOpen(true);
    },
  });
  const listVisible = isOpen && contacts.length > 0;

  return (
    <div className="space-y-3">
      {(title || directoryContactId) && (
        <div className="flex items-center justify-between gap-2">
          {title && <h4 className="text-sm font-bold text-gray-900">{title}</h4>}
          {directoryContactId && (
            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
              <BookUser className="w-3 h-3" /> Saved contact
            </span>
          )}
        </div>
      )}

      <div>
        <label htmlFor={`${id}-name`} className={labelClass}>
          Name
        </label>
        <div className="relative">
          <User className={iconClass} />
          <input
            id={`${id}-name`}
            type="text"
            autoComplete="off"
            placeholder="Type to search saved contacts"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listVisible ? listId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={listVisible && activeContact ? optionId(activeContact._id) : undefined}
            aria-invalid={!!fieldErrors?.name}
            {...nameField}
            onFocus={() => {
              setTyped("");
              setActiveId(null);
              setIsOpen(true);
            }}
            onClick={() => setIsOpen(true)}
            onBlur={(e) => {
              nameField.onBlur(e);
              setIsOpen(false);
            }}
            onKeyDown={handleNameKeyDown}
            className={inputClass}
          />

          {isOpen && (
            <div
              // Keeps focus in the input, so picking or scrolling doesn't close the list.
              onMouseDown={(e) => e.preventDefault()}
              className="absolute z-20 mt-1 w-full max-h-56 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg py-1 text-sm"
            >
              {contacts.length > 0 ? (
                <ul id={listId} role="listbox" aria-label="Saved contacts">
                  {contacts.map((contact) => (
                    <li
                      key={contact._id}
                      id={optionId(contact._id)}
                      role="option"
                      aria-selected={contact._id === activeId}
                      onClick={() => selectContact(contact)}
                      className={`px-4 py-2 cursor-pointer ${
                        contact._id === activeId ? "bg-blue-50" : "hover:bg-gray-50"
                      }`}
                    >
                      <p className="font-semibold text-gray-900">{contact.name || "Unnamed"}</p>
                      <p className="text-xs text-gray-500 truncate">
                        {[contact.phone, contact.email].filter(Boolean).join(" · ") || "No phone or email"}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p role="status" className="px-4 py-2.5 text-gray-500">
                  {isFetching
                    ? "Searching saved contacts…"
                    : isError
                      ? "Couldn't load saved contacts. You can still type the details."
                      : "No saved contacts found. New details are saved with the delivery."}
                </p>
              )}
            </div>
          )}
        </div>
        <FieldError message={fieldErrors?.name?.message} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${id}-phone`} className={labelClass}>
            Phone
          </label>
          <div className="relative">
            <Phone className={iconClass} />
            <input
              id={`${id}-phone`}
              type="tel"
              placeholder="+15551234567"
              aria-invalid={!!fieldErrors?.phone}
              {...register(`${name}.phone`, { onChange: clearDirectoryLink })}
              className={inputClass}
            />
          </div>
          <FieldError message={fieldErrors?.phone?.message} />
        </div>

        <div>
          <label htmlFor={`${id}-email`} className={labelClass}>
            Email
          </label>
          <div className="relative">
            <Mail className={iconClass} />
            <input
              id={`${id}-email`}
              type="text"
              inputMode="email"
              placeholder="name@company.com"
              aria-invalid={!!fieldErrors?.email}
              {...register(`${name}.email`, { onChange: clearDirectoryLink })}
              className={inputClass}
            />
          </div>
          <FieldError message={fieldErrors?.email?.message} />
        </div>
      </div>
    </div>
  );
}

type ReminderPresetKey = "daily_3" | "daily_7" | "d3_2_1";

const REMINDER_PRESETS: Record<
  ReminderPresetKey,
  { label: string; daily: boolean; start: number; days: number[] }
> = {
  daily_3: { label: "Daily from 3 days", daily: true, start: 3, days: [3, 2, 1] },
  daily_7: { label: "Daily from 1 week", daily: true, start: 7, days: [3, 2, 1] },
  d3_2_1: { label: "Day 3, 2, 1", daily: false, start: 3, days: [3, 2, 1] },
};

/** Which preset the current values match, or "custom". */
const detectReminderPreset = (r: StaffReminderFormValues): ReminderPresetKey | "custom" => {
  for (const [key, preset] of Object.entries(REMINDER_PRESETS) as [ReminderPresetKey, (typeof REMINDER_PRESETS)[ReminderPresetKey]][]) {
    if (preset.daily !== r.dailyUntilDelivery) continue;
    if (preset.daily && Number(r.daysBeforeStart) === preset.start) return key;
    if (!preset.daily && parseReminderDays(r.reminderDays)?.join(",") === preset.days.join(",")) return key;
  }
  return "custom";
};

/** Allow only digits, commas and spaces. */
const sanitizeDaysInput = (value: string) => value.replace(/[^0-9,\s]/g, "");

const dayLabel = (days: number) => `${days} day${days === 1 ? "" : "s"} before`;

/** Badge hints previewing when reminders go out. */
const getScheduleHints = (r: StaffReminderFormValues): string[] => {
  if (r.dailyUntilDelivery) {
    const start = Number(r.daysBeforeStart);
    if (!Number.isInteger(start) || start < 1 || start > 60) return [];
    const days =
      start <= 7
        ? Array.from({ length: start }, (_, i) => dayLabel(start - i))
        : [dayLabel(start), dayLabel(start - 1), "… every day …", dayLabel(1)];
    return [...days, "Delivery day"];
  }
  return (parseReminderDays(r.reminderDays) ?? []).map(dayLabel);
};

const hintBadgeClass =
  "text-[11px] bg-blue-50 text-blue-700 border border-blue-200 font-normal px-2.5 py-0.5";

const InlineError = ({ message }: { message?: string }) =>
  message ? (
    <p className="text-[11px] text-red-600 font-medium flex items-center gap-1">
      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
      {message}
    </p>
  ) : null;

/** Reminder on/off, schedule and channels. */
function StaffReminderFields() {
  const {
    control,
    setValue,
    getValues,
    formState: { errors },
  } = useFormContext<DeliveryStaffFormValues>();
  const reminderErrors = errors.staffReminder;

  const [reminder, pm, installer] = useWatch({
    control,
    name: ["staffReminder", "projectManager", "installer"],
  });
  const [isCustom, setIsCustom] = useState(
    () => detectReminderPreset(getValues("staffReminder")) === "custom"
  );

  const activePreset = isCustom ? "custom" : detectReminderPreset(reminder);
  const hints = getScheduleHints(reminder);
  const hasReachableStaff = [pm, installer].some((c) => c?.phone?.trim() || c?.email?.trim());

  const applyPreset = (key: ReminderPresetKey) => {
    const preset = REMINDER_PRESETS[key];
    const opts = { shouldDirty: true, shouldValidate: true };
    setValue("staffReminder.dailyUntilDelivery", preset.daily, opts);
    setValue("staffReminder.daysBeforeStart", String(preset.start), opts);
    setValue("staffReminder.reminderDays", preset.days.join(", "), opts);
    setIsCustom(false);
  };

  const pillClass = (selected: boolean) =>
    `text-[11px] px-2 py-0.5 rounded cursor-pointer ${
      selected
        ? "text-blue-600 bg-blue-50 border border-blue-200/60 font-medium"
        : "text-gray-600 hover:text-gray-800 bg-gray-100"
    }`;

  return (
    <div className="border border-gray-200 rounded-lg p-4 bg-white space-y-4">
      <div className="flex items-center justify-between gap-4 pb-3 border-b border-gray-100">
        <div>
          <h4 className="text-sm font-semibold text-gray-900">Automatic Reminders</h4>
          <p className="text-xs text-gray-500">
            Email and text the project manager and installer before delivery day
          </p>
        </div>
        <Controller
          control={control}
          name="staffReminder.enabled"
          render={({ field }) => (
            <Toggle checked={field.value} onChange={field.onChange} label="Automatic reminders" />
          )}
        />
      </div>

      {reminder.enabled && (
        <>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-gray-700 font-medium">Reminder Schedule</span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(REMINDER_PRESETS) as ReminderPresetKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => applyPreset(key)}
                    className={pillClass(activePreset === key)}
                  >
                    {REMINDER_PRESETS[key].label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setIsCustom(true)}
                  className={pillClass(activePreset === "custom")}
                >
                  Custom
                </button>
              </div>
            </div>

            {activePreset === "custom" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <label htmlFor="staff-reminder-repeat" className={smallLabelClass}>
                    Repeat
                  </label>
                  <Controller
                    control={control}
                    name="staffReminder.dailyUntilDelivery"
                    render={({ field }) => (
                      <select
                        id="staff-reminder-repeat"
                        value={field.value ? "daily" : "specific"}
                        onChange={(e) => field.onChange(e.target.value === "daily")}
                        className={smallInputClass}
                      >
                        <option value="daily">Every day until delivery</option>
                        <option value="specific">Specific days only</option>
                      </select>
                    )}
                  />
                </div>

                {reminder.dailyUntilDelivery ? (
                  <div className="space-y-1.5">
                    <label htmlFor="staff-reminder-start" className={smallLabelClass}>
                      Start (Days Before Delivery)
                    </label>
                    <Controller
                      control={control}
                      name="staffReminder.daysBeforeStart"
                      render={({ field }) => (
                        <input
                          id="staff-reminder-start"
                          type="number"
                          min={1}
                          max={60}
                          placeholder="e.g. 3"
                          {...field}
                          className={`${smallInputClass} ${
                            reminderErrors?.daysBeforeStart ? "border-red-500 focus:ring-red-500" : ""
                          }`}
                        />
                      )}
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label htmlFor="staff-reminder-days" className={smallLabelClass}>
                      Days Before Delivery (comma-separated)
                    </label>
                    <Controller
                      control={control}
                      name="staffReminder.reminderDays"
                      render={({ field }) => (
                        <input
                          id="staff-reminder-days"
                          type="text"
                          placeholder="e.g. 3, 2, 1"
                          {...field}
                          onChange={(e) => field.onChange(sanitizeDaysInput(e.target.value))}
                          className={`${smallInputClass} font-mono ${
                            reminderErrors?.reminderDays ? "border-red-500 focus:ring-red-500" : ""
                          }`}
                        />
                      )}
                    />
                  </div>
                )}
              </div>
            )}

            <InlineError
              message={
                reminder.dailyUntilDelivery
                  ? reminderErrors?.daysBeforeStart?.message
                  : reminderErrors?.reminderDays?.message
              }
            />

            {hints.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {hints.map((hint, idx) => (
                  <span key={`${hint}-${idx}`} className={`inline-flex rounded-md ${hintBadgeClass}`}>
                    {hint}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <span className="block text-xs text-gray-700 font-medium">Channels</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: "sms", label: "SMS Notifications", desc: "Send text messages", Icon: Smartphone },
                  { key: "email", label: "Email Notifications", desc: "Send email updates", Icon: Mail },
                ] as const
              ).map(({ key, label, desc, Icon }) => (
                <div
                  key={key}
                  className="flex items-center justify-between p-3 rounded-lg border border-gray-100 bg-gray-50/50"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-900">{label}</p>
                      <p className="text-[11px] text-gray-500">{desc}</p>
                    </div>
                  </div>
                  <Controller
                    control={control}
                    name={`staffReminder.channels.${key}`}
                    render={({ field }) => (
                      <Toggle checked={field.value} onChange={field.onChange} label={label} />
                    )}
                  />
                </div>
              ))}
            </div>
            <InlineError message={reminderErrors?.channels?.message} />
          </div>

          {!hasReachableStaff && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3.5 py-2.5 rounded-lg flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              Add a phone or email for the project manager or installer. Without one, no reminders go out.
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Project manager, installer and reminder schedule for a delivery.
 * Must be rendered inside a `FormProvider` of `DeliveryStaffFormValues`.
 */
export default function DeliveryStaffFields() {
  return (
    <div className="space-y-5">
      <StaffContactFields name="projectManager" title="Project Manager" />
      <div className="border-t border-gray-100" />
      <StaffContactFields name="installer" title="Installer / Unloading" />
      <StaffReminderFields />
    </div>
  );
}
