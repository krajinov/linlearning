import React, { useState, useEffect, useMemo } from "react";
import {
  FileText,
  RefreshCw,
  Download,
  Search,
  Filter,
  Zap,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { AuditLog } from "@/lib/supabase";
import { toast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type AuditLogWithUser = AuditLog & {
  users?: { email: string } | null;
  user?: { email: string } | null;
};

function getLogUserEmail(log: AuditLogWithUser): string {
  return log.users?.email ?? log.user?.email ?? "N/A";
}

export const AdminAuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogWithUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterAction, setFilterAction] = useState<string>("all");
  const [filterTable, setFilterTable] = useState<string>("all");
  const [filterRole, setFilterRole] = useState<string>("all");

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from("audit_logs")
        .select("*, users(email)")
        .order("event_time", { ascending: false })
        .limit(500);

      if (fetchError) {
        setError(fetchError.message);
        toast({
          title: "Error",
          description: fetchError.message,
          variant: "destructive",
        });
        return;
      }
      setLogs((data as AuditLogWithUser[]) ?? []);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to load audit logs";
      setError(msg);
      toast({
        title: "Error",
        description: msg,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = useMemo(() => {
    let list = logs;
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (log) =>
          log.action?.toLowerCase().includes(q) ||
          log.table_name?.toLowerCase().includes(q) ||
          log.role?.toLowerCase().includes(q) ||
          getLogUserEmail(log).toLowerCase().includes(q) ||
          log.lead_id?.toLowerCase().includes(q) ||
          log.ip_address?.toLowerCase().includes(q)
      );
    }
    if (filterAction !== "all")
      list = list.filter((log) => log.action === filterAction);
    if (filterTable !== "all")
      list = list.filter((log) => log.table_name === filterTable);
    if (filterRole !== "all") list = list.filter((log) => log.role === filterRole);
    return list;
  }, [logs, search, filterAction, filterTable, filterRole]);

  const uniqueActions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action).filter(Boolean))).sort(),
    [logs]
  );
  const uniqueTables = useMemo(
    () =>
      Array.from(new Set(logs.map((l) => l.table_name).filter(Boolean))).sort(),
    [logs]
  );
  const uniqueRoles = useMemo(
    () => Array.from(new Set(logs.map((l) => l.role).filter(Boolean))).sort(),
    [logs]
  );

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString(undefined, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Event Time",
      "User",
      "Role",
      "Action",
      "Table",
      "Lead",
      "IP Address",
    ];
    const rows = filteredLogs.map((log) => [
      formatTime(log.event_time),
      getLogUserEmail(log),
      log.role,
      log.action,
      log.table_name,
      log.lead_id ?? "N/A",
      log.ip_address ?? "N/A",
    ]);
    const csv =
      [headers.join(","), ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: "Export complete",
      description: "Audit logs exported as CSV.",
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <FileText className="h-7 w-7 text-gray-700" />
            Audit Logs
          </h1>
          <p className="text-gray-600 mt-1">
            Monitor all system activities and user actions
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchLogs()}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={handleExportCsv}
            disabled={loading || filteredLogs.length === 0}
            className="gap-2 bg-gray-900 hover:bg-gray-800"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-3">
          <Filter className="h-4 w-4" />
          Filters
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search actions, tables, users..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={filterAction} onValueChange={setFilterAction}>
            <SelectTrigger>
              <SelectValue placeholder="All actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              {uniqueActions.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterTable} onValueChange={setFilterTable}>
            <SelectTrigger>
              <SelectValue placeholder="All tables" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tables</SelectItem>
              {uniqueTables.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterRole} onValueChange={setFilterRole}>
            <SelectTrigger>
              <SelectValue placeholder="All roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {uniqueRoles.map((r) => (
                <SelectItem key={r} value={r}>
                  {r.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Activity Log */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center gap-2">
          <Zap className="h-5 w-5 text-amber-500" />
          <span className="font-medium text-gray-900">
            Activity Log ({filteredLogs.length} total event
            {filteredLogs.length !== 1 ? "s" : ""})
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-gray-500">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-600 mx-auto mb-3" />
            Loading audit logs…
          </div>
        ) : error ? (
          <div className="p-12 text-center text-red-600">{error}</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            No audit events match your filters. Sign-in and other audited
            actions will appear here. If you expect data, ensure{" "}
            <code className="bg-gray-100 px-1 rounded">
              setup-audit-logs.sql
            </code>{" "}
            has been run in Supabase.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Event Time
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    User
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Role
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Action
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Table
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Lead
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    IP Address
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-sm text-gray-900 whitespace-nowrap">
                      {formatTime(log.event_time)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {getLogUserEmail(log)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-800 capitalize">
                        {log.role.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-purple-100 text-purple-800 px-2.5 py-0.5 text-xs font-medium capitalize">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {log.table_name}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {log.lead_id ? log.lead_id.slice(0, 8) + "…" : "N/A"}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {log.ip_address ?? "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
