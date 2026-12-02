import { Link } from "react-router-dom";

function Hero() {
  return (
    <div className="flex-1 bg-slate-100 w-full">
      <div className="w-full max-w-6xl mx-auto px-6 py-12 flex flex-col gap-12">
        <div className="border border-gray-200 shadow-sm flex flex-col gap-6 p-8 md:p-12 bg-white rounded-3xl">
          <div className="text-sm font-bold border border-purple-200 rounded-full px-4 py-1.5 w-fit bg-purple-50 text-purple-700">
            Visual Browser &amp; Portal Automation
          </div>
          <h1 className="text-3xl md:text-5xl font-bold text-gray-900 max-w-3xl leading-tight">
            Automate the repetitive parts of campus and web workflows.
          </h1>
          <p className="text-lg md:text-xl text-gray-600 max-w-2xl leading-relaxed">
            Build workflows visually using connected blocks—no coding required.
            Target open Chrome portal tabs, pick CSS selectors visually, track
            table or text diffs, and receive instant Telegram alerts on a local
            background schedule.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/create-automation"
              className="px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition shadow-sm"
            >
              + Create Automation
            </Link>
            <Link
              to="/templates"
              className="px-5 py-3 rounded-xl border border-gray-300 bg-white hover:bg-slate-50 text-gray-800 font-semibold transition"
            >
              Explore Templates
            </Link>
            <Link
              to="/my-automations"
              className="px-5 py-3 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition"
            >
              My Automations &amp; Schedules
            </Link>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            How It Works
          </div>
          <h2 className="text-2xl font-bold text-gray-900">
            End-to-End Visual Automation
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 font-bold flex items-center justify-center">
                1
              </div>
              <div className="font-bold text-lg text-gray-900">
                Choose Blocks or Templates
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                Start from ready-to-run campus blueprints or drag triggers, tab
                actions, extraction, and logic blocks onto the canvas.
              </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 font-bold flex items-center justify-center">
                2
              </div>
              <div className="font-bold text-lg text-gray-900">
                Target Tabs &amp; Pick Elements
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                Attach directly to already signed-in Chrome portal tabs and
                capture CSS selectors visually with Pick from Tab.
              </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-800 font-bold flex items-center justify-center">
                3
              </div>
              <div className="font-bold text-lg text-gray-900">
                Detect Diffs &amp; Alert
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                Compare extracted tables or values against persistent user-scoped
                baselines and notify Telegram only when something changes.
              </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3 shadow-sm">
              <div className="w-9 h-9 rounded-xl bg-green-100 text-green-800 font-bold flex items-center justify-center">
                4
              </div>
              <div className="font-bold text-lg text-gray-900">
                Run Live &amp; Schedule
              </div>
              <p className="text-sm text-gray-600 leading-relaxed">
                Execute in real Chrome tabs, inspect full run history, and sync
                Chrome background alarms with session-expiry auto-pause.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Hero;