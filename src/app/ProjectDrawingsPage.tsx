import { useState, useMemo } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  Eye,
  ArrowDown,
  FileText,
  X,
  Check,
  Loader2,
  AlertCircle,
  Film,
  Image as ImageIcon,
  Plus,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  getProjectDetailsApi,
  getProjectDrawingsApi,
  getConstructionLeadMediaApi,
} from "@/api/projects.api";
import filePdfIcon from "@/assets/pdficon.svg";
import DrawingModel from "@/components/drawingModel";
import {
  type DrawingStatusType,
  statusStyles,
  normalizeDrawingStatus,
  formatDateTime,
  isImageFile,
  isVideoFile,
  downloadFile,
} from "@/utils/drawings.utils";

export interface DrawingItem {
  id: string;
  name: string;
  version: string;
  versionNumber: number;
  status: DrawingStatusType;
  rawStatus: string;
  rejectionReason?: string;
  customerSuggestions?: string;
  comments?: any[];
  fileUrl: string;
  thumbnailUrl?: string;
  uploadedAt: string;
  reviewedAt?: string;
  uploadedBy?: string;
  location?: string;
  type: "drawing" | "photo" | "video";
}

export interface BuildingDrawingGroup {
  buildingId: string;
  buildingNumber: number;
  status: DrawingStatusType;
  drawings: DrawingItem[];
}

