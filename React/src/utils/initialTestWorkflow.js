import play from "../assets/play.png";

// Temporary initial workflow for testing Browser nodes (swap back to [] when done testing)
export const INITIAL_TEST_NODES = [
  {
    id: "browser-test-1",
    type: "start",
    position: { x: 350, y: 40 },
    data: {
      icon: play,
      title: "Manual Start",
      description: "Trigger Workflow Manually",
      config: {},
    },
  },
  {
    id: "browser-test-2",
    type: "openwebsite",
    position: { x: 350, y: 210 },
    data: {
      icon: play,
      title: "Open Website",
      description: "Open the website with url",
      config: {
        url: {
          label: "Website URL",
          type: "text",
          value: "https://example.com",
        },
      },
    },
  },
  {
    id: "browser-test-3",
    type: "find_element",
    position: { x: 350, y: 380 },
    data: {
      icon: play,
      title: "Find Element",
      description: "Find element on screen",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "h1",
        },
      },
    },
  },
  {
    id: "browser-test-4",
    type: "read_text",
    position: { x: 350, y: 550 },
    data: {
      icon: play,
      title: "Read text",
      description: "Read text on screen",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "h1",
        },
        variable_name: {
          label: "Save Result As Variable",
          type: "text",
          value: "extracted_text",
        },
      },
    },
  },
  {
    id: "browser-test-5",
    type: "click",
    position: { x: 350, y: 720 },
    data: {
      icon: play,
      title: "Click",
      description: "Perform click operation",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "a",
        },
      },
    },
  },
];

export const INITIAL_TEST_EDGES = [
  {
    id: "e-browser-1-2",
    source: "browser-test-1",
    sourceHandle: "bottom",
    target: "browser-test-2",
    targetHandle: "top",
  },
  {
    id: "e-browser-2-3",
    source: "browser-test-2",
    sourceHandle: "bottom",
    target: "browser-test-3",
    targetHandle: "top",
  },
  {
    id: "e-browser-3-4",
    source: "browser-test-3",
    sourceHandle: "bottom",
    target: "browser-test-4",
    targetHandle: "top",
  },
  {
    id: "e-browser-4-5",
    source: "browser-test-4",
    sourceHandle: "bottom",
    target: "browser-test-5",
    targetHandle: "top",
  },
];
