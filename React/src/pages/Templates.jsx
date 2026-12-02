import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Nav from "../components/Nav.jsx";
import UseTemplate from "../components/UseTemplate.jsx";
import Searchbar from "../components/Searchbar.jsx";
import { WORKFLOW_TEMPLATES } from "../utils/workflowTemplates.js";

const ROLE_FILTERS = ["All Roles", "Students", "Faculty", "General"];

function Templates({ search = "", setsearch }) {
  const [selectedRole, setSelectedRole] = useState("All Roles");
  const [expandedTipId, setExpandedTipId] = useState(null);
  const navigate = useNavigate();

  const q = (search || "").trim().toLowerCase();

  const filteredTemplates = WORKFLOW_TEMPLATES.filter((template) => {
    const matchesRole =
      selectedRole === "All Roles" || template.role === selectedRole;
    if (!matchesRole) return false;
    if (!q) return true;
    return (
      template.name.toLowerCase().includes(q) ||
      template.description.toLowerCase().includes(q) ||
      template.role.toLowerCase().includes(q) ||
      (template.tags || []).some((tag) => tag.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Nav />
      <div className="w-full max-w-6xl mx-auto px-6 py-10 flex flex-col gap-6">
        <div className="flex flex-col gap-4 border-b pb-7 border-gray-300">
          <div className="bg-amber-100 text-amber-800 text-xs font-bold uppercase tracking-wide w-fit rounded-full px-3.5 py-1">
            Ready-to-Run Workflow Blueprints
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-2">
              <h1 className="font-bold text-3xl text-gray-900">
                Automation Templates
              </h1>
              <p className="font-light text-lg text-gray-600 max-w-2xl">
                Prebuilt workflows with triggers, tab targeting, extraction,
                diff detection, and Telegram notifications. Load any blueprint
                into the editor, customize selectors with one click, and
                schedule it.
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Filter templates by role"
            className="inline-flex flex-wrap gap-1 bg-white border border-gray-200 w-fit rounded-xl p-1"
          >
            {ROLE_FILTERS.map((role) => (
              <button
                key={role}
                type="button"
                role="tab"
                aria-selected={selectedRole === role}
                onClick={() => setSelectedRole(role)}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold cursor-pointer transition ${
                  selectedRole === role
                    ? "bg-indigo-600 text-white"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>

        <Searchbar
          Search={search}
          onSearch={setsearch}
          Placeholder="Search templates (e.g. FFCS, LMS, Attendance, Exam, Table)..."
        />

        {filteredTemplates.length === 0 ? (
          <div className="p-10 bg-white rounded-2xl border border-gray-200 flex flex-col items-start gap-3">
            <h2 className="text-xl font-bold text-gray-800">
              No templates match your filter
            </h2>
            <p className="text-gray-600 text-sm">
              Try switching to All Roles or clearing your search query.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedRole("All Roles");
                if (setsearch) setsearch("");
              }}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm hover:border-indigo-300 transition"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {tpl.role}
                    </span>
                    <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                      {tpl.triggerSummary}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-bold text-xl text-gray-900">
                      {tpl.name}
                    </h2>
                    <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                      {tpl.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {tpl.stepsPreview.map((step, idx) => (
                      <span
                        key={`${tpl.id}-step-${idx}`}
                        className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-gray-700 border border-gray-200"
                      >
                        {step}
                      </span>
                    ))}
                  </div>

                  {expandedTipId === tpl.id && (
                    <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100 text-xs text-indigo-900 leading-relaxed">
                      <span className="font-bold">Setup Tip:</span>{" "}
                      {tpl.setupTip}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 pt-3 border-t border-gray-100">
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>{tpl.nodes.length} connected blocks</span>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTipId(
                          expandedTipId === tpl.id ? null : tpl.id,
                        )
                      }
                      className="text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                    >
                      {expandedTipId === tpl.id ? "Hide setup tip" : "Setup tip"}
                    </button>
                  </div>
                  <UseTemplate
                    label="Use Template"
                    onUse={() =>
                      navigate(`/create-automation?template=${tpl.id}`)
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default Templates;