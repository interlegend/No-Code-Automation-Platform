import { createWorkflow, getWorkflow, getUserWorkflows } from "./workflows.js";

const nodes = [
  {
    id: "1",
    type: "start",
    position: { x: 100, y: 100 },
    data: {},
  },
  {
    id: "2",
    type: "openwebsite",
    position: { x: 300, y: 100 },
    data: {
      config: {
        url: { value: "https://google.com" },
      },
    },
  },
];

const edges = [
  {
    id: "e1-2",
    source: "1",
    target: "2",
  },
];

createWorkflow("wf_001", "user_101", "Google Website Test", nodes, edges);

console.log("SAVED WORKFLOW");

const workflow = getWorkflow("wf_001", "user_101");

console.log("LOADED WORKFLOW:");
console.log(workflow);

console.log("ALL USER WORKFLOWS:");
console.log(getUserWorkflows("user_101"));
