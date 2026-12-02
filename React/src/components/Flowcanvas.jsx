import { ReactFlow, Background, Controls, addEdge, MarkerType, useReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import Triggers_nodes from './nodes/Triggers_nodes.jsx';
import CustomConnectionLine from './CustomConnectionLine.jsx';
import Logic_nodes from './nodes/Logic_nodes.jsx';
import Browser_nodes from './nodes/Browser_nodes.jsx';
import Flow_nodes from './nodes/Flow_nodes.jsx';
import Data_nodes from './nodes/Data_nodes.jsx';
import Storage_nodes from './nodes/Storage_nodes.jsx';
import Notify_nodes from './nodes/Notify_nodes.jsx';


const nodeTypes = {
    // Triggers
    start: Triggers_nodes,
    schedule: Triggers_nodes,
    interval: Triggers_nodes,
    webhook: Triggers_nodes,

    // Browser
    target_tab: Browser_nodes,
    openwebsite: Browser_nodes,
    url: Browser_nodes,
    click: Browser_nodes,
    text: Browser_nodes,
    find_element: Browser_nodes,
    read_text: Browser_nodes,
    extract_data: Browser_nodes,

    // Logic
    condition: Logic_nodes,
    switch: Logic_nodes,
    loop: Logic_nodes,
    error_handling: Logic_nodes,

    // Flow
    wait: Flow_nodes,
    repeat: Flow_nodes,
    for_each: Flow_nodes,
    stop: Flow_nodes,

    // Data
    set_variable: Data_nodes,
    get_variable: Data_nodes,
    calculate: Data_nodes,
    format: Data_nodes,
    compare_diff: Data_nodes,

    // Storage
    save_value: Storage_nodes,
    get_value: Storage_nodes,

    // Notify
    send_notification: Notify_nodes,
};

function Flowcanvas({
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    setNodes,
    setEdges,
    onNodeSelect
}) {




    const { screenToFlowPosition } = useReactFlow();

    const handleDragOver = (event) => {
        event.preventDefault();
    }

    const handleDrop = (event) => {
        event.preventDefault();
        const data = event.dataTransfer.getData("Drag");
        if (!data) return;
        let item;
        try {
            item = JSON.parse(data);
        } catch {
            return;
        }
        if (!item || !item.type) return;

        const position = screenToFlowPosition({
            x: event.clientX,
            y: event.clientY
        });

        const newNode = {
            id: crypto.randomUUID(),
            type: item.type,
            position: position,
            data: {
                icon: item.icon,
                title: item.name,
                description: item.description,
                config: item.config ? JSON.parse(JSON.stringify(item.config)) : {} //deep copy not shallow as its not referencing same objects
            }
        };

        setNodes((currentNodes) => [
            ...currentNodes,
            newNode
        ]);
    }



    const onConnect = (connection) => {
        setEdges((currentEdges) => {
            return addEdge(connection, currentEdges);
        })
    }

    return (
        <div className="w-full h-full" onDragOver={handleDragOver} onDrop={handleDrop}>
            <ReactFlow nodes={nodes} onNodesChange={onNodesChange} edges={edges} onEdgesChange={onEdgesChange} onConnect={onConnect} nodeTypes={nodeTypes} connectionLineComponent={CustomConnectionLine}
                elevateEdgesOnSelect={true}
                onNodesDelete={(deleted) => {
                    if (onNodeSelect && Array.isArray(deleted) && deleted.length > 0) {
                        onNodeSelect((prev) =>
                            prev && deleted.some((d) => d.id === prev.id) ? null : prev
                        );
                    }
                }}
                defaultEdgeOptions={{
                    type: "simplebezier",
                    style: {
                        strokeWidth: 3,
                        stroke: "black",
                        color: "black",



                    },
                    markerEnd: {
                        type: MarkerType.ArrowClosed,
                        width: 12,
                        height: 12,
                        color: 'black',
                    },
                }}
                connectionLineType="simplebezier"
                connectionLineStyle={{
                    strokeWidth: 3,
                    stroke: "#a1a1aa",
                    strokeDasharray: "5,5"

                }}
                onNodeClick={(event, node) => {
                    onNodeSelect(node);
                }}
            >
                <Background />
                <Controls />
            </ReactFlow>
        </div>
    )
}

export default Flowcanvas