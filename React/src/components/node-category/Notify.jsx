import play from "../../assets/play.png";
import Arr_map from "../Arr_map.jsx";

function Notify({ search = "" }) {
  const arr = [
    {
      type: "send_notification",
      icon: play,
      name: "Send Notification",
      description: "Send alert via Telegram or dry-run log",
      config: {
        channel: {
          label: "Channel",
          type: "dropdown",
          options: ["Telegram", "Console Log (Dry Run)"],
          value: "Telegram",
        },
        message: {
          label: "Message Template",
          type: "textarea",
          value: "{{diff.summaryText}}",
        },
        chat_id: {
          label: "Chat ID Override (optional)",
          type: "text",
          value: "",
        },
        parse_mode: {
          label: "Formatting Mode",
          type: "dropdown",
          options: ["Plain Text", "Markdown", "HTML"],
          value: "Plain Text",
        },
        result_variable: {
          label: "Save Delivery Info As",
          type: "text",
          value: "notification_result",
        },
      },
    },
  ];

  return <Arr_map arr={arr} Title="NOTIFY" search={search} />;
}

export default Notify;
