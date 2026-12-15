import type { ConstructionDelivery } from "@/types/projects.types";

type Raw = Record<string, unknown>;

const asObject = (value: unknown): Raw =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {};

/** Trimmed text of the first string or number given; "" when there is none. Never an object. */
export const toText = (...values: unknown[]): string => {
  for (const value of values) {
    const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
    if (text) return text;
  }
  return "";
};

const toNumber = (...values: unknown[]): number => Number(values.find((v) => Number(v) > 0) ?? 0);

/**
 * Deliveries come in several shapes: calendar deliveries, plant freight rows (`poc`, `loadSize`)
 * and plant freight details (`formDetails`, `deliverySchedule`). Some fields, such as
 * `receivingPoc`, are text in one and an object in another. This gives the UI a single shape.
 */
export function normalizeDelivery(value: unknown): ConstructionDelivery {
  const raw = asObject(value);
  const form = asObject(raw.formDetails);
  const schedule = asObject(raw.schedule);
  const plantSchedule = asObject(raw.deliverySchedule);
  const overview = asObject(raw.overview);
  const info = asObject(raw.deliveryInformation);
  const load = asObject(raw.loadSize);
  const size = asObject(raw.deliveryTypeAndSize);
  const contact = asObject(raw.receivingPoc);
  const contactDetails = asObject(raw.receivingPocDetails);
  const poc = asObject(raw.poc);
  const site = asObject(raw.siteCoordination);
  const carrier = asObject(raw.carrier);
  const company = asObject(raw.deliveryCompanyDetails);
  const companyInfo = asObject(raw.deliveryCompany);

  const carrierFields = {
    driverName: toText(
      carrier.driverName, carrier.carrierName, raw.carrier,
      company.carrierName, company.personName, companyInfo.company, companyInfo.contactName
    ),
    driverPhone: toText(carrier.driverPhone),
    phone: toText(carrier.phone, company.number, companyInfo.phone),
    email: toText(carrier.email, company.email, companyInfo.email),
    truckNumber: toText(carrier.truckNumber),
  };

  const equipment = [raw.loadingEquipment, raw.equipment, raw.equipmentRequirement, form.loadingEquipment].find(
    (list): list is unknown[] => Array.isArray(list) && list.length > 0
  );

  return {
    ...(raw as Partial<ConstructionDelivery>),
    deliveryId: toText(raw.deliveryId, raw._id),
    deliveryNumber: toText(raw.deliveryNumber),
    status: toText(raw.status, overview.status),
    statusHistory: Array.isArray(raw.statusHistory) ? raw.statusHistory : [],
    description: toText(raw.description, form.description, form.loadDescription, info.description),
    materialType: toText(raw.materialType, form.materialType, info.materialCategory),
    loadWeight: toNumber(raw.loadWeight, load.weight, form.loadWeight, size.totalWeight),
    packageCount: toNumber(raw.packageCount, load.packageCount, form.packageCount, size.packageCount) || null,
    loadingEquipment: (equipment || []).map((item) => toText(item)).filter(Boolean),
    schedule: {
      pickupDate: toText(schedule.pickupDate, raw.pickupDate, form.pickupDate, info.pickupDate) || null,
      pickupTime: toText(schedule.pickupTime, raw.pickupTime, form.pickupTime),
      deliveryDate:
        toText(
          schedule.deliveryDate, raw.deliveryDate, form.deliveryDate, plantSchedule.deliveryDate, overview.deliveryDate
        ) || null,
      deliveryTime: toText(schedule.deliveryTime, raw.deliveryTime, form.deliveryTime),
      timings: toText(schedule.timings, raw.timings, form.timings, plantSchedule.timeWindow, overview.timeWindow),
    },
    pickupLocation: toText(raw.pickupLocation, form.pickupLocation, plantSchedule.pickupAddress),
    deliveryLocation: toText(
      raw.deliveryLocation, form.deliveryLocation, plantSchedule.dropoffAddress, overview.siteAddress
    ),
    stagingArea: toText(raw.stagingArea),
    notes: toText(
      raw.notes, raw.siteCoordinationNotes, site.specialNotes, site.siteInstructions,
      form.additionalNotes, form.specialRequirements
    ),
    receivingPoc: toText(
      raw.receivingPoc, contact.name, contact.contactName,
      contactDetails.receivingPoc, poc.receivingPoc, form.receivingPoc
    ),
    pickupContactPhone: toText(
      raw.pickupContactPhone, contact.phone,
      contactDetails.pickupContactPhone, poc.pickupContactPhone, form.pickupContactPhone
    ),
    carrier: Object.values(carrierFields).some(Boolean) ? carrierFields : null,
  };
}
