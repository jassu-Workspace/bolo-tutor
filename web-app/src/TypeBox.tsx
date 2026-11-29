import { useState, type FormEvent } from "react";

type Props = { label: string; disabled?: boolean; onSend: (text: string) => void };

/** The keyboard fallback for students who cannot speak right now. */
export function TypeBox({ label, disabled, onSend }: Props) {
  const [typed, setTyped] = useState("");

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = typed.trim();
    if (!text) return;
    setTyped("");
    onSend(text);
  }

  return (
    <form className="typebox" onSubmit={onSubmit}>
      <label htmlFor="typed">{label}</label>
      <div className="row">
        <input
          id="typed"
          value={typed}
          maxLength={500}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          enterKeyHint="send"
        />
        <button type="submit" className="primary" disabled={disabled}>
          Send
        </button>
      </div>
    </form>
  );
}
