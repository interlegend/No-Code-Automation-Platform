import { Link } from "react-router-dom"
import { useState } from "react"
import { startExtensionRelay } from "../utils/extensionBridge.js"

function Nav2({ nodes, edges, setShowResults, setExecutionOrder, setVariables, setNodeOutputs, setDisplayNodes }) {
    const [isRunning, setIsRunning] = useState(false);

    const save = async () => {
        const data = { nodes, edges };
        const response = await fetch("/create-automation",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(data),
            }
        )
        const result = await response.json();
        console.log("Result:", result);
    }

    const BROWSER_NODE_TYPES = new Set([
        "openwebsite",
        "click",
        "text",
        "find_element",
        "read_text",
    ]);

    const run = async () => {
        if (isRunning) return;
        const usesBrowserNodes = (nodes || []).some((n) => BROWSER_NODE_TYPES.has(n?.type));
        setIsRunning(true);
        const relay = await startExtensionRelay();
        if (usesBrowserNodes && !relay.connected) {
            relay.stop();
            setIsRunning(false);
            alert(
                "❌ Final Form Bridge Chrome Extension was not detected on this tab.\n\nPlease make sure the extension is enabled and reloaded in chrome://extensions, then refresh this page and try again."
            );
            return;
        }
        try {
            const data = { nodes, edges };
            const response = await fetch("/run-automation",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(data),
                }
            );
            const result = await response.json();

            if (!response.ok) {
                alert("❌ Workflow failed: " + result.message);
                return;
            }
            setDisplayNodes(result.result.nodes);
            setShowResults(true);
            setExecutionOrder(result.result.executionOrder);
            setVariables(result.result.variables);
            setNodeOutputs(result.result.nodeOutputs);
        }
        catch (err) {
            alert("❌ Could not contact the backend!\n" + err.message);
        }
        finally {
            relay.stop();
            setIsRunning(false);
        }
    }

    return (
        <nav className="h-20 bg-white w-full flex shrink-0 justify-between items-center p-5">
            <div className="flex gap-5 items-center">
                <Link to="/" className="text-gray-600  py-1 px-3 rounded-xl hover:bg-gray-100 transition font-semibold"> {'<-'} Back</Link>
                <div className="h-5 w-0 border border-gray-200"></div>
                <div className="font-bold py-1 px-2 rounded-xl hover:bg-gray-100 transition">Untitled Automation</div>
                <div className="border-2 border-green-200 rounded-2xl py-1 px-3 text-green-700 font-semibold bg-green-100 text-[80%]">DRAFT</div>
            </div>
            <div className="flex gap-5 items-center">
                <div className="h-5 w-0 border border-gray-200"></div>
                <button className="py-1 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 cursor-pointer">Duplicate</button>
                <button className="py-1 px-3 rounded-xl hover:bg-gray-100 transition border border-gray-300 cursor-pointer" onClick={save}>Save</button>
                <button className="py-1 px-3 rounded-xl hover:bg-indigo-100 transition border border-gray-300 cursor-pointer">Preview</button>
                <button
                    disabled={isRunning}
                    className={`py-1 px-3 rounded-xl transition text-white font-semibold ${isRunning ? "bg-indigo-400 cursor-not-allowed" : "bg-indigo-600 hover:bg-indigo-700 cursor-pointer"}`}
                    onClick={run}
                >
                    {isRunning ? "Running..." : "Demo Run"}
                </button>
            </div>
        </nav>
    )
}

export default Nav2