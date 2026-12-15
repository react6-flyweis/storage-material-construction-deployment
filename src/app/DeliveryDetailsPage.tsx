import React, { useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Phone,
  Mail,
  Truck,
  Building2,
  Download,
  FileText,
  Package,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Layers,
  Wrench,
  AlertCircle,
  StickyNote,
  Scale,
  Boxes,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  getDeliveriesApi,
  getDeliveryDetailsApi,
  getProjectMaterialDeliveriesApi,
  getProjectMaterialDeliveryDetailApi,
  downloadDeliveryPackingListApi,
  downloadDeliveryBillOfLadingApi,
} from "@/api/projects.api";
import { Card } from "@/components/ui/card";
import { ProjectDetailsHeader } from "@/components/projects/details/ProjectDetailsHeader";
import type { ConstructionDelivery, DeliveryCard, DeliveryStatusHistoryItem } from "@/types/projects.types";
import { parseDeliveryDate } from "@/utils/deliveryDate";
import { normalizeDelivery, toText } from "@/utils/normalizeDelivery";
import { getDeliveryStaff } from "@/components/materials/deliveryStaff.utils";
import DeliveryStaffCard from "@/components/materials/DeliveryStaffCard";
import AssignDeliveryStaffDialog, {
  type DeliveryStaffSlot,
} from "@/components/materials/AssignDeliveryStaffDialog";

const statusStyles: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  scheduled: { bg: "bg-[#E6F0FF]", text: "text-[#155DFC]", dot: "bg-[#155DFC]", label: "Scheduled" },
  material_prepared: { bg: "bg-[#EEF2FF]", text: "text-[#4F46E5]", dot: "bg-[#4F46E5]", label: "Material Prepared" },
  loaded: { bg: "bg-[#FDF4FF]", text: "text-[#C026D3]", dot: "bg-[#C026D3]", label: "Loaded" },
  picked_up: { bg: "bg-[#FFF7ED]", text: "text-[#EA580C]", dot: "bg-[#EA580C]", label: "Picked Up" },
  in_transit: { bg: "bg-[#EFF6FF]", text: "text-[#2563EB]", dot: "bg-[#2563EB]", label: "In Transit" },
  staged: { bg: "bg-[#FEFCE8]", text: "text-[#CA8A04]", dot: "bg-[#CA8A04]", label: "Staged" },
  dispatched_to_site: { bg: "bg-[#ECFDF5]", text: "text-[#059669]", dot: "bg-[#059669]", label: "Dispatched To Site" },
  delivered: { bg: "bg-[#E6FFEF]", text: "text-[#00C853]", dot: "bg-[#00C853]", label: "Delivered" },
  partial_received: { bg: "bg-[#FFFBEB]", text: "text-[#D97706]", dot: "bg-[#D97706]", label: "Partial Received" },
  received: { bg: "bg-[#E6FFEF]", text: "text-[#00C853]", dot: "bg-[#00C853]", label: "Received" },
  confirmed: { bg: "bg-[#E6FFEF]", text: "text-[#00C853]", dot: "bg-[#00C853]", label: "Confirmed" },
};

const formatDateTime = (dateStr?: string | null, timeStr?: string | null) => {
  if (!dateStr) return "-";
  try {
    const d = parseDeliveryDate(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const dateFormatted = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    return `${dateFormatted}${timeStr ? `, ${timeStr}` : ""}`;
  } catch {
    return dateStr;
  }
};

const getPocInitials = (name?: string | null) => {
  if (!name || name === "-") return "POC";
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "POC"
  );
};

const CARD_CLASS = "p-5 sm:p-6 bg-white border border-gray-100 shadow-sm rounded-xl";
const HEADING_CLASS = "text-base sm:text-lg font-bold text-gray-900 tracking-tight";

interface SectionCardProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  /** Product tour anchor. */
  tourId?: string;
}

// Card with the shared panel styling and a standard heading.
function SectionCard({ title, children, className = "", tourId }: SectionCardProps) {
  return (
    <Card data-tour={tourId} className={`${CARD_CLASS} ${className}`}>
      <h2 className={`${HEADING_CLASS} mb-4`}>{title}</h2>
      {children}
    </Card>
  );
}