export default function ProjectDrawingsPage() {
  const navigate = useNavigate();
  const { id: paramId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const projectId = paramId || searchParams.get("id") || "";

  const [searchTerm, setSearchTerm] = useState("");
  const [activeMainTab, setActiveMainTab] = useState<
    "all" | "drawings" | "media"
  >("all");
  const [activeStatusFilter, setActiveStatusFilter] = useState<string>("all");
  const [mediaTypeFilter, setMediaTypeFilter] = useState<
    "all" | "photo" | "video"
  >("all");

  const [selectedDrawing, setSelectedDrawing] = useState<DrawingItem | null>(
    null,
  );
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isSuccessOpen, setIsSuccessOpen] = useState(false);

  // Fetch project details
  const { data: projectRes } = useQuery({
    queryKey: ["project-details", projectId],
    queryFn: () => getProjectDetailsApi(projectId),
    enabled: Boolean(projectId),
  });

  const projectData = projectRes?.data?.data?.project;
  const projectName =
    projectData?.projectName || projectData?.jobId || "Project";
  const effectiveLeadId = projectData?.leadId || projectData?._id || projectId;

  // Fetch drawings from API (GET /api/construction/projects/:id/building-drawings)
  const { data: drawingsRes, isLoading: isDrawingsLoading } = useQuery({
    queryKey: ["project-drawings", projectId],
    queryFn: () => getProjectDrawingsApi(projectId),
    enabled: Boolean(projectId),
    retry: false,
  });

  // Fetch photos & videos for this lead (GET /api/construction/media/:leadId)
  const {
    data: leadMediaRes,
    isLoading: isMediaLoading,
    refetch: refetchLeadMedia,
  } = useQuery({
    queryKey: ["construction-lead-media", effectiveLeadId],
    queryFn: () => getConstructionLeadMediaApi(effectiveLeadId),
    enabled: Boolean(effectiveLeadId),
    retry: false,
  });

  const isLoading = isDrawingsLoading || isMediaLoading;

  // Ingest building drawings
  const allBuildings = useMemo(() => {
    const apiBuildingsData = drawingsRes?.data?.data?.buildings;
    if (Array.isArray(apiBuildingsData)) {
      return apiBuildingsData.map((b) => ({
        buildingId: b.buildingId || `bldg-${b.buildingNumber}`,
        buildingNumber: b.buildingNumber || 1,
        status: normalizeDrawingStatus(b.latestDrawingStatus),
        drawings: (b.drawings || []).map((d) => {
          const isImg = isImageFile(d.fileName);
          const isVid = isVideoFile(d.fileName);
          const normStatus = normalizeDrawingStatus(d.status);
          return {
            id: d._id || d.fileUrl,
            name: d.fileName || "Drawing",
            version: `Version ${d.versionNumber ?? 1}`,
            versionNumber: d.versionNumber ?? 1,
            status: normStatus,
            rawStatus: d.status,
            rejectionReason: d.rejectionReason || "",
            customerSuggestions: (d as any).customerSuggestions,
            comments: (d as any).comments,
            fileUrl: d.fileUrl || "",
            thumbnailUrl: isImg ? d.fileUrl : undefined,
            uploadedAt: d.uploadedAt || "",
            reviewedAt: d.reviewedAt || "",
            uploadedBy: d.uploadedBy || "Engineer",
            location: projectData?.location || "Site Yard",
            type: (isVid ? "video" : isImg ? "photo" : "drawing") as
              | "drawing"
              | "photo"
              | "video",
          };
        }),
      }));
    }
    return [];
  }, [drawingsRes, projectData]);

  // Ingest photos and videos from media API
  const siteMediaItems: DrawingItem[] = useMemo(() => {
    const resData: any = leadMediaRes?.data?.data;
    const projectItem = Array.isArray(resData?.projects)
      ? resData.projects[0]
      : resData?.project || resData;

    const docs: any[] =
      projectItem?.documents || (Array.isArray(resData) ? resData : []) || [];

    return docs.map((doc: any) => {
      const fileRef = doc.name || doc.url;
      const isVid = doc.type === "video" || isVideoFile(fileRef);
      const isImg = !isVid && isImageFile(fileRef);
      const kind: "drawing" | "photo" | "video" = isVid
        ? "video"
        : isImg
          ? "photo"
          : "drawing";
      const docLabel = /^\s*\[(drawing|shipper|shipper set|drawing set)\]/i.test(
        doc.name ?? "",
      )
        ? "Drawing"
        : "File";
      const badge = isVid ? "Video" : isImg ? "Photo" : docLabel;

      return {
        id: doc._id || doc.url,
        name: doc.name || (isVid ? "Site Video" : isImg ? "Site Photo" : docLabel),
        version: badge,
        versionNumber: 1,
        status: normalizeDrawingStatus(doc.approvalStatus),
        rawStatus: doc.approvalStatus || "approved",
        rejectionReason: doc.rejectionReason || "",
        customerSuggestions: doc.customerSuggestions,
        comments: doc.comments,
        fileUrl: doc.url,
        thumbnailUrl: isImg ? doc.url : undefined,
        uploadedAt: doc.uploadedAt || "",
        reviewedAt: "",
        uploadedBy: doc.uploadedBy || "Site Construction",
        location: projectData?.location || "Site Yard",
        type: kind,
      };
    });
  }, [leadMediaRes, projectData]);

  // Filter site media by search and type
  const filteredSiteMedia = useMemo(() => {
    return siteMediaItems.filter((m) => {
      const matchesSearch =
        !searchTerm || m.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType =
        mediaTypeFilter === "all" || m.type === mediaTypeFilter;
      return matchesSearch && matchesType;
    });
  }, [siteMediaItems, searchTerm, mediaTypeFilter]);

  // Total counts for tabs
  const totalDrawingsCount = useMemo(() => {
    return allBuildings.reduce((acc, b) => acc + b.drawings.length, 0);
  }, [allBuildings]);

  const totalMediaCount = siteMediaItems.length;

  const handleOpenDrawing = (item: DrawingItem) => {
    setSelectedDrawing(item);
    setIsViewModalOpen(true);
  };

  const getLatestCommentText = (item: DrawingItem | null) => {
    if (!item) return "";
    if (item.comments && item.comments.length > 0) {
      const sorted = [...item.comments].sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      });
      return sorted[0]?.text || sorted[0]?.comment || "";
    }
    return item.customerSuggestions || "";
  };

  const selectedDrawingComment = selectedDrawing
    ? getLatestCommentText(selectedDrawing)
    : "";
  const hasRevision = Boolean(
    selectedDrawing &&
    (selectedDrawing.status === "Rejected" ||
      selectedDrawing.rawStatus?.toLowerCase().includes("revision") ||
      selectedDrawing.rawStatus?.toLowerCase().includes("required") ||
      selectedDrawing.rejectionReason ||
      selectedDrawingComment),
  );

  return (
    <div className="space-y-6 pb-14 max-w-6xl mx-auto px-2 sm:px-4">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-4">
          <button
            data-tour="drawings-back"
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate(`/projects/${projectId}`);
              }
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
            <span>Back</span>
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
              {projectName} - Drawings & Media
            </h1>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              Engineering building drawings and site walkthrough photos & videos
            </p>
          </div>
        </div>

        {/* Primary Action: Upload Photos & Videos (Construction Panel uploads media only) */}
        <button
          data-tour="drawings-upload"
          type="button"
          onClick={() => setIsUploadModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#3F63E1] hover:bg-blue-700 text-white text-sm font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Upload Photos & Videos</span>
        </button>
      </div>

      {/* Main Tabs (Outside of card) */}
      <div className="flex items-center gap-2 flex-wrap">
        <div data-tour="drawings-tabs" className="inline-flex bg-[#F3F4F6] p-1 rounded-lg border border-[#E5E7EB] gap-1">
          <button
            type="button"
            onClick={() => setActiveMainTab("all")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeMainTab === "all"
                ? "bg-white text-[#3F63E1] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            All Files
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                activeMainTab === "all"
                  ? "bg-blue-50 text-[#3F63E1]"
                  : "bg-gray-200 text-gray-700"
              }`}
            >
              {totalDrawingsCount + totalMediaCount}
            </span>
          </button>

          <button
            data-tour="drawings-tab-drawings"
            type="button"
            onClick={() => setActiveMainTab("drawings")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeMainTab === "drawings"
                ? "bg-white text-[#3F63E1] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <FileText className="w-4 h-4" />
            Building Drawings
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                activeMainTab === "drawings"
                  ? "bg-blue-50 text-[#3F63E1]"
                  : "bg-gray-200 text-gray-700"
              }`}
            >
              {totalDrawingsCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMainTab("media")}
            className={`px-4 py-2 rounded-md text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
              activeMainTab === "media"
                ? "bg-white text-[#3F63E1] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            Photos & Videos
            <span
              className={`text-xs px-2 py-0.5 rounded-full ${
                activeMainTab === "media"
                  ? "bg-blue-50 text-[#3F63E1]"
                  : "bg-gray-200 text-gray-700"
              }`}
            >
              {totalMediaCount}
            </span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar: Search on Left, Internal Sub-tabs on Right */}
      <div data-tour="drawings-filters" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white border border-gray-200 rounded-xl shadow-xs">
        {/* Left: Search */}
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            placeholder="Search drawings and media..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#F9FAFB] border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-100 placeholder:text-gray-400"
          />
        </div>

        {/* Right: Sub-filter pills */}
        <div className="flex items-center gap-2">
          {activeMainTab === "media" && (
            <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-xs font-medium">
              <button
                type="button"
                onClick={() => setMediaTypeFilter("all")}
                className={`px-3 py-1.5 rounded-md transition cursor-pointer ${
                  mediaTypeFilter === "all"
                    ? "bg-white text-gray-900 shadow-xs font-semibold"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                All Media
              </button>
              <button
                type="button"
                onClick={() => setMediaTypeFilter("photo")}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 cursor-pointer ${
                  mediaTypeFilter === "photo"
                    ? "bg-white text-blue-600 shadow-xs font-semibold"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Photos
              </button>
              <button
                type="button"
                onClick={() => setMediaTypeFilter("video")}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 cursor-pointer ${
                  mediaTypeFilter === "video"
                    ? "bg-white text-purple-600 shadow-xs font-semibold"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Videos
              </button>
            </div>
          )}

          {activeMainTab === "drawings" && (
            <div data-tour="drawings-status-filter" className="flex items-center gap-1 overflow-x-auto bg-gray-100 p-0.5 rounded-lg border border-gray-200 text-xs font-medium">
              {[
                "all",
                "Pending Review",
                "Approved",
                "Revision Required",
                "Rejected",
              ].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setActiveStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-md transition cursor-pointer whitespace-nowrap ${
                    activeStatusFilter === st
                      ? "bg-white text-blue-600 shadow-xs font-semibold"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {st === "all" ? "All Statuses" : st}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-gray-100 shadow-xs">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mb-3" />
          <p className="text-sm font-medium text-gray-600">
            Loading drawings and media...
          </p>
        </div>
      )}

      {/* Section 1: Site Photos & Videos */}
      {!isLoading && (activeMainTab === "all" || activeMainTab === "media") && (
        <div data-tour="drawings-media" className="bg-white border border-gray-100 rounded-xl p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div className="flex items-center gap-2.5">
              <ImageIcon className="w-5 h-5 text-blue-600" />
              <h3 className="text-lg font-bold text-gray-900">
                Site Photos & Videos
              </h3>
              <span className="bg-blue-50 text-[#3F63E1] text-xs font-semibold px-2 py-0.5 rounded-full">
                {filteredSiteMedia.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(true)}
              className="text-xs text-[#3F63E1] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Upload Media
            </button>
          </div>

          {filteredSiteMedia.length === 0 ? (
            <div className="text-center py-8 text-sm text-gray-400 bg-gray-50/50 rounded-lg border border-dashed border-gray-200">
              <p>No site photos or videos match the current filter.</p>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="mt-2 text-xs font-semibold text-[#3F63E1] hover:underline cursor-pointer"
              >
                + Upload a photo or video
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSiteMedia.map((file) => {
                const isVid = file.type === "video";
                return (
                  <div
                    key={file.id}
                    className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-xs relative hover:border-blue-200 transition-all flex flex-col justify-between"
                  >
                    <div className="absolute -top-2.5 right-3 z-10">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          isVid
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : "bg-blue-50 text-blue-700 border-blue-200"
                        }`}
                      >
                        {isVid ? "Video" : "Photo"}
                      </span>
                    </div>

                    <div className="flex items-center gap-3.5">
                      <div className="w-12 h-12 rounded-lg overflow-hidden border border-gray-100 shrink-0 bg-gray-100 flex items-center justify-center">
                        {isVid ? (
                          <div className="w-full h-full bg-purple-100 text-purple-700 flex items-center justify-center">
                            <Film className="w-6 h-6" />
                          </div>
                        ) : file.fileUrl ? (
                          <img
                            src={file.fileUrl}
                            alt={file.name}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-blue-500" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 pr-1">
                        <h5
                          className="text-sm font-bold text-gray-900 truncate"
                          title={file.name}
                        >
                          {file.name}
                        </h5>
                        <p className="text-xs text-gray-500 mt-0.5 font-medium">
                          {formatDateTime(file.uploadedAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => downloadFile(file.fileUrl, file.name)}
                          className="p-1.5 hover:bg-gray-100 rounded-full text-gray-600 transition-colors cursor-pointer"
                          title="Download"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDrawing(file)}
                          className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-full transition-colors cursor-pointer"
                          title="View"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Section 2: Building Drawings */}
      {!isLoading &&
        (activeMainTab === "all" || activeMainTab === "drawings") && (
          <div className="space-y-6">
            {allBuildings.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-200 shadow-xs space-y-3">
                <FileText className="w-12 h-12 text-gray-300 mx-auto" />
                <h3 className="text-base font-bold text-gray-800">
                  No Building Drawings Found
                </h3>
                <p className="text-xs text-gray-500 max-w-sm mx-auto">
                  No structural or architectural drawings have been released for
                  this project yet.
                </p>
              </div>
            ) : (
              allBuildings.map((building) => {
                const filteredDrawings = building.drawings.filter(
                  (d: DrawingItem) => {
                    const matchesSearch =
                      !searchTerm ||
                      d.name.toLowerCase().includes(searchTerm.toLowerCase());
                    const matchesFilter =
                      activeStatusFilter === "all" ||
                      d.status === activeStatusFilter;
                    return matchesSearch && matchesFilter;
                  },
                );

                const overallBadge = statusStyles[building.status] || {
                  bg: "bg-gray-100",
                  text: "text-gray-700",
                  border: "border-gray-200",
                };

                return (
                  <div
                    data-tour="drawings-building"
                    key={building.buildingId}
                    className="bg-white border border-gray-100 rounded-xl p-5 sm:p-6 shadow-xs space-y-5"
                  >
                    {/* Building Header */}
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <div className="flex items-center gap-3">
                        <h3 className="text-lg font-bold text-gray-900">
                          Building {building.buildingNumber} Drawings
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${overallBadge.bg} ${overallBadge.text} ${overallBadge.border}`}
                        >
                          {building.status}
                        </span>
                      </div>
                      <span className="text-xs text-gray-400 font-medium">
                        {building.drawings.length}{" "}
                        {building.drawings.length === 1 ? "sheet" : "sheets"}
                      </span>
                    </div>

                    {filteredDrawings.length === 0 ? (
                      <div className="text-center py-8 text-sm text-gray-400 bg-gray-50/50 rounded-lg border border-dashed border-gray-200">
                        No drawings match the current filter.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredDrawings.map((file: DrawingItem) => {
                          const badge = statusStyles[file.status] || {
                            bg: "bg-gray-100",
                            text: "text-gray-600",
                            border: "border-gray-200",
                          };
                          return (
                            <div
                              key={file.id}
                              className="bg-white border border-gray-200/80 rounded-xl p-3.5 shadow-xs relative hover:border-blue-200 transition-all flex flex-col justify-between"
                            >
                              <div data-tour="drawing-badge" data-tour-status={file.status} className="absolute -top-2.5 right-3 z-10">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg} ${badge.text} ${badge.border}`}
                                >
                                  {file.status}
                                </span>
                              </div>

                              <div className="flex items-center gap-3.5">
                                {file.thumbnailUrl ? (
                                  <div className="w-12 h-12 rounded-lg overflow-hidden border border-gray-200 shrink-0 bg-gray-100">
                                    <img
                                      src={file.thumbnailUrl}
                                      alt={file.name}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                ) : (
                                  <div className="w-12 h-12 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                                    <img
                                      src={filePdfIcon}
                                      alt="PDF"
                                      className="w-6 h-6"
                                    />
                                  </div>
                                )}

                                <div className="flex-1 min-w-0 pr-1">
                                  <h5
                                    className="text-sm font-bold text-gray-900 truncate"
                                    title={file.name}
                                  >
                                    {file.name}
                                  </h5>
                                  <p className="text-xs text-gray-500 mt-0.5 font-medium">
                                    {file.version}
                                  </p>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    data-tour="drawing-download"
                                    type="button"
                                    onClick={() =>
                                      downloadFile(file.fileUrl, file.name)
                                    }
                                    className="p-1.5 hover:bg-gray-100 rounded-full text-gray-600 transition-colors cursor-pointer"
                                    title="Download"
                                  >
                                    <ArrowDown className="w-4 h-4" />
                                  </button>
                                  <button
                                    data-tour="drawing-view"
                                    data-tour-status={file.status}
                                    type="button"
                                    onClick={() => handleOpenDrawing(file)}
                                    className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-full transition-colors cursor-pointer"
                                    title="View"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>

                              {file.status === "Rejected" &&
                                file.rejectionReason && (
                                  <div
                                    className="mt-2.5 pt-2 border-t border-red-100 flex items-center gap-1.5 text-[11px] text-red-600 font-medium"
                                    title={file.rejectionReason}
                                  >
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-500" />
                                    <span className="truncate">
                                      Reason: {file.rejectionReason}
                                    </span>
                                  </div>
                                )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

      {/* View Drawing / Media Modal */}
      {isViewModalOpen && selectedDrawing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div data-tour="drawing-view-modal" data-tour-status={selectedDrawing.status} className="bg-white rounded-2xl shadow-xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-white">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-lg font-bold text-gray-900">
                    {selectedDrawing.name}
                  </h3>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      statusStyles[selectedDrawing.status]?.bg || "bg-gray-100"
                    } ${statusStyles[selectedDrawing.status]?.text || "text-gray-700"} ${
                      statusStyles[selectedDrawing.status]?.border ||
                      "border-gray-200"
                    }`}
                  >
                    {selectedDrawing.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500 font-medium">
                  <span className="font-semibold text-gray-700">
                    {selectedDrawing.version}
                  </span>
                  <span>•</span>
                  <span>
                    Location: {selectedDrawing.location || "Site Yard"}
                  </span>
                  <span>•</span>
                  <span>
                    Uploaded: {formatDateTime(selectedDrawing.uploadedAt)}
                  </span>
                  {selectedDrawing.reviewedAt && (
                    <>
                      <span>•</span>
                      <span>
                        Reviewed: {formatDateTime(selectedDrawing.reviewedAt)}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button
                data-tour-close
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                className="p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-700 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Rejection Note inside Modal if Rejected */}
            {selectedDrawing.status === "Rejected" &&
              selectedDrawing.rejectionReason && (
                <div data-tour="drawing-rejection" className="mx-6 mt-4 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <h5 className="text-xs font-bold text-red-800">
                      Drawing Rejected
                    </h5>
                    <p className="text-xs text-red-700 mt-0.5 font-medium">
                      Reason: {selectedDrawing.rejectionReason}
                    </p>
                  </div>
                </div>
              )}

            {/* Modal Body Preview */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F8FAFC] flex items-center justify-center min-h-[350px]">
              {selectedDrawing.type === "video" ||
              isVideoFile(selectedDrawing.fileUrl || selectedDrawing.name) ? (
                <video
                  src={selectedDrawing.fileUrl}
                  controls
                  autoPlay
                  className="max-h-[60vh] max-w-full rounded-lg shadow-sm"
                />
              ) : selectedDrawing.thumbnailUrl ||
                selectedDrawing.type === "photo" ||
                isImageFile(selectedDrawing.fileUrl || selectedDrawing.name) ? (
                <img
                  src={selectedDrawing.fileUrl}
                  alt={selectedDrawing.name}
                  className="max-h-[60vh] max-w-full object-contain rounded-lg shadow-sm"
                />
              ) : (
                <div className="w-full h-[60vh] bg-white rounded-lg border border-gray-200 flex flex-col items-center justify-center p-6 text-center">
                  <FileText className="w-16 h-16 text-blue-600 mb-3" />
                  <h4 className="text-base font-bold text-gray-900 mb-1">
                    {selectedDrawing.name}
                  </h4>
                  <p className="text-xs text-gray-500 max-w-sm mb-4">
                    PDF Document Preview. Click download below to save and
                    inspect the full high-res structural sheets.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        selectedDrawing.fileUrl,
                        selectedDrawing.name,
                      )
                    }
                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                    <span>Download Full PDF</span>
                  </button>
                </div>
              )}
            </div>

            {/* Revision Messages Section */}
            {hasRevision && (
              <div data-tour="drawing-revision" className="px-6 py-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-6 bg-white">
                <div className="space-y-1.5">
                  <h4 className="text-sm font-bold text-gray-900">
                    Revision Message
                  </h4>
                  <p className="text-xs md:text-sm text-gray-700 leading-relaxed">
                    {selectedDrawing.rejectionReason || "—"}
                  </p>
                </div>
                <div className="space-y-1.5 border-l-0 md:border-l border-gray-200 md:pl-6">
                  <h4 className="text-sm font-bold text-gray-900">
                    Customer Suggestions
                  </h4>
                  <p className="text-xs md:text-sm text-gray-700 leading-relaxed">
                    {selectedDrawingComment || "—"}
                  </p>
                </div>
              </div>
            )}

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-100 bg-white flex flex-wrap items-center justify-between gap-3">
              <button
                data-tour="drawing-modal-download"
                type="button"
                onClick={() =>
                  downloadFile(selectedDrawing.fileUrl, selectedDrawing.name)
                }
                className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <ArrowDown className="w-4 h-4" />
                <span>Download File</span>
              </button>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setIsViewModalOpen(false)}
                  className="px-4 py-2 bg-gray-900 hover:bg-black text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Media Modal (Photos & Videos Only - 3-step S3 flow) */}
      <DrawingModel
        open={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onSuccess={() => {
          refetchLeadMedia();
          setIsSuccessOpen(true);
        }}
        defaultLeadId={effectiveLeadId}
        projectList={[
          {
            leadId: effectiveLeadId,
            projectId: projectData?.jobId || projectId,
            projectName,
          },
        ]}
      />

      {/* Success Notification */}
      {isSuccessOpen && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-600 text-white px-5 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-in slide-in-from-bottom duration-200">
          <Check className="w-5 h-5 stroke-[2.5]" />
          <span className="text-sm font-semibold">
            Media uploaded successfully!
          </span>
          <button
            type="button"
            onClick={() => setIsSuccessOpen(false)}
            className="p-1 hover:bg-emerald-700 rounded-full cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
