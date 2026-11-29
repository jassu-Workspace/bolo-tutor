import { useState, type FormEvent } from "react";
import { Icon } from "./Icon";
import { BOARDS, CLASSES, MEDIUMS, type Profile } from "./profile";

type ChoiceProps<T> = {
  legend: string;
  name: string;
  options: readonly { value: T; label: string }[];
  value: T | undefined;
  onPick: (value: T) => void;
};

function Choice<T extends string | number>(props: ChoiceProps<T>) {
  return (
    <fieldset className="card">
      <legend>{props.legend}</legend>
      <div className="row">
        {props.options.map((option) => (
          <label key={option.value} className="choice">
            <input
              type="radio"
              name={props.name}
              checked={props.value === option.value}
              onChange={() => props.onPick(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = { initial: Profile | null; onDone: (profile: Profile) => void };

export function Onboarding({ initial, onDone }: Props) {
  const [draft, setDraft] = useState<Partial<Profile>>(initial ?? {});
  const { class_level, board, medium } = draft;
  const complete = class_level && board && medium;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (complete) onDone({ class_level, board, medium });
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      <div className="welcome">
        <h2 lang="te">మీ గురించి చెప్పండి</h2>
        <p>Tell us about your studies. It takes three taps.</p>
      </div>
      <Choice
        legend="మీ తరగతి · Your class"
        name="class"
        options={CLASSES}
        value={class_level}
        onPick={(value) => setDraft({ ...draft, class_level: value })}
      />
      <Choice
        legend="మీ బోర్డు · Your board"
        name="board"
        options={BOARDS}
        value={board}
        onPick={(value) => setDraft({ ...draft, board: value })}
      />
      <Choice
        legend="వివరణ భాష · Explanation language"
        name="medium"
        options={MEDIUMS}
        value={medium}
        onPick={(value) => setDraft({ ...draft, medium: value })}
      />
      <p className="muted">No name or phone number needed. These answers stay on this device.</p>
      <button type="submit" className="primary large" disabled={!complete}>
        మొదలుపెట్టండి · Start <Icon name="arrow" />
      </button>
    </form>
  );
}