interface FieldProps {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  className?: string;
}

// Label/value pair in the style of ProjectSummaryCard.
function Field({ icon: Icon, label, value, className = "" }: FieldProps) {
  return (
    <div className={`flex items-start gap-3 min-w-0 ${className}`}>
      <Icon className="w-5 h-5 text-gray-400 shrink-0 mt-0.5" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-gray-500">{label}</p>
        <p className="text-xs sm:text-sm font-semibold text-gray-900 mt-0.5 break-words">{value}</p>
      </div>
    </div>
  );
}

const SkeletonCard = ({ children }: { children: React.ReactNode }) => (
  <div className="p-6 bg-white border border-gray-100 rounded-xl space-y-4">{children}</div>
);

const SkeletonFields = ({ count, cols }: { count: number; cols: string }) => (
  <div className={`grid gap-4 sm:gap-6 ${cols}`}>
    {Array.from({ length: count }, (_, n) => (
      <div key={n} className="flex items-start gap-3">
        <div className="w-5 h-5 bg-gray-200 rounded shrink-0" />
        <div className="space-y-1.5">
          <div className="w-20 h-3 bg-gray-200 rounded" />
          <div className="w-28 h-4 bg-gray-100 rounded" />
        </div>
      </div>
    ))}
  </div>
);

function DeliveryDetailsSkeleton() {
  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto animate-pulse">
      <div className="flex items-center gap-4">
        <div className="w-20 h-9 bg-gray-200 rounded-lg" />
        <div className="w-64 h-8 bg-gray-200 rounded-md" />
        <div className="w-24 h-6 bg-gray-200 rounded-full" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
        <div className="space-y-6 min-w-0">
          <SkeletonCard>
            <div className="w-32 h-5 bg-gray-200 rounded" />
            <div className="h-14 bg-gray-50 rounded-lg" />
          </SkeletonCard>
          <SkeletonCard>
            <div className="w-40 h-5 bg-gray-200 rounded" />
            <SkeletonFields count={3} cols="grid-cols-1 sm:grid-cols-3" />
          </SkeletonCard>
          <SkeletonCard>
            <div className="w-44 h-5 bg-gray-200 rounded" />
            <SkeletonFields count={4} cols="grid-cols-1 sm:grid-cols-2" />
          </SkeletonCard>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2].map((n) => (
              <SkeletonCard key={n}>
                <div className="w-36 h-5 bg-gray-200 rounded" />
                <SkeletonFields count={3} cols="grid-cols-1" />
              </SkeletonCard>
            ))}
          </div>
        </div>
        <div className="space-y-6 min-w-0">
          {[1, 2, 3, 4].map((n) => (
            <SkeletonCard key={n}>
              <div className="w-36 h-5 bg-gray-200 rounded" />
              <div className="h-20 bg-gray-50 rounded-lg" />
            </SkeletonCard>
          ))}
        </div>
      </div>
    </div>
  );
}

const CLOSED_STATUSES = ["delivered", "cancelled", "canceled"];

const toTitleCase = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

// Params of the main list; they are part of its query key.
const PROJECT_DELIVERIES_PARAMS = { limit: 100, sortBy: "DeliveryDate" };

interface DeliveryRow {
  id: string;
  delivery: ConstructionDelivery;
  isFreight: boolean;
}

const getRowDate = (d: ConstructionDelivery): Date | null => {
  const value = d.schedule?.deliveryDate;
  const date = value ? parseDeliveryDate(value) : null;
  return date && !isNaN(date.getTime()) ? date : null;
};

// Plant freight list: the shape isn't documented, so accept a list or { deliveries: [...] }.
const getFreightList = (res?: { data?: unknown }): unknown[] => {
  const body = res?.data as { data?: unknown } | undefined;
  const raw = (body?.data ?? body) as { deliveries?: unknown } | unknown[] | undefined;
  const list = Array.isArray(raw) ? raw : raw?.deliveries;
  return Array.isArray(list) ? list : [];
};

