type ListSwitchProps<T extends string> = {
  /** What the buttons choose between, for a screen reader: "Games to list". */
  label: string;
  /** Each choice and its words, the count it would list included. */
  choices: readonly (readonly [T, string])[];
  chosen: T;
  onChange: (next: T) => void;
};

/** A row of buttons that narrows the long list under it to part of itself. One is always on. */
export default function ListSwitch<T extends string>({
  label,
  choices,
  chosen,
  onChange,
}: ListSwitchProps<T>) {
  return (
    <div role="group" aria-label={label} className="mt-6 flex flex-wrap gap-2">
      {choices.map(([value, words]) => (
        <button
          key={value}
          type="button"
          aria-pressed={chosen === value}
          onClick={() => onChange(value)}
          className={`tabular min-h-11 rounded-full border px-4 font-semibold transition ${
            chosen === value
              ? "border-chalk bg-chalk text-ocean-deep"
              : "border-chalk/30 text-chalk-dim hover:border-chalk/60 hover:text-chalk"
          }`}
        >
          {words}
        </button>
      ))}
    </div>
  );
}
