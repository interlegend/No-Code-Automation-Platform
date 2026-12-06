import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "../utils/apiClient.js";

async function readJsonResponse(response, fallbackMessage) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || fallbackMessage);
  }
  return data;
}

function formatValue(value) {
  if (value === null || value === undefined) {
    return <span className="italic text-gray-400">NULL</span>;
  }
  if (typeof value === "object") {
    return (
      <pre className="max-w-xs whitespace-pre-wrap text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }
  return String(value);
}

function apiFetchWithAuth(url, options = {}) {
  const isMutation = options.method && !["GET", "HEAD"].includes(options.method.toUpperCase());
  return apiFetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...options.headers,
      ...(isMutation ? { "X-Requested-With": "NCAP" } : {}),
    },
  });
}

export default function AdminPanel() {
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [tableData, setTableData] = useState([]);
  const [schema, setSchema] = useState([]);
  const [stats, setStats] = useState({});
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [tablesLoading, setTablesLoading] = useState(true);
  const [schemaLoading, setSchemaLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(true);
  const [queryLoading, setQueryLoading] = useState(false);
  const [error, setError] = useState(null);
  const [schemaError, setSchemaError] = useState(null);
  const [queryError, setQueryError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [search, setSearch] = useState("");
  const [orderBy, setOrderBy] = useState("created_at");
  const [orderDir, setOrderDir] = useState("DESC");
  const [activeTab, setActiveTab] = useState("data");
  const [sqlQuery, setSqlQuery] = useState("SELECT * FROM users LIMIT 10;");
  const [queryResult, setQueryResult] = useState(null);
  const tableRequestId = useRef(0);

  const fetchTables = useCallback(async () => {
    try {
      const response = await apiFetchWithAuth("/api/admin/tables");
      const data = await readJsonResponse(response, "Could not load database tables");
      if (!Array.isArray(data.tables)) {
        throw new Error("The server returned an invalid table list");
      }
      setTables(data.tables);
    } catch (err) {
      setError(err.message || "Could not load database tables");
    } finally {
      setTablesLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const response = await apiFetchWithAuth("/api/admin/stats");
      const data = await readJsonResponse(response, "Could not load database statistics");
      if (!data.stats || typeof data.stats !== "object" || Array.isArray(data.stats)) {
        throw new Error("The server returned invalid database statistics");
      }
      setStats(data.stats);
    } catch (err) {
      setError(err.message || "Could not load database statistics");
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const fetchSchema = useCallback(async (table, signal) => {
    try {
      const response = await apiFetchWithAuth(`/api/admin/schema/${encodeURIComponent(table)}`, {
        signal,
      });
      const data = await readJsonResponse(response, "Could not load table schema");
      if (signal?.aborted) return;
      if (!Array.isArray(data.schema)) {
        throw new Error("The server returned an invalid table schema");
      }
      setSchema(data.schema);
    } catch (err) {
      if (signal?.aborted) return;
      setSchema([]);
      setSchemaError(err.message || "Could not load table schema");
    } finally {
      if (!signal?.aborted) setSchemaLoading(false);
    }
  }, []);

  const fetchTableData = useCallback(async (table, page = 1) => {
    const requestId = ++tableRequestId.current;
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: pagination.limit.toString(),
        orderBy: schema.some((column) => column.name === orderBy)
          ? orderBy
          : schema.find((column) => column.name === "created_at")?.name || schema[0]?.name || orderBy,
        orderDir,
      });
      if (search) {
        params.set("search", search);
        params.set("searchColumns", schema.map((column) => column.name).join(","));
      }

      const response = await apiFetchWithAuth(
        `/api/admin/data/${encodeURIComponent(table)}?${params.toString()}`
      );
      const data = await readJsonResponse(response, "Could not load table data");
      if (!Array.isArray(data.data) || !data.pagination) {
        throw new Error("The server returned an invalid table response");
      }
      if (requestId !== tableRequestId.current) return;

      setTableData(data.data);
      setPagination((current) => ({
        ...current,
        page: data.pagination.page,
        total: data.pagination.total,
        totalPages: data.pagination.totalPages,
      }));
    } catch (err) {
      if (requestId !== tableRequestId.current) return;
      setError(err.message || "Could not load table data");
    } finally {
      if (requestId === tableRequestId.current) setLoading(false);
    }
  }, [orderBy, orderDir, pagination.limit, schema, search]);

  const fetchQuery = useCallback(async () => {
    if (!sqlQuery.trim()) {
      setQueryResult(null);
      setQueryError("Enter a query to execute.");
      return;
    }

    setQueryLoading(true);
    setQueryError(null);
    setQueryResult(null);
    try {
      const response = await apiFetchWithAuth("/api/admin/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: sqlQuery }),
      });
      const data = await readJsonResponse(response, "Could not execute query");
      if (!Array.isArray(data.data)) {
        throw new Error("The server returned an invalid query response");
      }
      setQueryResult(data);
    } catch (err) {
      setQueryError(err.message || "Could not execute query");
    } finally {
      setQueryLoading(false);
    }
  }, [sqlQuery]);

  useEffect(() => {
    fetchTables();
    fetchStats();
  }, [fetchTables, fetchStats]);

  useEffect(() => {
    if (!selectedTable) return undefined;
    const controller = new AbortController();
    fetchSchema(selectedTable, controller.signal);
    return () => controller.abort();
  }, [fetchSchema, selectedTable]);

  useEffect(() => {
    if (!selectedTable || schemaLoading || schema.length === 0) return;

    fetchTableData(selectedTable, 1);
  }, [fetchTableData, orderBy, schema, schemaLoading, selectedTable]);

  useEffect(() => {
    if (!autoRefresh) return undefined;

    const interval = window.setInterval(() => {
      if (selectedTable && !schemaLoading && schema.length > 0) {
        fetchTableData(selectedTable, pagination.page);
      }
      fetchStats();
    }, 2000);

    return () => window.clearInterval(interval);
  }, [
    autoRefresh,
    fetchStats,
    fetchTableData,
    pagination.page,
    schema,
    schemaLoading,
    selectedTable,
  ]);

  const handlePageChange = (newPage) => {
    if (selectedTable && newPage >= 1 && newPage <= pagination.totalPages) {
      setLoading(true);
      setError(null);
      fetchTableData(selectedTable, newPage);
    }
  };

  const handleSort = (columnName) => {
    setLoading(true);
    setError(null);
    if (orderBy === columnName) {
      setOrderDir((current) => (current === "ASC" ? "DESC" : "ASC"));
    } else {
      setOrderBy(columnName);
      setOrderDir("ASC");
    }
  };

  const exportQueryResults = () => {
    const rows = queryResult?.data || [];
    if (rows.length === 0) return;

    const columns = Object.keys(rows[0]);
    const escapeCsv = (value) => {
      let text = value === null || value === undefined
        ? ""
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
      if (typeof value === "string" && /^[\t\r\n ]*[=+\-@]/.test(text)) {
        text = `'${text}`;
      }
      return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = [
      columns.map(escapeCsv).join(","),
      ...rows.map((row) => columns.map((column) => escapeCsv(row[column])).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `query-results-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const selectTable = (table) => {
    tableRequestId.current += 1;
    setSelectedTable(table || null);
    setLoading(Boolean(table));
    setError(null);
    setTableData([]);
    setSchema([]);
    setSchemaError(null);
    setSchemaLoading(Boolean(table));
    setPagination((current) => ({ ...current, page: 1, total: 0, totalPages: 0 }));
  };

  const selectTab = (tab) => {
    setActiveTab(tab);
    setError(null);
    setQueryError(null);
    setQueryResult(null);
  };

  const dataColumns = tableData.length > 0 ? Object.keys(tableData[0]) : [];
  const queryRows = queryResult?.data || [];
  const queryColumns = queryRows.length > 0 ? Object.keys(queryRows[0]) : [];
  const selectedSortColumn = schema.some((column) => column.name === orderBy)
    ? orderBy
    : schema.find((column) => column.name === "created_at")?.name || schema[0]?.name || "";

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-900">Admin Panel</h1>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(event) => setAutoRefresh(event.target.checked)}
                className="rounded border-gray-300"
              />
              Auto-refresh (2s)
            </label>
            <button
              type="button"
              onClick={() => {
                setTablesLoading(true);
                setStatsLoading(true);
                fetchTables();
                fetchStats();
                if (selectedTable && schema.length > 0) {
                  setLoading(true);
                  setError(null);
                  fetchTableData(selectedTable, pagination.page);
                }
                if (selectedTable) {
                  setSchemaLoading(true);
                  setSchemaError(null);
                  fetchSchema(selectedTable);
                }
              }}
              disabled={loading || queryLoading || tablesLoading || statsLoading}
              className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading || queryLoading || tablesLoading || statsLoading ? "Refreshing..." : "Refresh All"}
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-500 hover:text-red-700"
              aria-label="Dismiss error"
            >
              ×
            </button>
          </div>
        )}

        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-7">
          {Object.entries(stats)
            .filter(([name]) => name !== "databaseSizeBytes")
            .map(([table, count]) => (
              <div key={table} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
                <p className="text-sm capitalize text-gray-500">{table.replace(/_/g, " ")}</p>
                <p className="text-2xl font-bold text-gray-900">
                  {Number(count).toLocaleString()}
                </p>
              </div>
            ))}
          {stats.databaseSizeBytes !== undefined && (
            <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
              <p className="text-sm text-gray-500">DB Size</p>
              <p className="text-2xl font-bold text-gray-900">
                {(stats.databaseSizeBytes / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
          )}
          {statsLoading && Object.keys(stats).length === 0 && (
            <p role="status" className="text-sm text-gray-500">Loading database statistics...</p>
          )}
        </div>

        <div className="mb-4 border-b border-gray-200">
          <nav className="flex gap-1" aria-label="Admin panel tabs">
            {[
              ["data", "Data"],
              ["schema", "Schema"],
              ["query", "SQL Query"],
            ].map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => selectTab(tab)}
                aria-selected={activeTab === tab}
                role="tab"
                className={`rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
          {(activeTab === "data" || activeTab === "schema") && (
            <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 bg-gray-50 p-4">
              <label className="flex items-center gap-2 text-sm font-medium">
                Table:
                <select
                  value={selectedTable || ""}
                  onChange={(event) => selectTable(event.target.value)}
                  className="rounded border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a table...</option>
                  {tables.map((table) => (
                    <option key={table} value={table}>{table}</option>
                  ))}
                </select>
              </label>
              {tablesLoading && tables.length === 0 && (
                <span role="status" className="text-sm text-gray-500">Loading tables...</span>
              )}
              {!tablesLoading && tables.length === 0 && (
                <span className="text-sm text-gray-500">No database tables available.</span>
              )}
              {selectedTable && (
                <>
                  <span className="text-sm text-gray-500">
                    {pagination.total.toLocaleString()} rows
                  </span>
                  {activeTab === "data" && (
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      <input
                        type="search"
                        aria-label="Search table rows"
                        placeholder="Search..."
                        value={search}
                        onChange={(event) => {
                          setLoading(true);
                          setError(null);
                          setSearch(event.target.value);
                        }}
                        className="w-64 rounded border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <label className="sr-only" htmlFor="admin-order-by">Sort by column</label>
                      <select
                        id="admin-order-by"
                        value={selectedSortColumn}
                        onChange={(event) => {
                          setLoading(true);
                          setError(null);
                          setOrderBy(event.target.value);
                        }}
                        className="rounded border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {schema.map((column) => (
                          <option key={column.name} value={column.name}>{column.name}</option>
                        ))}
                      </select>
                      <label className="sr-only" htmlFor="admin-order-dir">Sort direction</label>
                      <select
                        id="admin-order-dir"
                        value={orderDir}
                        onChange={(event) => {
                          setLoading(true);
                          setError(null);
                          setOrderDir(event.target.value);
                        }}
                        className="rounded border border-gray-300 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="DESC">DESC</option>
                        <option value="ASC">ASC</option>
                      </select>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "data" && (
            <div className="overflow-x-auto">
              {!selectedTable && (
                <p className="p-6 text-sm text-gray-500">Select a table to view its data.</p>
              )}
              {selectedTable && schemaLoading && (
                <p role="status" className="p-6 text-sm text-gray-500">Loading table...</p>
              )}
              {selectedTable && schemaError && (
                <p role="alert" className="p-6 text-sm text-red-700">{schemaError}</p>
              )}
              {selectedTable && !schemaLoading && !schemaError && loading && tableData.length === 0 && (
                <p role="status" className="p-6 text-sm text-gray-500">Loading table data...</p>
              )}
              {selectedTable && !schemaLoading && !schemaError && !loading && !error && tableData.length === 0 && (
                <p className="p-6 text-sm text-gray-500">No rows found for this table.</p>
              )}
              {selectedTable && tableData.length > 0 && (
                <>
                  <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                    <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
                      <tr>
                        {dataColumns.map((column) => (
                          <th
                            key={column}
                            scope="col"
                            aria-sort={selectedSortColumn === column
                              ? orderDir === "ASC" ? "ascending" : "descending"
                              : "none"}
                            className="whitespace-nowrap px-4 py-3"
                          >
                            <button
                              type="button"
                              onClick={() => handleSort(column)}
                              className="font-semibold hover:text-blue-600"
                            >
                              {column}
                              {selectedSortColumn === column && (
                                <span aria-hidden="true">{orderDir === "ASC" ? " ↑" : " ↓"}</span>
                              )}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {tableData.map((row, rowIndex) => (
                        <tr key={row.id ?? `${pagination.page}-${rowIndex}`} className={rowIndex % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                          {dataColumns.map((column) => (
                            <td key={column} className="max-w-sm break-words px-4 py-3 align-top text-gray-700">
                              {formatValue(row[column])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handlePageChange(pagination.page - 1)}
                        disabled={pagination.page <= 1 || loading}
                        className="rounded border border-gray-300 px-3 py-1 text-sm disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <span className="text-sm text-gray-600">
                        Page {pagination.page} of {pagination.totalPages}
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePageChange(pagination.page + 1)}
                        disabled={pagination.page >= pagination.totalPages || loading}
                        className="rounded border border-gray-300 px-3 py-1 text-sm disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "schema" && (
            <div className="overflow-x-auto p-4">
              {!selectedTable && (
                <p className="text-sm text-gray-500">Select a table to view its schema.</p>
              )}
              {selectedTable && schemaLoading && (
                <p role="status" className="text-sm text-gray-500">Loading table schema...</p>
              )}
              {selectedTable && schemaError && (
                <p role="alert" className="text-sm text-red-700">{schemaError}</p>
              )}
              {selectedTable && !schemaLoading && !schemaError && schema.length > 0 && (
                <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
                    <tr>
                      {["CID", "Name", "Type", "Not Null", "Default", "PK"].map((heading) => (
                        <th key={heading} scope="col" className="px-4 py-3">{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {schema.map((column) => (
                      <tr key={column.cid}>
                        <td className="px-4 py-3">{column.cid}</td>
                        <td className="px-4 py-3 font-medium text-gray-900">{column.name}</td>
                        <td className="px-4 py-3">{column.type || "—"}</td>
                        <td className="px-4 py-3">{column.notnull ? "Yes" : "No"}</td>
                        <td className="px-4 py-3">{formatValue(column.dflt_value)}</td>
                        <td className="px-4 py-3">{column.pk ? "Yes" : "No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {selectedTable && !schemaLoading && !schemaError && schema.length === 0 && (
                <p className="text-sm text-gray-500">No columns found for this table.</p>
              )}
            </div>
          )}

          {activeTab === "query" && (
            <div className="space-y-4 p-4">
              <label htmlFor="admin-sql-query" className="block text-sm font-medium text-gray-700">
                SQL query
              </label>
              <textarea
                id="admin-sql-query"
                value={sqlQuery}
                onChange={(event) => setSqlQuery(event.target.value)}
                rows={6}
                spellCheck={false}
                placeholder={"SELECT * FROM users LIMIT 10;\nPRAGMA table_info(users);"}
                className="w-full rounded border border-gray-300 p-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500">
                Read-only queries are supported. Execute one statement at a time.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={fetchQuery}
                  disabled={queryLoading}
                  className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {queryLoading ? "Executing..." : "Execute"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSqlQuery("SELECT * FROM users LIMIT 10;");
                    setQueryResult(null);
                    setQueryError(null);
                  }}
                  className="rounded border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50"
                >
                  Reset
                </button>
              </div>

              {queryError && (
                <div role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {queryError}
                </div>
              )}
              {queryResult && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-gray-600">
                      {queryResult.rowCount ?? queryRows.length} rows returned
                    </p>
                    <button
                      type="button"
                      onClick={exportQueryResults}
                      disabled={queryRows.length === 0}
                      className="rounded border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Export CSV
                    </button>
                  </div>
                  {queryRows.length === 0 ? (
                    <p className="rounded bg-gray-50 p-4 text-sm text-gray-500">The query returned no rows.</p>
                  ) : (
                    <div className="overflow-x-auto rounded border border-gray-200">
                      <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
                        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-600">
                          <tr>
                            {queryColumns.map((column) => (
                              <th key={column} scope="col" className="whitespace-nowrap px-4 py-3">
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {queryRows.map((row, rowIndex) => (
                            <tr key={row.id ?? rowIndex} className={rowIndex % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                              {queryColumns.map((column) => (
                                <td key={column} className="max-w-sm break-words px-4 py-3 align-top text-gray-700">
                                  {formatValue(row[column])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