// Earliest open delivery dated today or later, else the most recent by date, else the first.
const pickDefaultRow = (rows: DeliveryRow[]): DeliveryRow => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dated = rows
    .map((row) => ({ row, date: getRowDate(row.delivery) }))
    .filter((item): item is { row: DeliveryRow; date: Date } => item.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const upcoming = dated.find(
    ({ row, date }) => date >= today && !CLOSED_STATUSES.includes(row.delivery.status?.toLowerCase())
  );
  return upcoming?.row || dated[dated.length - 1]?.row || rows[0];
};

// Freight carries pickup/carrier/load fields. Calendar deliveries don't.
const isFreightRecord = (d: ConstructionDelivery) =>
  Boolean(d.pickupLocation || d.carrier || d.loadWeight || d.packageCount);

interface DeliveryPickerProps {
  rows: DeliveryRow[];
  selectedId: string;
  onSelect: (id: string) => void;
}

// Native select: keyboard accessible, and mobile shows its own list for long lists.
function DeliveryPicker({ rows, selectedId, onSelect }: DeliveryPickerProps) {
  return (
    <Card className="p-4 bg-white border border-gray-100 shadow-sm rounded-xl">
      <label htmlFor="delivery-picker" className="block text-xs font-medium text-gray-500 mb-1.5">
        Delivery ({rows.length})
      </label>
      <select
        id="delivery-picker"
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="w-full min-w-0 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs sm:text-sm font-semibold text-gray-900 cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-accent"
      >
        {rows.map(({ id, delivery, isFreight }) => {
          const date = getRowDate(delivery);
          const status = statusStyles[delivery.status?.toLowerCase()]?.label || toTitleCase(delivery.status || "scheduled");
          const parts = [
            delivery.deliveryNumber || id,
            (delivery as { title?: string }).title,
            date?.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
            status,
            isFreight ? "Plant freight" : "",
          ];
          return (
            <option key={id} value={id}>
              {parts.filter(Boolean).join(" · ")}
            </option>
          );
        })}
      </select>
    </Card>
  );
}

