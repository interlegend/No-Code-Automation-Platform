import play from "../../assets/play.png";
import Arr_map from "../Arr_map.jsx";

function Browser({ search = "" }) {
  const arr = [
    {
      type: "target_tab",
      icon: play,
      name: "Target Tab",
      description: "Find and select existing browser tab",
      config: {
        match_type: {
          label: "Match By",
          type: "dropdown",
          options: ["URL contains", "Title contains", "Domain equals"],
          value: "URL contains",
        },
        match_value: {
          label: "Search Value",
          type: "text",
          value: "",
        },
        strategy: {
          label: "Match Strategy",
          type: "dropdown",
          options: [
            "Most recently used",
            "First match",
            "Open fallback URL if missing",
          ],
          value: "Most recently used",
        },
        fallback_url: {
          label: "Fallback URL (if missing)",
          type: "text",
          value: "",
        },
        focus_tab: {
          label: "Bring Tab to Front",
          type: "checkbox",
          value: true,
          helpText: "Focus matched tab",
        },
      },
    },
    {
      type: "openwebsite",
      icon: play,
      name: "Open Website",
      description: "Open the website with url",
      config: {
        url: {
          label: "Website URL",
          type: "text",
          value: "",
        },
      },
    },
    {
      type: "click",
      icon: play,
      name: "Click",
      description: "Perform click operation",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "",
        },
      },
    },
    {
      type: "text",
      icon: play,
      name: "Text",
      description: "Enter Text",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "",
        },
        text: {
          label: "Text to Enter",
          type: "text",
          value: "",
        },
      },
    },
    {
      type: "find_element",
      icon: play,
      name: "Find Element",
      description: "Find element on screen",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "",
        },
      },
    },
    {
      type: "read_text",
      icon: play,
      name: "Read text",
      description: "Read text on screen",
      config: {
        targetelement: {
          label: "Element Selector",
          type: "text",
          value: "",
        },
        variable_name: {
          label: "Save Result As Variable",
          type: "text",
          value: "extracted_text",
        },
      },
    },
    {
      type: "extract_data",
      icon: play,
      name: "Extract Data",
      description: "Extract text, attributes, lists or tables",
      config: {
        selector: {
          label: "Element Selector",
          type: "text",
          value: "table",
        },
        mode: {
          label: "Extraction Mode",
          type: "dropdown",
          options: [
            "Single Text",
            "Attribute",
            "List (All Matches)",
            "Table (Structured Rows)",
          ],
          value: "Table (Structured Rows)",
        },
        attribute_name: {
          label: "Attribute Name (for Attribute mode)",
          type: "text",
          value: "href",
        },
        variable_name: {
          label: "Save Result To Variable",
          type: "text",
          value: "extracted_data",
        },
        first_row_header: {
          label: "First Row is Header (for Table)",
          type: "checkbox",
          value: true,
          helpText: "Treat 1st row as column headers",
        },
      },
    },
  ];

  return <Arr_map arr={arr} Title="BROWSER" search={search} />;
}

export default Browser;