function UseTemplate({ onUse, label = "Use Template" }) {
  return (
    <button
      type="button"
      onClick={onUse}
      className="flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer transition"
    >
      {label}
    </button>
  );
}

export default UseTemplate;