export default function DeliveryDetailsPage() {
  const navigate = useNavigate();
  const { id: paramId, deliveryId: paramDeliveryId } = useParams<{ id?: string; deliveryId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  // Route can be /delivery-details/:id or /projects/:id/material-delivery or /projects/:id/delivery-details/:deliveryId
  const isMaterialDeliveryRoute = window.location.pathname.includes("/material-delivery");
  const projectId = isMaterialDeliveryRoute ? paramId || "" : "";
  const urlDeliveryId = searchParams.get("id") || "";
  const routeDeliveryId = paramDeliveryId || (!isMaterialDeliveryRoute ? paramId : "") || urlDeliveryId;

  // The assign dialog belongs to one delivery; it never carries over to another.
  const [assignTarget, setAssignTarget] = useState<{ deliveryId: string; slot: DeliveryStaffSlot } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [defaultRowId, setDefaultRowId] = useState("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // 1. Material-delivery route: the project's deliveries, refreshed by DELIVERY_QUERY_KEYS on save.
  const projectDeliveriesQuery = useQuery({
    queryKey: ["deliveries", "project-page", projectId, PROJECT_DELIVERIES_PARAMS],
    queryFn: () => getDeliveriesApi({ leadId: projectId, ...PROJECT_DELIVERIES_PARAMS }),
    enabled: Boolean(projectId),
    retry: 1,
  });

  // Plant freight list (read-only, no staff on rows).
  const freightQuery = useQuery({
    queryKey: ["project-material-deliveries", "list", projectId],
    queryFn: () => getProjectMaterialDeliveriesApi(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  const projectDeliveries = projectDeliveriesQuery.data?.data?.data?.deliveries;
  const freightDeliveries = freightQuery.data;
  const rows = useMemo<DeliveryRow[]>(() => {
    const main = (projectDeliveries || [])
      .map(normalizeDelivery)
      .map((delivery) => ({ id: delivery.deliveryId, delivery, isFreight: false }));
    const known = new Set(main.map((row) => row.id));
    const freight = getFreightList(freightDeliveries)
      .map(normalizeDelivery)
      .map((delivery) => ({ id: delivery.deliveryId, delivery, isFreight: true }))
      .filter((row) => row.id && !known.has(row.id));
    return [...main.filter((row) => row.id), ...freight];
  }, [projectDeliveries, freightDeliveries]);

  // Both lists settled, so the default can't change when the second one arrives.
  const listsSettled = projectDeliveriesQuery.isSuccess && (freightQuery.isSuccess || freightQuery.isError);

  // Chosen once and kept, so background refetches don't move the user to another delivery.
  const keptDefault = rows.find((row) => row.id === defaultRowId);
  if (isMaterialDeliveryRoute && listsSettled && rows.length > 0 && !keptDefault) {
    setDefaultRowId(pickDefaultRow(rows).id);
  }
  const selectedRow = isMaterialDeliveryRoute
    ? rows.find((row) => row.id === urlDeliveryId) || keptDefault
    : undefined;
  const resolvedDeliveryId = isMaterialDeliveryRoute ? selectedRow?.id || "" : routeDeliveryId;

  const handleSelectDelivery = (id: string) => {
    setAssignTarget(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("id", id);
        return next;
      },
      { replace: true }
    );
  };

  // 2. Single delivery: the saved card for deliveries, the plant detail for freight.
  const isFreightRow = Boolean(selectedRow?.isFreight);
  const { data: deliveryRes, isLoading: isDeliveryLoading } = useQuery({
    queryKey: isFreightRow
      ? ["project-material-deliveries", "detail", projectId, resolvedDeliveryId]
      : ["delivery-details", resolvedDeliveryId],
    queryFn: () =>
      isFreightRow
        ? getProjectMaterialDeliveryDetailApi(projectId, resolvedDeliveryId)
        : getDeliveryDetailsApi(resolvedDeliveryId),
    enabled: Boolean(resolvedDeliveryId),
    retry: 1,
  });

  // Freight detail is undocumented: data.delivery, else data, else the list row.
  const detailData = deliveryRes?.data?.data as
    | { delivery?: ConstructionDelivery; card?: DeliveryCard }
    | undefined;
  const detailDelivery = detailData?.delivery || (isFreightRow ? detailData : undefined);
  const card = isFreightRow ? undefined : detailData?.card;
  const delivery: ConstructionDelivery | undefined =
    detailDelivery || selectedRow
      ? normalizeDelivery({
          ...selectedRow?.delivery,
          // Empty detail fields keep the list row's value.
          ...Object.fromEntries(Object.entries(detailDelivery || {}).filter(([, v]) => v !== null && v !== "")),
        })
      : undefined;

  const staff = getDeliveryStaff(card, delivery);
  const activeDeliveryId = card?.deliveryId || delivery?.deliveryId || resolvedDeliveryId;
  const assignSlot = assignTarget?.deliveryId === activeDeliveryId ? assignTarget.slot : null;
  const deliveryStatus = String(card?.status || delivery?.status || "").toLowerCase();
  // The API rejects updates to delivered and cancelled deliveries, and construction can't edit plant freight.
  const canAssignStaff = Boolean(
    activeDeliveryId && delivery && !isFreightRow && !CLOSED_STATUSES.includes(deliveryStatus)
  );

  // Download mutations
  const downloadPackingListMutation = useMutation({
    mutationFn: () => downloadDeliveryPackingListApi(activeDeliveryId),
    onSuccess: (res) => {
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `PackingList_${delivery?.deliveryNumber || activeDeliveryId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast("Packing list downloaded successfully.");
    },
    onError: () => {
      showToast("Failed to download packing list.");
    },
  });

  const downloadBillOfLadingMutation = useMutation({
    mutationFn: () => downloadDeliveryBillOfLadingApi(activeDeliveryId),
    onSuccess: (res) => {
      const blob = new Blob([res.data], { type: "application/pdf" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `BillOfLading_${delivery?.deliveryNumber || activeDeliveryId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast("Bill of lading downloaded successfully.");
    },
    onError: () => {
      showToast("Failed to download bill of lading.");
    },
  });

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/delivery-tracking");
    }
  };

  const retryLists = () => {
    projectDeliveriesQuery.refetch();
    if (freightQuery.isError) freightQuery.refetch();
  };

  // isLoading is false for disabled queries and background refetches, so saves never blank the page.
  // The material-delivery route stays in its skeleton until both lists settle and a delivery is chosen.
  if (isMaterialDeliveryRoute) {
    if (projectDeliveriesQuery.isLoading || (projectDeliveriesQuery.isSuccess && !listsSettled)) {
      return <DeliveryDetailsSkeleton />;
    }
    // Without the main list every delivery would look like read-only freight, so don't guess.
    const mainFailed = projectDeliveriesQuery.isError && !projectDeliveriesQuery.data;
    const bothEmpty = rows.length === 0 && freightQuery.isSuccess;
    if (mainFailed || (rows.length === 0 && !bothEmpty)) {
      return (
        <div className="max-w-4xl mx-auto py-16 px-4 text-center">
          <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Couldn't Load Deliveries</h2>
          <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
            Something went wrong while loading this project's deliveries.
          </p>
          <button
            onClick={retryLists}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-accent hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      );
    }
  } else if (isDeliveryLoading) {
    return <DeliveryDetailsSkeleton />;
  }

  const picker = rows.length > 1 && selectedRow && (
    <DeliveryPicker rows={rows} selectedId={selectedRow.id} onSelect={handleSelectDelivery} />
  );

  if (isDeliveryLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        {picker}
        <DeliveryDetailsSkeleton />
      </div>
    );
  }

  if (!delivery) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4 text-center">
        <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">
          {isMaterialDeliveryRoute ? "No Material Delivery Found" : "Delivery Not Found"}
        </h2>
        <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
          {isMaterialDeliveryRoute
            ? "There are currently no confirmed or scheduled material deliveries for this project."
            : "The requested delivery details could not be found or loaded."}
        </p>
        <button
          onClick={handleBack}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-accent hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isMaterialDeliveryRoute ? "Back to Project" : "Go Back"}</span>
        </button>
      </div>
    );
  }

  const statusHistory: DeliveryStatusHistoryItem[] = delivery.statusHistory || [];
  const activeStatus =
    card?.status ||
    delivery.status ||
    (statusHistory.length > 0 ? statusHistory[statusHistory.length - 1]?.status : null) ||
    "scheduled";

  const normStatus = (activeStatus || "").toLowerCase().replace(/[\s-]+/g, "_");
  const currentBadge = statusStyles[normStatus] || {
    bg: "bg-gray-100",
    text: "text-gray-700",
    dot: "bg-gray-500",
    label: activeStatus ? toTitleCase(activeStatus) : "Scheduled",
  };

  interface StatusStep {
    label: string;
    status: "current" | "completed";
    timestamp?: string;
  }

  const steps: StatusStep[] =
    statusHistory.length > 0
      ? statusHistory.map((item, idx): StatusStep => {
          const isCurrent = idx === statusHistory.length - 1;
          return {
            label: item.status ? toTitleCase(item.status) : "-",
            status: isCurrent ? "current" : "completed",
            timestamp: item.changedAt,
          };
        })
      : [{ label: toTitleCase(activeStatus), status: "current", timestamp: undefined }];

  const del = delivery;

  // The card's stagingArea holds the delivery's notes and its deliveryLocation the section/location.
  // Freight (pickup, carrier or load fields present) uses stagingArea as a real staging area and
  // keeps its notes in `notes`; a calendar delivery has no staging area, so stagingArea is its notes.
  const isFreight = isFreightRow || isFreightRecord(del);
  const deliveryNumber = card?.deliveryNumber || del.deliveryNumber || del.deliveryId || resolvedDeliveryId || "-";
  const title = toText(card?.title, card?.loadDescription);
  const projectName = card?.project?.projectName || del.project?.projectName || del.project?.jobId || "-";
  const receivingPoc = del.receivingPoc || toText(del.siteContact?.contactName) || "-";
  const pocPhone = del.pickupContactPhone || toText(del.siteContact?.phone) || del.carrier?.phone || "-";
  const pocTitle = del.siteContact?.contactTitle || "Site Receiving Lead";
  const deliveryDate = formatDateTime(card?.schedule?.deliveryDate || del.schedule?.deliveryDate, null);
  const timeWindow = card?.schedule?.deliveryTime || del.schedule?.deliveryTime || del.schedule?.timings || "-";
  const siteAddress = toText(card?.deliveryLocation, del.deliveryLocation, del.project?.location) || "-";
  const originAddress = del.pickupLocation || "-";
  const description = toText(card?.description, del.description) || "-";
  const materialType = del.materialType || "-";
  const pickupDate = formatDateTime(del.schedule?.pickupDate, null);
  const pickupTime = del.schedule?.pickupTime || "-";
  const stagingArea = (isFreight && toText(card?.stagingArea, del.stagingArea)) || "-";
  const formattedWeight = del.loadWeight ? `${Number(del.loadWeight).toLocaleString()} lbs` : "-";
  const packageCount = del.packageCount ? `${del.packageCount} Packages` : "-";
  const loadingEquipment = del.loadingEquipment?.length ? del.loadingEquipment.join(", ") : "-";
  const notes = (isFreight ? del.notes : toText(card?.stagingArea, del.notes, del.stagingArea)) || "-";
  const carrierDriver = del.carrier?.driverName || "-";
  const carrierPhone = del.carrier?.driverPhone || del.carrier?.phone || "-";
  const carrierEmail = del.carrier?.email || "-";
  const truckNumber = del.carrier?.truckNumber || "-";

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Toast message */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 bg-emerald-600 text-white font-semibold px-5 py-3 rounded-xl shadow-lg flex items-center gap-2 animate-in fade-in duration-200">
          <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {picker}

      {freightQuery.isError && (
        <p className="text-xs font-medium text-amber-700">Plant freight couldn't be loaded.</p>
      )}

      {/* Header: back + title, status badge beside it (status is shown only here) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <ProjectDetailsHeader title={`Delivery Details- ${deliveryNumber}`} onBack={handleBack} />
        </div>
        <span
          data-tour="delivery-status"
          className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold ${currentBadge.bg} ${currentBadge.text}`}
        >
          <span className={`w-2 h-2 rounded-full ${currentBadge.dot}`} />
          {currentBadge.label}
        </span>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        {/* Left Column */}
        <div className="space-y-6 min-w-0">
          {/* Delivery Flow (freight only) */}
          {isFreight && (
            <SectionCard tourId="delivery-flow" title="Delivery Flow">
              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
                <Field icon={Truck} label="Origin" value={originAddress} />
                <ArrowRight className="hidden sm:block w-5 h-5 text-brand-accent shrink-0" />
                <Field icon={MapPin} label="Destination" value={siteAddress} />
              </div>
            </SectionCard>
          )}

          {/* Delivery Overview */}
          <SectionCard tourId="delivery-overview" title="Delivery Overview">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              <Field icon={Building2} label="Project" value={projectName} />
              <Field icon={Calendar} label="Delivery Date" value={deliveryDate} />
              {timeWindow !== "-" && <Field icon={Clock} label="Time Window / ETA" value={timeWindow} />}
              {!isFreight && siteAddress !== "-" && (
                <Field icon={MapPin} label="Section / Location" value={siteAddress} className="sm:col-span-3" />
              )}
            </div>
          </SectionCard>

          {/* Delivery Information */}
          <SectionCard title="Delivery Information">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              {title && <Field icon={FileText} label="Title" value={title} className="sm:col-span-2" />}
              <Field icon={Package} label="Description" value={description} className="sm:col-span-2" />
              {notes !== "-" && (
                <Field icon={StickyNote} label="Notes" value={notes} className="sm:col-span-2" />
              )}
              {materialType !== "-" && <Field icon={Layers} label="Material Type" value={materialType} />}
              {pickupDate !== "-" && <Field icon={Calendar} label="Pickup Date" value={pickupDate} />}
              {pickupTime !== "-" && <Field icon={Clock} label="Pickup Time" value={pickupTime} />}
              {loadingEquipment !== "-" && (
                <Field icon={Wrench} label="Required Loading Equipment" value={loadingEquipment} />
              )}
            </div>
          </SectionCard>

          {/* Carrier & Load (freight only) */}
          {isFreight && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <SectionCard title="Carrier & Driver">
                <div className="space-y-4">
                  <Field icon={Truck} label="Driver" value={carrierDriver !== "-" ? carrierDriver : "Assigned Carrier"} />
                  {truckNumber !== "-" && <Field icon={Truck} label="Truck" value={truckNumber} />}
                  <Field icon={Phone} label="Phone" value={carrierPhone} />
                  {carrierEmail !== "-" && <Field icon={Mail} label="Email" value={carrierEmail} />}
                </div>
              </SectionCard>

              <SectionCard title="Load & Quantity">
                <div className="space-y-4">
                  <Field icon={Scale} label="Load Weight" value={formattedWeight} />
                  <Field icon={Boxes} label="Package Count" value={packageCount} />
                  {stagingArea !== "-" && <Field icon={Warehouse} label="Staging Area" value={stagingArea} />}
                </div>
              </SectionCard>
            </div>
          )}
        </div>

        {/* Right Column / Sidebar */}
        <div className="space-y-6 min-w-0">
          {/* Receiving Point of Contact (when known) */}
          {(receivingPoc !== "-" || pocPhone !== "-") && (
            <SectionCard tourId="delivery-poc" title="Receiving Point of Contact">
              <div className="space-y-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-brand-light text-brand-blue flex items-center justify-center font-bold text-sm shrink-0">
                    {getPocInitials(receivingPoc)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-gray-900 break-words">{receivingPoc}</p>
                    <p className="text-xs font-medium text-gray-500">{pocTitle}</p>
                  </div>
                </div>
                <Field icon={Phone} label="Phone" value={pocPhone} />
              </div>
            </SectionCard>
          )}

          {/* Delivery Staff */}
          <SectionCard title="Delivery Staff">
            <DeliveryStaffCard
              projectManager={staff.projectManager}
              installer={staff.installer}
              staffReminder={staff.staffReminder}
              onAssign={
                canAssignStaff ? (slot) => setAssignTarget({ deliveryId: activeDeliveryId, slot }) : undefined
              }
            />
          </SectionCard>

          {canAssignStaff && (
            <AssignDeliveryStaffDialog
              key={activeDeliveryId}
              slot={assignSlot}
              onClose={() => setAssignTarget(null)}
              deliveryId={activeDeliveryId}
              deliveryNumber={card?.deliveryNumber || delivery.deliveryNumber}
              current={assignSlot ? staff[assignSlot] : null}
            />
          )}

          {/* Documents & Downloads (the only place the downloads live) */}
          <SectionCard tourId="delivery-documents" title="Documents & Downloads">
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => downloadPackingListMutation.mutate()}
                disabled={downloadPackingListMutation.isPending}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors text-left cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Download className="w-4 h-4 text-brand-accent shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-gray-900">Download Packing List</span>
                </span>
                {downloadPackingListMutation.isPending && (
                  <Loader2 className="w-4 h-4 text-brand-accent animate-spin shrink-0" />
                )}
              </button>

              <button
                type="button"
                onClick={() => downloadBillOfLadingMutation.mutate()}
                disabled={downloadBillOfLadingMutation.isPending}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors text-left cursor-pointer disabled:opacity-50"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <FileText className="w-4 h-4 text-brand-accent shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold text-gray-900">Download Bill of Lading (BOL)</span>
                </span>
                {downloadBillOfLadingMutation.isPending && (
                  <Loader2 className="w-4 h-4 text-brand-accent animate-spin shrink-0" />
                )}
              </button>
            </div>
          </SectionCard>

          {/* Status History */}
          <SectionCard tourId="delivery-history" title="Status History">
            {steps.length > 0 ? (
              <div className="space-y-4 relative pl-4 border-l-2 border-brand-light ml-2">
                {steps
                  .slice()
                  .reverse()
                  .map((step, idx) => (
                    <div key={idx} className="relative space-y-1">
                      <div
                        className={`absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full ${
                          step.status === "current"
                            ? "bg-brand-accent ring-4 ring-brand-light"
                            : "bg-emerald-500 ring-4 ring-emerald-50"
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs sm:text-sm font-semibold text-gray-900">{step.label}</p>
                        {step.status === "current" && (
                          <span className="text-[10px] font-bold text-brand-blue bg-brand-light px-2 py-0.5 rounded-full uppercase">
                            Current
                          </span>
                        )}
                      </div>
                      {step.timestamp && (
                        <p className="text-xs font-medium text-gray-500">{formatDateTime(step.timestamp)}</p>
                      )}
                    </div>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-gray-500">No status history available.</p>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
