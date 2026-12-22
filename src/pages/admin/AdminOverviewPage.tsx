import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminDataTable } from "@/components/admin/AdminDataTable";
import { WorldGeoMap } from "@/components/admin/WorldGeoMap";
import { useAdminAuth } from "@/context/AdminAuthContext";
import {
  RefreshCw, Users, ShieldCheck, UserCheck, UserX, KeyRound,
  Target, CalendarCheck, FileText, Eye, MousePointerClick, Globe,
  UserPlus, FileSpreadsheet, ArrowUpRight, Sparkles, Activity, Clock,
  AlertTriangle, BarChart3, Filter, X, Layers, TrendingUp, TrendingDown,
  ChevronRight, Building2,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, BarChart, Bar, Line,
  ComposedChart, RadialBarChart, RadialBar, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";

const CHART_COLORS = ["#08142E", "#0C1B3A", "#102D78", "#1D4ED8", "#2457D6", "#3B82F6", "#0EA5E9", "#60A5FA", "#93C5FD"];
const ADMIN_TOOLTIP = {
  backgroundColor: "#0C1B3A",
  borderColor: "#1E3A8A",
  borderRadius: "10px",
  color: "#FFFFFF",
  fontSize: "12px",
};
const ADMIN_TOOLTIP_PROPS = {
  contentStyle: ADMIN_TOOLTIP,
  labelStyle: { color: "#FFFFFF", fontWeight: 700, marginBottom: "2px" },
  itemStyle: { color: "#BAE6FD", fontWeight: 600 },
};

type ChartGroupId = "kpis" | "compliance" | "traffic" | "conversion" | "governance" | "audit";

function calcDelta(curr: number, prev: number) {
  if (!prev) {
    return { label: curr > 0 ? "+100%" : "0%", positive: curr >= 0 };
  }
  const pct = Math.round(((curr - prev) / prev) * 100);
  return { label: `${pct >= 0 ? "+" : ""}${pct}%`, positive: pct >= 0 };
}

function MiniSparkline({ data, dataKey, color }: { data: any[]; dataKey: string; color: string }) {
  if (!data || data.length < 2) return null;
  return (
    <div className="h-9 w-full mt-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data.slice(-14)} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`spark-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={1.8} fill={`url(#spark-${dataKey})`} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function AdminOverviewPage() {
  const { adminFetch, admin } = useAdminAuth();
  const navigate = useNavigate();
  const [range, setRange] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<any>(null);
  const [summary, setSummary] = useState<{
    compliances: number;
    upcoming: number;
    missed: number;
    analytics: number;
    complianceItems: any[];
  }>({ compliances: 0, upcoming: 0, missed: 0, analytics: 0, complianceItems: [] });
  const [activeSummaryTab, setActiveSummaryTab] = useState<"compliances" | "upcoming" | "missed" | "analytics" | null>(null);
  const [activeSection, setActiveSection] = useState<ChartGroupId>("kpis");
  const [loading, setLoading] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>("");

  // Interactive Cross-Filter & Drill-Down State (Connective Charts)
  const [selectedComplianceBucket, setSelectedComplianceBucket] = useState<"completed" | "upcoming" | "missed" | null>(null);
  const [selectedComplianceCategory, setSelectedComplianceCategory] = useState<string | null>(null);
  const [selectedComplianceOrg, setSelectedComplianceOrg] = useState<string | null>(null);
  const [selectedTrafficSource, setSelectedTrafficSource] = useState<string | null>(null);
  const [selectedPage, setSelectedPage] = useState<string | null>(null);
  const [selectedLeadStage, setSelectedLeadStage] = useState<string | null>(null);
  const [selectedLeadSource, setSelectedLeadSource] = useState<string | null>(null);
  const [selectedAdminModule, setSelectedAdminModule] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const qs = new URLSearchParams({ range });
    if (range === "custom" && fromDate && toDate) {
      qs.set("from", fromDate);
      qs.set("to", toDate);
    }
    const [r, sRes] = await Promise.all([
      adminFetch(`/api/admin/overview?${qs.toString()}`),
      adminFetch("/api/admin/header-summary"),
    ]);
    if (r.ok && r.data) {
      setData(r.data);
      setLastRefreshed(new Date().toLocaleTimeString());
    }
    if (sRes.ok && sRes.data) {
      setSummary({
        compliances: sRes.data.compliances ?? 0,
        upcoming: sRes.data.upcoming ?? 0,
        missed: sRes.data.missed ?? 0,
        analytics: sRes.data.analytics ?? 0,
        complianceItems: Array.isArray(sRes.data.complianceItems) ? sRes.data.complianceItems : [],
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [range]);

  const clearAllFilters = () => {
    setSelectedComplianceBucket(null);
    setSelectedComplianceCategory(null);
    setSelectedComplianceOrg(null);
    setSelectedTrafficSource(null);
    setSelectedPage(null);
    setSelectedLeadStage(null);
    setSelectedLeadSource(null);
    setSelectedAdminModule(null);
  };

  const hasActiveFilters = Boolean(
    selectedComplianceBucket ||
      selectedComplianceCategory ||
      selectedComplianceOrg ||
      selectedTrafficSource ||
      selectedPage ||
      selectedLeadStage ||
      selectedLeadSource ||
      selectedAdminModule
  );

  const kpis = data?.kpis || {};
  const trends = data?.trends || [];
  const dayOfWeekActivity = data?.dayOfWeekActivity || [];
  const sources = data?.trafficSources || [];
  const trafficRecords: Array<{ date: string; source: string; page: string; geo: string }> = data?.trafficRecords || [];
  const leadRecords: Array<{ id: string; name: string; company: string; source: string; status: string; date: string }> = data?.leadRecords || [];
  const activities = data?.recentActivities || [];

  // ── 1. Connected Compliance Datasets ──────────────────────────────────────
  const filteredComplianceItems = useMemo(() => {
    return summary.complianceItems.filter((item) => {
      if (selectedComplianceBucket && item.bucket !== selectedComplianceBucket) return false;
      if (selectedComplianceCategory && (item.category || "General").slice(0, 26) !== selectedComplianceCategory) return false;
      if (selectedComplianceOrg && (item.company || "Unassigned") !== selectedComplianceOrg) return false;
      return true;
    });
  }, [summary.complianceItems, selectedComplianceBucket, selectedComplianceCategory, selectedComplianceOrg]);

  const complianceMetrics = useMemo(() => {
    const completedC = filteredComplianceItems.filter((i) => i.bucket === "completed").length;
    const upcomingC = filteredComplianceItems.filter((i) => i.bucket === "upcoming").length;
    const missedC = filteredComplianceItems.filter((i) => i.bucket === "missed").length;
    const totalC = completedC + upcomingC + missedC;
    const readinessPct = totalC > 0 ? Math.round((completedC / totalC) * 100) : 0;

    const statusDist = [
      { name: "Completed", bucket: "completed" as const, value: completedC, color: "#0C1B3A" },
      { name: "Upcoming", bucket: "upcoming" as const, value: upcomingC, color: "#2457D6" },
      { name: "Missed / Overdue", bucket: "missed" as const, value: missedC, color: "#93C5FD" },
    ].filter((d) => d.value > 0);

    // Stacked Category breakdown
    const catMap = new Map<string, { name: string; completed: number; upcoming: number; missed: number; total: number }>();
    filteredComplianceItems.forEach((i) => {
      const cat = (i.category || "General").slice(0, 26);
      const cur = catMap.get(cat) || { name: cat, completed: 0, upcoming: 0, missed: 0, total: 0 };
      if (i.bucket === "completed") cur.completed += 1;
      else if (i.bucket === "missed") cur.missed += 1;
      else cur.upcoming += 1;
      cur.total += 1;
      catMap.set(cat, cur);
    });
    const byCategory = Array.from(catMap.values()).sort((a, b) => b.total - a.total).slice(0, 8);

    // Stacked Organization breakdown
    const orgMap = new Map<string, { name: string; completed: number; upcoming: number; missed: number; total: number }>();
    filteredComplianceItems.forEach((i) => {
      const org = i.company || "Unassigned";
      const cur = orgMap.get(org) || { name: org, completed: 0, upcoming: 0, missed: 0, total: 0 };
      if (i.bucket === "completed") cur.completed += 1;
      else if (i.bucket === "missed") cur.missed += 1;
      else cur.upcoming += 1;
      cur.total += 1;
      orgMap.set(org, cur);
    });
    const byOrg = Array.from(orgMap.values()).sort((a, b) => b.total - a.total).slice(0, 8);

    // Compliance Deadline Urgency Horizon (real due date distribution)
    const urgencyBuckets = [
      { label: "Overdue >30d", count: 0, bucket: "missed" as const },
      { label: "Overdue 1-30d", count: 0, bucket: "missed" as const },
      { label: "Due ≤7d", count: 0, bucket: "upcoming" as const },
      { label: "Due 8-30d", count: 0, bucket: "upcoming" as const },
      { label: "Due 31-90d", count: 0, bucket: "upcoming" as const },
      { label: "Due >90d", count: 0, bucket: "upcoming" as const },
    ];
    filteredComplianceItems.forEach((i) => {
      if (i.bucket === "completed" || !i.dueDate || i.dueDate === "—") return;
      const ms = new Date(i.dueDate).getTime();
      if (Number.isNaN(ms)) return;
      const d = Math.ceil((ms - Date.now()) / 86400000);
      if (d < -30) urgencyBuckets[0].count += 1;
      else if (d < 0) urgencyBuckets[1].count += 1;
      else if (d <= 7) urgencyBuckets[2].count += 1;
      else if (d <= 30) urgencyBuckets[3].count += 1;
      else if (d <= 90) urgencyBuckets[4].count += 1;
      else urgencyBuckets[5].count += 1;
    });

    return { completedC, upcomingC, missedC, totalC, readinessPct, statusDist, byCategory, byOrg, urgencyBuckets };
  }, [filteredComplianceItems]);

  // ── 2. Connected Traffic, Top Pages & Geo Datasets ────────────────────────
  const filteredTraffic = useMemo(() => {
    if (!selectedTrafficSource && !selectedPage) return trafficRecords;
    return trafficRecords.filter((t) => {
      if (selectedTrafficSource && t.source !== selectedTrafficSource) return false;
      if (selectedPage && t.page !== selectedPage) return false;
      return true;
    });
  }, [trafficRecords, selectedTrafficSource, selectedPage]);

  const connectedTrends = useMemo(() => {
    if (!selectedTrafficSource && !selectedPage) return trends;
    const pvMap = new Map<string, number>();
    filteredTraffic.forEach((t) => {
      if (t.date) pvMap.set(t.date, (pvMap.get(t.date) || 0) + 1);
    });
    return trends.map((row: any) => ({
      ...row,
      pageViews: pvMap.get(row.date) || 0,
    }));
  }, [trends, filteredTraffic, selectedTrafficSource, selectedPage]);

  const connectedTopPages = useMemo(() => {
    if (!selectedTrafficSource && !selectedPage) return data?.topPages || [];
    const pageMap = new Map<string, number>();
    filteredTraffic.forEach((t) => pageMap.set(t.page, (pageMap.get(t.page) || 0) + 1));
    return Array.from(pageMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, value]) => ({ name, value }));
  }, [data?.topPages, filteredTraffic, selectedTrafficSource, selectedPage]);

  const connectedGeo = useMemo(() => {
    if (!selectedTrafficSource && !selectedPage) return data?.geoDistribution || [];
    const geoMap = new Map<string, number>();
    filteredTraffic.forEach((t) => geoMap.set(t.geo, (geoMap.get(t.geo) || 0) + 1));
    return Array.from(geoMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([name, value]) => ({ name, value }));
  }, [data?.geoDistribution, filteredTraffic, selectedTrafficSource, selectedPage]);

  // ── 3. Connected Lead Pipeline & Sources Datasets ─────────────────────────
  const filteredLeads = useMemo(() => {
    if (!selectedLeadStage && !selectedLeadSource) return leadRecords;
    return leadRecords.filter((l) => {
      if (selectedLeadStage && l.status !== selectedLeadStage) return false;
      if (selectedLeadSource && l.source !== selectedLeadSource) return false;
      return true;
    });
  }, [leadRecords, selectedLeadStage, selectedLeadSource]);

  const connectedLeadStages = useMemo(() => {
    if (!selectedLeadSource) return data?.leadConversionStages || [];
    const map = new Map<string, number>();
    leadRecords
      .filter((l) => l.source === selectedLeadSource)
      .forEach((l) => map.set(l.status, (map.get(l.status) || 0) + 1));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  }, [data?.leadConversionStages, leadRecords, selectedLeadSource]);

  const connectedLeadSources = useMemo(() => {
    if (!selectedLeadStage) return data?.leadSources || [];
    const map = new Map<string, number>();
    leadRecords
      .filter((l) => l.status === selectedLeadStage)
      .forEach((l) => map.set(l.source, (map.get(l.source) || 0) + 1));
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value }));
  }, [data?.leadSources, leadRecords, selectedLeadStage]);

  // Real Acquisition-to-Registration Funnel
  const conversionFunnel = useMemo(() => {
    const pv = Number(kpis.websitePageViews ?? 0);
    const cta = Number(kpis.ctaInteractions ?? 0);
    const ld = Number(kpis.totalLeads ?? 0);
    const cs = Number(kpis.totalConsultations ?? 0);
    const rg = Number(kpis.registrationsInPeriod ?? kpis.totalRegisteredUsers ?? 0);
    const stages = [
      { stage: "Website Page Views", value: pv, color: "#08142E", to: "/analytics" },
      { stage: "CTA Interactions", value: cta, color: "#102D78", to: "/analytics" },
      { stage: "Captured Leads", value: ld, color: "#2457D6", to: "/leads" },
      { stage: "Consultations & Bookings", value: cs, color: "#0EA5E9", to: "/consultations" },
      { stage: "Registered Accounts", value: rg, color: "#60A5FA", to: "/users" },
    ];
    const maxVal = Math.max(1, ...stages.map((s) => s.value));
    return stages.map((s, idx) => {
      const prev = idx > 0 ? stages[idx - 1].value : s.value;
      const rate = idx === 0 ? 100 : prev > 0 ? Math.min(100, Math.round((s.value / prev) * 1000) / 10) : 0;
      const barPct = Math.max(4, Math.round((s.value / maxVal) * 100));
      return { ...s, rate, barPct };
    });
  }, [kpis]);

  // Analytical Derived Series: Cumulative Growth & Daily Engagement Efficiency %
  const cumulativeGrowth = useMemo(() => {
    let cumViews = 0;
    let cumLeads = 0;
    let cumRegs = 0;
    return connectedTrends.map((row: any) => {
      cumViews += Number(row.pageViews || 0);
      cumLeads += Number(row.leads || 0);
      cumRegs += Number(row.registrations || 0);
      const pv = Number(row.pageViews || 0);
      const cta = Number(row.cta || 0);
      const engagementRate = pv > 0 ? Math.min(100, Math.round((cta / pv) * 1000) / 10) : 0;
      return {
        date: row.date,
        cumViews,
        cumLeads,
        cumRegs,
        engagementRate,
      };
    });
  }, [connectedTrends]);

  // Multi-Dimensional Executive Health Radar (6 real normalized 0-100 scores)
  const executiveRadarData = useMemo(() => {
    const totalU = Number(kpis.totalRegisteredUsers ?? 0);
    const verifiedPct = totalU > 0 ? Math.round(((kpis.verifiedUsers ?? 0) / totalU) * 100) : 0;
    const accountHealthPct = totalU > 0 ? Math.round(((kpis.activeUsers ?? 0) / totalU) * 100) : 100;
    const scheduleAdherence =
      complianceMetrics.totalC > 0
        ? Math.round(((complianceMetrics.totalC - complianceMetrics.missedC) / complianceMetrics.totalC) * 100)
        : 100;
    const pv = Number(kpis.websitePageViews ?? 0);
    const ctaScore = pv > 0 ? Math.min(100, Math.round(((kpis.ctaInteractions ?? 0) / pv) * 100)) : 0;
    const leadScore = (kpis.ctaInteractions ?? 0) > 0
      ? Math.min(100, Math.round(((kpis.totalLeads ?? 0) / (kpis.ctaInteractions ?? 1)) * 100))
      : 0;
    return [
      { metric: "Readiness", score: complianceMetrics.readinessPct },
      { metric: "Schedule", score: scheduleAdherence },
      { metric: "Verification", score: verifiedPct },
      { metric: "Acct Health", score: accountHealthPct },
      { metric: "Engagement", score: ctaScore },
      { metric: "Lead Capture", score: leadScore },
    ];
  }, [kpis, complianceMetrics]);

  // ── 4. Platform Users & Admin Governance Datasets (Fixed real KPI keys!) ──
  const userHealthDist = useMemo(() => {
    const verifiedU = Number(kpis.verifiedUsers ?? 0);
    const totalU = Number(kpis.totalRegisteredUsers ?? 0);
    const suspendedU = Number(kpis.suspendedUsers ?? 0);
    const unverifiedU = Math.max(0, totalU - verifiedU - suspendedU);
    return [
      { name: "Verified", value: verifiedU },
      { name: "Pending Verification", value: unverifiedU },
      { name: "Suspended", value: suspendedU },
      { name: "Admins", value: Number(kpis.totalAdministrators ?? 0) },
    ].filter((d) => d.value > 0);
  }, [kpis]);

  const activityByModule = useMemo(() => {
    const modMap: Record<string, number> = {};
    activities.forEach((a: any) => {
      const m = a.module || "System";
      modMap[m] = (modMap[m] || 0) + 1;
    });
    return Object.entries(modMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [activities]);

  const filteredActivities = useMemo(() => {
    if (!selectedAdminModule) return activities;
    return activities.filter((a: any) => (a.module || "System") === selectedAdminModule);
  }, [activities, selectedAdminModule]);

  // ── Improvised Stat Cards (with Sparklines, Real Deltas & Derived Ratios) ──
  const verificationRate =
    kpis.totalRegisteredUsers > 0
      ? Math.round(((kpis.verifiedUsers ?? 0) / kpis.totalRegisteredUsers) * 100)
      : 0;
  const ctaRate =
    kpis.websitePageViews > 0
      ? ((kpis.ctaInteractions ?? 0) / kpis.websitePageViews * 100).toFixed(1)
      : "0.0";
  const leadRate =
    kpis.websitePageViews > 0
      ? ((kpis.totalLeads ?? 0) / kpis.websitePageViews * 100).toFixed(2)
      : "0.00";

  const pvDelta = calcDelta(kpis.websitePageViews ?? 0, kpis.previousPeriod?.pageViews ?? 0);
  const ctaDelta = calcDelta(kpis.ctaInteractions ?? 0, kpis.previousPeriod?.cta ?? 0);
  const leadDelta = calcDelta(kpis.totalLeads ?? 0, kpis.previousPeriod?.leads ?? 0);
  const consultDelta = calcDelta(kpis.totalConsultations ?? 0, kpis.previousPeriod?.consultations ?? 0);
  const regDelta = calcDelta(kpis.registrationsInPeriod ?? 0, kpis.previousPeriod?.registrations ?? 0);

  const kpiCards = [
    {
      label: "Website Page Views",
      value: kpis.websitePageViews ?? 0,
      delta: pvDelta,
      sub: `${kpis.uniqueVisitors ?? 0} unique · Prev: ${kpis.previousPeriod?.pageViews ?? 0}`,
      sparkKey: "pageViews",
      sparkColor: "#2457D6",
      icon: Eye,
      to: "/analytics",
      accent: "bg-[#2457D6]",
      iconBg: "bg-[#EAF1FF] text-[#2457D6]",
    },
    {
      label: "CTA Interactions",
      value: kpis.ctaInteractions ?? 0,
      delta: ctaDelta,
      sub: `${ctaRate}% engagement rate`,
      sparkKey: "cta",
      sparkColor: "#0EA5E9",
      icon: MousePointerClick,
      to: "/analytics",
      accent: "bg-sky-500",
      iconBg: "bg-sky-50 text-sky-700",
    },
    {
      label: "Total Leads",
      value: kpis.totalLeads ?? 0,
      delta: leadDelta,
      sub: `${leadRate}% of views · Prev: ${kpis.previousPeriod?.leads ?? 0}`,
      sparkKey: "leads",
      sparkColor: "#102D78",
      icon: Target,
      to: "/leads",
      accent: "bg-[#102D78]",
      iconBg: "bg-[#EAF1FF] text-[#102D78]",
    },
    {
      label: "Consultations & Bookings",
      value: kpis.totalConsultations ?? 0,
      delta: consultDelta,
      sub: `Prev period: ${kpis.previousPeriod?.consultations ?? 0}`,
      sparkKey: "consultations",
      sparkColor: "#1D4ED8",
      icon: CalendarCheck,
      to: "/consultations",
      accent: "bg-blue-700",
      iconBg: "bg-blue-50 text-blue-700",
    },
    {
      label: "Registered Users",
      value: kpis.totalRegisteredUsers ?? 0,
      delta: regDelta,
      sub: `+${kpis.registrationsInPeriod ?? 0} in period · ${verificationRate}% verified`,
      sparkKey: "registrations",
      sparkColor: "#3B82F6",
      icon: Users,
      to: "/users",
      accent: "bg-blue-500",
      iconBg: "bg-blue-50 text-blue-700",
    },
    {
      label: "Verified Users",
      value: kpis.verifiedUsers ?? 0,
      sub: `${verificationRate}% verification coverage`,
      icon: ShieldCheck,
      to: "/users",
      accent: "bg-emerald-600",
      iconBg: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Active Accounts",
      value: kpis.activeUsers ?? 0,
      sub: `Non-suspended organizations`,
      icon: UserCheck,
      to: "/users",
      accent: "bg-blue-600",
      iconBg: "bg-blue-50 text-blue-700",
    },
    {
      label: "Suspended Users",
      value: kpis.suspendedUsers ?? 0,
      sub: kpis.suspendedUsers > 0 ? "Requires review" : "All accounts healthy",
      icon: UserX,
      to: "/users",
      accent: "bg-rose-600",
      iconBg: "bg-rose-50 text-rose-700",
    },
    {
      label: "Partner & Career Apps",
      value: kpis.totalApplications ?? 0,
      sub: "Total submitted applications",
      icon: FileText,
      to: "/applications",
      accent: "bg-slate-700",
      iconBg: "bg-slate-100 text-slate-700",
    },
    {
      label: "Administrators",
      value: kpis.totalAdministrators ?? 0,
      sub: "RBAC-scoped admin seats",
      icon: KeyRound,
      to: "/roles",
      accent: "bg-violet-600",
      iconBg: "bg-violet-50 text-violet-700",
    },
  ];

  const topPageName = connectedTopPages[0]?.name || "—";
  const topSourceName = sources[0]?.name || "—";

  const jumpToSection = (sectionId: ChartGroupId) => {
    setActiveSection(sectionId);
    const el = document.getElementById(`section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  useEffect(() => {
    const ids: ChartGroupId[] = ["kpis", "compliance", "traffic", "conversion", "governance", "audit"];
    const elements = ids
      .map((id) => document.getElementById(`section-${id}`))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const hitId = visible[0].target.id.replace("section-", "") as ChartGroupId;
          setActiveSection(hitId);
        }
      },
      { rootMargin: "-140px 0px -55% 0px", threshold: 0.05 }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [loading]);

  return (
    <AdminLayout title="Executive Overview">
      <div className="space-y-6">
        {/* Executive Welcome & Live Status */}
        <div className="rounded-xl bg-gradient-to-r from-[#0C1B3A] via-[#102D78] to-[#2457D6] p-6 text-white shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full mb-2">
              <Globe size={12} />
              <span>GOVENICS Executive Intelligence Center</span>
              <span className="inline-flex items-center gap-1 ml-1 text-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" /> Live Telemetry
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight">
              Welcome back, {admin?.fullName || "Administrator"}
            </h2>
            <p className="text-xs text-blue-100 mt-1">
              {new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "short", day: "numeric" })}
              {lastRefreshed ? ` · Synced at ${lastRefreshed}` : ""} · Click any chart bar or slice to cross-filter &amp; drill down
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={load}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#102D78] text-xs font-bold shadow-xs hover:bg-[#EAF1FF] transition-colors"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh Live Data
            </button>
          </div>
        </div>

        {/* Live Compliance, Upcoming, Missed & Analytics Quick Strip */}
        <div className="bg-[#EEF3FB] dark:bg-slate-900 rounded-xl border border-blue-200/80 p-2.5 space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              {
                id: "compliances" as const,
                label: "Compliances",
                count: summary.compliances,
                icon: ShieldCheck,
                idle: "bg-white border-slate-200 border-l-4 border-l-[#102D78] text-[#102D78] hover:bg-[#EAF1FF]",
                activeCls: "bg-[#102D78] text-white border-[#102D78] shadow-sm",
                iconIdle: "text-[#102D78]",
                badgeIdle: "bg-[#EAF1FF] text-[#102D78]",
              },
              {
                id: "upcoming" as const,
                label: "Upcoming",
                count: summary.upcoming,
                icon: Clock,
                idle: "bg-amber-50/70 border-amber-200 border-l-4 border-l-amber-500 text-amber-900 hover:bg-amber-100/70",
                activeCls: "bg-amber-600 text-white border-amber-600 shadow-sm",
                iconIdle: "text-amber-600",
                badgeIdle: "bg-white text-amber-800 border border-amber-200",
              },
              {
                id: "missed" as const,
                label: "Missed",
                count: summary.missed,
                icon: AlertTriangle,
                idle: "bg-rose-50/70 border-rose-200 border-l-4 border-l-rose-500 text-rose-900 hover:bg-rose-100/70",
                activeCls: "bg-rose-600 text-white border-rose-600 shadow-sm",
                iconIdle: "text-rose-600",
                badgeIdle: "bg-white text-rose-800 border border-rose-200",
              },
              {
                id: "analytics" as const,
                label: "30d Analytics",
                count: summary.analytics,
                icon: BarChart3,
                idle: "bg-indigo-50/70 border-indigo-200 border-l-4 border-l-[#2457D6] text-[#102D78] hover:bg-indigo-100/70",
                activeCls: "bg-[#2457D6] text-white border-[#2457D6] shadow-sm",
                iconIdle: "text-[#2457D6]",
                badgeIdle: "bg-white text-[#2457D6] border border-blue-200",
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeSummaryTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSummaryTab(active ? null : t.id)}
                  className={`group flex items-center justify-between px-4 py-2.5 rounded-lg text-xs font-bold border transition-all ${
                    active ? t.activeCls : t.idle
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon size={15} className={active ? "text-white" : t.iconIdle} />
                    <span>{t.label}</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums font-extrabold ${
                      active ? "bg-white/20 text-white" : t.badgeIdle
                    }`}
                  >
                    {loading ? "—" : t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeSummaryTab && (
            <div className="border-t border-blue-200/70 pt-3 px-2 pb-2">
              {activeSummaryTab === "analytics" ? (
                <div className="flex flex-wrap items-center justify-between gap-3 text-xs py-2 bg-white rounded-lg px-4 border border-blue-100">
                  <div className="text-slate-600">
                    30-Day Views: <strong className="text-[#102D78]">{summary.analytics}</strong> · CTA Rate:{" "}
                    <strong className="text-[#102D78]">{ctaRate}%</strong> · Top Page:{" "}
                    <strong className="text-[#102D78]">{topPageName}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/analytics")}
                    className="px-3 py-1.5 rounded-lg bg-[#2457D6] text-white font-semibold hover:bg-[#102D78]"
                  >
                    Open Full Analytics →
                  </button>
                </div>
              ) : (
                <div className="bg-white rounded-lg border border-blue-100 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#102D78] capitalize">
                      {activeSummaryTab} Compliance Drill-Down ({activeSummaryTab === "compliances" ? summary.compliances : activeSummaryTab === "upcoming" ? summary.upcoming : summary.missed})
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSummaryTab(null)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-56 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 sticky top-0">
                        <tr>
                          <th className="p-2">Organization</th>
                          <th className="p-2">Compliance / Rule</th>
                          <th className="p-2">Category</th>
                          <th className="p-2">Due Date</th>
                          <th className="p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.complianceItems
                          .filter((item) =>
                            activeSummaryTab === "compliances" ? true : item.bucket === activeSummaryTab
                          )
                          .slice(0, 20)
                          .map((item, idx) => (
                            <tr key={item.id || idx} className="hover:bg-slate-50">
                              <td className="p-2 font-semibold text-slate-700">{item.company}</td>
                              <td className="p-2 font-bold text-[#102D78]">{item.title}</td>
                              <td className="p-2 text-slate-500">{item.category}</td>
                              <td className="p-2 tabular-nums text-slate-600">{item.dueDate || "—"}</td>
                              <td className="p-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    item.bucket === "completed"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : item.bucket === "missed"
                                      ? "bg-rose-50 text-rose-700"
                                      : "bg-[#EAF1FF] text-[#102D78]"
                                  }`}
                                >
                                  {item.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Date Range Filter & Quick Actions Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-[#E2E8F0]">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "today", label: "Today" },
              { id: "7d", label: "7 Days" },
              { id: "30d", label: "30 Days" },
              { id: "90d", label: "90 Days" },
              { id: "custom", label: "Custom" },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setRange(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  range === f.id
                    ? "bg-[#102D78] text-white"
                    : "bg-[#F5F7FB] text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]"
                }`}
              >
                {f.label}
              </button>
            ))}
            {range === "custom" && (
              <div className="flex items-center gap-2 ml-1">
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-2 py-1" />
                <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="text-xs border border-[#E2E8F0] rounded-lg px-2 py-1" />
                <button onClick={load} className="px-3 py-1 bg-[#2457D6] text-white text-xs font-semibold rounded-lg">Apply</button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => navigate("/roles")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]">
              <UserPlus size={13} /> Add Admin
            </button>
            <button onClick={() => navigate("/leads")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]">
              <Target size={13} /> Review Leads
            </button>
            <button onClick={() => navigate("/consultations")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]">
              <CalendarCheck size={13} /> Enquiries
            </button>
            <button onClick={() => navigate("/reports")} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2457D6] text-white text-xs font-semibold hover:bg-[#102D78]">
              <FileSpreadsheet size={13} /> Executive Report
            </button>
          </div>
        </div>

        {/* Sticky Executive Section Jump Banner (ScrollSpy + Direct Smooth Navigation) */}
        <div className="sticky top-16 z-20 -mx-1 px-1 py-1">
          <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-xl border border-blue-200/90 shadow-md px-3.5 py-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "kpis" as const, label: "KPIs" },
                { id: "compliance" as const, label: "1. Compliance & GRC" },
                { id: "traffic" as const, label: "2. Traffic & Geo" },
                { id: "conversion" as const, label: "3. Conversion & Leads" },
                { id: "governance" as const, label: "4. Users & Governance" },
                { id: "audit" as const, label: "5. Audit Log" },
              ].map((tab) => {
                const isActive = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => jumpToSection(tab.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      isActive
                        ? "bg-gradient-to-r from-[#0C1B3A] via-[#102D78] to-[#2457D6] text-white shadow-xs"
                        : "bg-[#F5F7FB] text-slate-700 hover:bg-[#EAF1FF] hover:text-[#102D78]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-[#102D78]">
                <Sparkles size={13} className="text-[#2457D6]" />
                Top Source: <strong>{topSourceName}</strong>
              </span>
              <span>·</span>
              <span>Readiness: <strong className="text-[#102D78]">{complianceMetrics.readinessPct}%</strong></span>
              <button onClick={() => navigate("/system-health")} className="inline-flex items-center gap-1 text-[#2457D6] font-bold hover:underline">
                <Activity size={13} /> System Health
              </button>
            </div>
          </div>
        </div>

        {/* Improvised Executive KPI Cards (Sparklines + Period Deltas + Derived Ratios) */}
        <div id="section-kpis" className="scroll-mt-36 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpiCards.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => navigate(c.to)}
                className="relative overflow-hidden text-left bg-white dark:bg-slate-900 rounded-xl border border-[#E2E8F0] p-4 hover:border-[#2457D6] hover:shadow-md transition-all group flex flex-col justify-between"
              >
                <div className={`absolute inset-x-0 top-0 h-1 ${c.accent} group-hover:h-1.5 transition-all`} />
                <div>
                  <div className="flex items-center justify-between mb-2 pt-0.5">
                    <span className={`p-2 rounded-lg ${c.iconBg}`}>
                      <Icon size={15} />
                    </span>
                    {c.delta ? (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                          c.delta.positive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {c.delta.positive ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                        {c.delta.label}
                      </span>
                    ) : (
                      <ArrowUpRight size={14} className="text-slate-300 group-hover:text-[#2457D6] transition-colors" />
                    )}
                  </div>
                  <div className="text-2xl font-black text-[#0C1B3A] dark:text-blue-400 tabular-nums">
                    {loading ? "—" : c.value.toLocaleString("en-IN")}
                  </div>
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mt-0.5">{c.label}</div>
                  {c.sub && <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums truncate">{c.sub}</div>}
                </div>
                {c.sparkKey && <MiniSparkline data={trends} dataKey={c.sparkKey} color={c.sparkColor || "#2457D6"} />}
              </button>
            );
          })}
        </div>

        {/* Active Cross-Filter Pill Bar + Interactive Drill-Down Panel */}
        {hasActiveFilters && (
          <div className="bg-[#EAF1FF] border border-blue-300 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-extrabold text-[#102D78]">
                  <Filter size={13} /> Active Cross-Filters:
                </span>
                {selectedComplianceBucket && (
                  <button onClick={() => setSelectedComplianceBucket(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#102D78] text-white font-bold">
                    Status: {selectedComplianceBucket} <X size={11} />
                  </button>
                )}
                {selectedComplianceCategory && (
                  <button onClick={() => setSelectedComplianceCategory(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#102D78] text-white font-bold">
                    Category: {selectedComplianceCategory} <X size={11} />
                  </button>
                )}
                {selectedComplianceOrg && (
                  <button onClick={() => setSelectedComplianceOrg(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#102D78] text-white font-bold">
                    Org: {selectedComplianceOrg} <X size={11} />
                  </button>
                )}
                {selectedTrafficSource && (
                  <button onClick={() => setSelectedTrafficSource(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2457D6] text-white font-bold">
                    Source: {selectedTrafficSource} <X size={11} />
                  </button>
                )}
                {selectedPage && (
                  <button onClick={() => setSelectedPage(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2457D6] text-white font-bold">
                    Page: {selectedPage} <X size={11} />
                  </button>
                )}
                {selectedLeadStage && (
                  <button onClick={() => setSelectedLeadStage(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-700 text-white font-bold">
                    Lead Stage: {selectedLeadStage} <X size={11} />
                  </button>
                )}
                {selectedLeadSource && (
                  <button onClick={() => setSelectedLeadSource(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-700 text-white font-bold">
                    Lead Source: {selectedLeadSource} <X size={11} />
                  </button>
                )}
                {selectedAdminModule && (
                  <button onClick={() => setSelectedAdminModule(null)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800 text-white font-bold">
                    Module: {selectedAdminModule} <X size={11} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-1 rounded-lg bg-white border border-blue-200 text-xs font-bold text-[#102D78] hover:bg-blue-50"
              >
                Clear All Filters
              </button>
            </div>

            {/* Contextual Drill-Down Records Table */}
            {(selectedComplianceBucket || selectedComplianceCategory || selectedComplianceOrg) && (
              <div className="bg-white rounded-lg border border-blue-200 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#102D78]">
                    Compliance Drill-Down ({filteredComplianceItems.length} matching obligations)
                  </span>
                </div>
                <div className="overflow-x-auto max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr>
                        <th className="p-2">Organization</th>
                        <th className="p-2">Obligation</th>
                        <th className="p-2">Category</th>
                        <th className="p-2">Due Date</th>
                        <th className="p-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredComplianceItems.slice(0, 15).map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="p-2 font-semibold text-slate-700">{item.company}</td>
                          <td className="p-2 font-bold text-[#102D78]">{item.title}</td>
                          <td className="p-2 text-slate-500">{item.category}</td>
                          <td className="p-2 tabular-nums">{item.dueDate || "—"}</td>
                          <td className="p-2 font-semibold">{item.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {(selectedLeadStage || selectedLeadSource) && (
              <div className="bg-white rounded-lg border border-blue-200 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#102D78]">
                    Leads Drill-Down ({filteredLeads.length} matching leads)
                  </span>
                  <button onClick={() => navigate("/leads")} className="inline-flex items-center gap-1 text-[#2457D6] font-bold hover:underline">
                    Open Leads Manager <ChevronRight size={13} />
                  </button>
                </div>
                <div className="overflow-x-auto max-h-48 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr>
                        <th className="p-2">Lead Name</th>
                        <th className="p-2">Company</th>
                        <th className="p-2">Source</th>
                        <th className="p-2">Stage</th>
                        <th className="p-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLeads.slice(0, 15).map((l) => (
                        <tr key={l.id}>
                          <td className="p-2 font-bold text-[#102D78]">{l.name}</td>
                          <td className="p-2 text-slate-700">{l.company}</td>
                          <td className="p-2 text-slate-600">{l.source}</td>
                          <td className="p-2 font-semibold">{l.status}</td>
                          <td className="p-2 tabular-nums text-slate-500">{l.date}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════
            GROUP 1: COMPLIANCE & GRC GOVERNANCE INTELLIGENCE
        ═══════════════════════════════════════════════════════════════════ */}
        <section id="section-compliance" className="scroll-mt-36 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#EAF1FF] text-[#102D78]"><ShieldCheck size={15} /></span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#102D78]">1. Compliance &amp; GRC Governance Intelligence</h3>
                  <p className="text-[11px] text-slate-500">Click any status slice, category bar, or organization bar to cross-filter &amp; inspect obligations</p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#2457D6] tabular-nums">
                {complianceMetrics.totalC} obligations in view
              </span>
            </div>

            <div className="grid grid-cols-12 gap-5">
              {/* Compliance Readiness Gauge */}
              <div className="col-span-12 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#102D78]">Platform Compliance Readiness</h4>
                    <p className="text-[11px] text-slate-500">Click buckets below to filter charts</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[10px] font-bold">Live GRC</span>
                </div>
                <div className="h-44 relative">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart
                      cx="50%"
                      cy="74%"
                      innerRadius="68%"
                      outerRadius="100%"
                      startAngle={180}
                      endAngle={0}
                      data={[{ name: "Readiness", value: complianceMetrics.readinessPct, fill: complianceMetrics.readinessPct >= 70 ? "#0EA5E9" : "#2457D6" }]}
                    >
                      <RadialBar background={{ fill: "#E2E8F0" }} dataKey="value" cornerRadius={10} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                    </RadialBarChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-x-0 bottom-3 text-center">
                    <div className="text-3xl font-black text-[#102D78] tabular-nums">{complianceMetrics.readinessPct}%</div>
                    <div className="text-[11px] text-slate-500">{complianceMetrics.completedC} of {complianceMetrics.totalC} completed</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center text-[11px]">
                  {[
                    { key: "completed" as const, label: "Completed", val: complianceMetrics.completedC, cls: "text-emerald-700" },
                    { key: "upcoming" as const, label: "Upcoming", val: complianceMetrics.upcomingC, cls: "text-[#2457D6]" },
                    { key: "missed" as const, label: "Missed", val: complianceMetrics.missedC, cls: "text-rose-700" },
                  ].map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setSelectedComplianceBucket(selectedComplianceBucket === b.key ? null : b.key)}
                      className={`p-1.5 rounded-lg border transition-colors ${
                        selectedComplianceBucket === b.key
                          ? "bg-[#EAF1FF] border-[#2457D6]"
                          : "border-transparent hover:bg-slate-50"
                      }`}
                    >
                      <div className={`font-black text-sm tabular-nums ${b.cls}`}>{b.val}</div>
                      <div className="text-[10px] text-slate-500 font-semibold">{b.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Stacked Obligations by Compliance Category (Click to Drill Down) */}
              <div className="col-span-12 lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#102D78]">Obligations by Category (Completed · Upcoming · Missed)</h4>
                    <p className="text-[11px] text-slate-500">Click any category bar to cross-filter organizations and inspect obligations</p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={complianceMetrics.byCategory}
                      layout="vertical"
                      onClick={(e: any) => {
                        if (e?.activeLabel) {
                          setSelectedComplianceCategory(
                            selectedComplianceCategory === e.activeLabel ? null : String(e.activeLabel)
                          );
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={150} tick={{ fontSize: 10 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                      <Bar dataKey="completed" stackId="a" fill="#0C1B3A" name="Completed" className="cursor-pointer" />
                      <Bar dataKey="upcoming" stackId="a" fill="#2457D6" name="Upcoming" className="cursor-pointer" />
                      <Bar dataKey="missed" stackId="a" fill="#93C5FD" radius={[0, 4, 4, 0]} name="Missed" className="cursor-pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Organization Compliance Exposure (New Informative Stacked Bar) */}
              <div className="col-span-12 lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#102D78] flex items-center gap-1.5">
                      <Building2 size={14} className="text-[#2457D6]" /> Organization Compliance Exposure
                    </h4>
                    <p className="text-[11px] text-slate-500">Click any organization bar to inspect its obligation breakdown</p>
                  </div>
                </div>
                <div className="h-56">
                  {complianceMetrics.byOrg.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={complianceMetrics.byOrg}
                        onClick={(e: any) => {
                          if (e?.activeLabel) {
                            setSelectedComplianceOrg(
                              selectedComplianceOrg === e.activeLabel ? null : String(e.activeLabel)
                            );
                          }
                        }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                        <Legend />
                        <Bar dataKey="completed" stackId="org" fill="#0C1B3A" name="Completed" className="cursor-pointer" />
                        <Bar dataKey="upcoming" stackId="org" fill="#2457D6" name="Upcoming" className="cursor-pointer" />
                        <Bar dataKey="missed" stackId="org" fill="#93C5FD" radius={[4, 4, 0, 0]} name="Missed" className="cursor-pointer" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      No organization obligations match the current filter.
                    </div>
                  )}
                </div>
              </div>

              {/* Compliance Status Mix Donut */}
              <div className="col-span-12 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Compliance Status Mix</h4>
                <p className="text-[11px] text-slate-500 mb-2">Click a slice to cross-filter</p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={complianceMetrics.statusDist}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={72}
                        paddingAngle={3}
                        label
                        onClick={(entry: any) => {
                          if (entry?.bucket) {
                            setSelectedComplianceBucket(
                              selectedComplianceBucket === entry.bucket ? null : entry.bucket
                            );
                          }
                        }}
                      >
                        {complianceMetrics.statusDist.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} className="cursor-pointer" />
                        ))}
                      </Pie>
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* NEW: Compliance Deadline Urgency Horizon */}
              <div className="col-span-12 lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Deadline Urgency Horizon</h4>
                <p className="text-[11px] text-slate-500 mb-2">Open obligations grouped by days remaining or overdue (click to filter status)</p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={complianceMetrics.urgencyBuckets}
                      onClick={(e: any) => {
                        const hit = complianceMetrics.urgencyBuckets.find((b) => b.label === e?.activeLabel);
                        if (hit) {
                          setSelectedComplianceBucket(selectedComplianceBucket === hit.bucket ? null : hit.bucket);
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Bar dataKey="count" radius={[6, 6, 0, 0]} name="Obligations" className="cursor-pointer">
                        {complianceMetrics.urgencyBuckets.map((b, idx) => (
                          <Cell key={b.label} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* NEW: Executive Domain Health Radar */}
              <div className="col-span-12 lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Executive Domain Health Radar</h4>
                <p className="text-[11px] text-slate-500 mb-2">6-axis live performance index (0–100%)</p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={executiveRadarData} cx="50%" cy="50%" outerRadius="72%">
                      <PolarGrid stroke="#CBD5E1" />
                      <PolarAngleAxis dataKey="metric" tick={{ fontSize: 10, fill: "#102D78", fontWeight: 600 }} />
                      <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9 }} />
                      <Radar name="Score (%)" dataKey="score" stroke="#102D78" fill="#2457D6" fillOpacity={0.32} strokeWidth={2} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} formatter={(v: any) => [`${v}%`, "Score"]} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

        {/* ═══════════════════════════════════════════════════════════════════
            GROUP 2: TRAFFIC, ENGAGEMENT & GEOGRAPHIC INTELLIGENCE
        ═══════════════════════════════════════════════════════════════════ */}
        <section id="section-traffic" className="scroll-mt-36 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#EAF1FF] text-[#2457D6]"><Globe size={15} /></span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#102D78]">2. Traffic, Engagement &amp; Geographic Intelligence</h3>
                  <p className="text-[11px] text-slate-500">Click any Traffic Source or Page to cross-filter the timeline, top pages, and world map</p>
                </div>
              </div>
              <span className="text-[11px] font-bold text-[#2457D6] tabular-nums">
                {selectedTrafficSource || selectedPage ? `${filteredTraffic.length} filtered views` : `${kpis.websitePageViews ?? 0} total views`}
              </span>
            </div>

            <div className="grid grid-cols-12 gap-5">
              {/* Synced Website Traffic & Engagement Curve */}
              <div className="col-span-12 lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#102D78]">Website Traffic &amp; Engagement Trends</h4>
                    <p className="text-[11px] text-slate-500">Synchronized timeline (hover syncs with Conversion Velocity below)</p>
                  </div>
                </div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={connectedTrends} syncId="exec-timeline">
                      <defs>
                        <linearGradient id="admPvGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2457D6" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#2457D6" stopOpacity={0.04} />
                        </linearGradient>
                        <linearGradient id="admCtaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.04} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                      <Area type="monotone" dataKey="pageViews" stroke="#2457D6" strokeWidth={2.5} fill="url(#admPvGrad)" name="Page Views" />
                      <Area type="monotone" dataKey="cta" stroke="#0EA5E9" strokeWidth={2} fill="url(#admCtaGrad)" name="CTA Events" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Traffic Source Distribution (Click to Cross-Filter) */}
              <div className="col-span-12 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Traffic Source Distribution</h4>
                <p className="text-[11px] text-slate-500 mb-2">Click a slice to cross-filter pages &amp; map</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={sources}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={38}
                        outerRadius={72}
                        paddingAngle={2}
                        label
                        onClick={(entry: any) => {
                          if (entry?.name) {
                            setSelectedTrafficSource(selectedTrafficSource === entry.name ? null : entry.name);
                          }
                        }}
                      >
                        {sources.map((entry: any, idx: number) => (
                          <Cell
                            key={entry.name}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                            opacity={selectedTrafficSource && selectedTrafficSource !== entry.name ? 0.35 : 1}
                            className="cursor-pointer"
                          />
                        ))}
                      </Pie>
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Top Performing Website Pages (Click to Filter) */}
              <div className="col-span-12 lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Top Performing Website Pages</h4>
                <p className="text-[11px] text-slate-500 mb-2">Click a bar to filter timeline &amp; geo map</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={connectedTopPages}
                      layout="vertical"
                      onClick={(e: any) => {
                        if (e?.activeLabel) {
                          setSelectedPage(selectedPage === e.activeLabel ? null : String(e.activeLabel));
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={130} tick={{ fontSize: 10 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Bar dataKey="value" fill="#2457D6" radius={[0, 6, 6, 0]} name="Page Views" className="cursor-pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Geographic Traffic Intelligence (Connected to Traffic Source Filter) */}
              <div className="col-span-12 lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-extrabold text-[#102D78]">Geographic Traffic Intelligence</h4>
                  <span className="px-2 py-0.5 rounded-full bg-[#EAF1FF] text-[#102D78] text-[10px] font-bold">
                    {selectedTrafficSource || "All Sources"}
                  </span>
                </div>
                <WorldGeoMap data={connectedGeo} />
              </div>

              {/* Day-of-Week Activity Pattern (New Analytical Chart) */}
              <div className="col-span-12 lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Day-of-Week Pattern</h4>
                <p className="text-[11px] text-slate-500 mb-2">Peak traffic &amp; lead days (Mon–Sun)</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={dayOfWeekActivity}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Bar dataKey="pageViews" fill="#2457D6" radius={[4, 4, 0, 0]} name="Views" />
                      <Line type="monotone" dataKey="leads" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 3 }} name="Leads" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* NEW: Daily Engagement Intensity Ratio (CTA / Views %) */}
              <div className="col-span-12 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Daily Engagement Intensity (CTA-to-View %)</h4>
                <p className="text-[11px] text-slate-500 mb-2">Synchronized daily engagement efficiency curve</p>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={cumulativeGrowth} syncId="exec-timeline">
                      <defs>
                        <linearGradient id="engRateBlue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.38} />
                          <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis unit="%" tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} formatter={(v: any) => [`${v}%`, "Engagement Rate"]} />
                      <Area type="monotone" dataKey="engagementRate" stroke="#102D78" strokeWidth={2.2} fill="url(#engRateBlue)" name="Engagement %" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

        {/* ═══════════════════════════════════════════════════════════════════
            GROUP 3: CONVERSION FUNNEL & LEAD VELOCITY
        ═══════════════════════════════════════════════════════════════════ */}
        <section id="section-conversion" className="scroll-mt-36 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#EAF1FF] text-[#102D78]"><Target size={15} /></span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#102D78]">3. Conversion Funnel &amp; Lead Velocity</h3>
                  <p className="text-[11px] text-slate-500">Click any Lead Stage or Lead Source to cross-filter and drill down into matching leads</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-5">
              {/* Acquisition-to-Registration Funnel (New Informative Analytical Visual) */}
              <div className="col-span-12 lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs space-y-3">
                <div>
                  <h4 className="text-sm font-extrabold text-[#102D78]">Acquisition-to-Registration Funnel</h4>
                  <p className="text-[11px] text-slate-500">Live step-by-step conversion drop-off (click any stage to open)</p>
                </div>
                <div className="space-y-2.5 pt-1">
                  {conversionFunnel.map((step, idx) => (
                    <button
                      key={step.stage}
                      type="button"
                      onClick={() => navigate(step.to)}
                      className="w-full text-left group space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700 group-hover:text-[#2457D6]">{step.stage}</span>
                        <span className="tabular-nums font-extrabold text-[#102D78]">
                          {step.value.toLocaleString("en-IN")}
                          {idx > 0 && (
                            <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {step.rate}% conv
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${step.barPct}%`, backgroundColor: step.color }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Synced Lead, Consultation & Registration Velocity */}
              <div className="col-span-12 lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78]">Lead, Consultation &amp; Registration Velocity</h4>
                <p className="text-[11px] text-slate-500 mb-2">Synchronized with Website Traffic timeline</p>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={trends} syncId="exec-timeline">
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                      <Bar dataKey="leads" fill="#102D78" radius={[4, 4, 0, 0]} name="Leads" />
                      <Bar dataKey="registrations" fill="#3B82F6" radius={[4, 4, 0, 0]} name="Registrations" />
                      <Line type="monotone" dataKey="consultations" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 3 }} name="Consultations" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Connected Lead Pipeline Distribution */}
              <div className="col-span-12 lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Lead Pipeline Distribution</h4>
                <p className="text-[11px] text-slate-500 mb-2">
                  Click a stage bar to cross-filter Lead Sources &amp; drill down
                </p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={connectedLeadStages}
                      onClick={(e: any) => {
                        if (e?.activeLabel) {
                          setSelectedLeadStage(selectedLeadStage === e.activeLabel ? null : String(e.activeLabel));
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Bar dataKey="value" radius={[6, 6, 0, 0]} name="Leads" className="cursor-pointer">
                        {connectedLeadStages.map((entry: any, idx: number) => (
                          <Cell
                            key={entry.name}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                            opacity={selectedLeadStage && selectedLeadStage !== entry.name ? 0.35 : 1}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Connected Lead Source Breakdown */}
              <div className="col-span-12 lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Lead Source Breakdown</h4>
                <p className="text-[11px] text-slate-500 mb-2">
                  Click a source slice to cross-filter Pipeline Stages &amp; drill down
                </p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={connectedLeadSources}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={42}
                        outerRadius={74}
                        paddingAngle={3}
                        label
                        onClick={(entry: any) => {
                          if (entry?.name) {
                            setSelectedLeadSource(selectedLeadSource === entry.name ? null : entry.name);
                          }
                        }}
                      >
                        {connectedLeadSources.map((entry: any, idx: number) => (
                          <Cell
                            key={entry.name}
                            fill={CHART_COLORS[idx % CHART_COLORS.length]}
                            opacity={selectedLeadSource && selectedLeadSource !== entry.name ? 0.35 : 1}
                            className="cursor-pointer"
                          />
                        ))}
                      </Pie>
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* NEW: Cumulative Growth Trajectory */}
              <div className="col-span-12 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Cumulative Platform Growth Trajectory</h4>
                <p className="text-[11px] text-slate-500 mb-2">Running cumulative Page Views, Leads &amp; Registrations over the selected window</p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={cumulativeGrowth} syncId="exec-timeline">
                      <defs>
                        <linearGradient id="cumViewsBlue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2457D6" stopOpacity={0.32} />
                          <stop offset="95%" stopColor="#2457D6" stopOpacity={0.03} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis yAxisId="left" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                      <Area yAxisId="left" type="monotone" dataKey="cumViews" stroke="#2457D6" strokeWidth={2.2} fill="url(#cumViewsBlue)" name="Cumulative Views" />
                      <Line yAxisId="right" type="monotone" dataKey="cumLeads" stroke="#0C1B3A" strokeWidth={2.5} dot={false} name="Cumulative Leads" />
                      <Line yAxisId="right" type="monotone" dataKey="cumRegs" stroke="#0EA5E9" strokeWidth={2.2} dot={false} name="Cumulative Registrations" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

        {/* ═══════════════════════════════════════════════════════════════════
            GROUP 4: PLATFORM USERS & GOVERNANCE OPERATIONS
        ═══════════════════════════════════════════════════════════════════ */}
        <section id="section-governance" className="scroll-mt-36 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-[#EAF1FF] text-[#102D78]"><Layers size={15} /></span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#102D78]">4. Platform Users &amp; Governance Operations</h3>
                  <p className="text-[11px] text-slate-500">Click any Admin Activity module bar to filter the audit log table below</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-5">
              {/* Fixed User Verification & Health Donut */}
              <div className="col-span-12 lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">User Verification &amp; Account Health</h4>
                <p className="text-[11px] text-slate-500 mb-2">
                  {kpis.verifiedUsers ?? 0} verified of {kpis.totalRegisteredUsers ?? 0} users · {kpis.totalAdministrators ?? 0} admins
                </p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={userHealthDist}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={40}
                        outerRadius={72}
                        paddingAngle={3}
                        label
                        onClick={() => navigate("/users")}
                      >
                        {userHealthDist.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} className="cursor-pointer" />
                        ))}
                      </Pie>
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Admin Activity by Module (Click to Filter Audit Table Below) */}
              <div className="col-span-12 lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-[#E2E8F0] p-5 shadow-2xs">
                <h4 className="text-sm font-extrabold text-[#102D78] mb-1">Admin Activity by Module</h4>
                <p className="text-[11px] text-slate-500 mb-2">Click a module bar to filter the Recent Administrative Activities table</p>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={activityByModule}
                      onClick={(e: any) => {
                        if (e?.activeLabel) {
                          setSelectedAdminModule(selectedAdminModule === e.activeLabel ? null : String(e.activeLabel));
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip {...ADMIN_TOOLTIP_PROPS} />
                      <Bar dataKey="value" fill="#102D78" radius={[6, 6, 0, 0]} name="Events" className="cursor-pointer">
                        {activityByModule.map((entry) => (
                          <Cell
                            key={entry.name}
                            fill={selectedAdminModule === entry.name ? "#2457D6" : "#102D78"}
                            opacity={selectedAdminModule && selectedAdminModule !== entry.name ? 0.35 : 1}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </section>

        {/* Recent Administrative Activities (Connected to Admin Module Chart) */}
        <div id="section-audit" className="scroll-mt-36">
        <AdminDataTable
          title={selectedAdminModule ? `Recent Administrative Activities · Module: ${selectedAdminModule}` : "Recent Administrative Activities"}
          rows={filteredActivities}
          loading={loading}
          exportFilename="admin-recent-activities.csv"
          columns={[
            { key: "activity_id", label: "Activity ID" },
            { key: "admin_email", label: "Admin" },
            { key: "action", label: "Action" },
            { key: "module", label: "Module" },
            { key: "result", label: "Result" },
            { key: "description", label: "Description" },
            { key: "created_at", label: "Timestamp", render: (r) => new Date(r.created_at).toLocaleString() },
          ]}
        />
        </div>
      </div>
    </AdminLayout>
  );
}
