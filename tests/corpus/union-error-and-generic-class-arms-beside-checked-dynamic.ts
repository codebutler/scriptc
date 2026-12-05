// An Error subclass and a generic class beside an `object` arm: both ride the
// checked-dynamic representation by reference, keeping their class, fields,
// private members and identity.

class SaveError extends Error {
  readonly path: string;
  constructor(path: string) {
    super(`cannot save ${path}`);
    this.name = "SaveError";
    this.path = path;
  }
}
class Box<T> {
  #value: T;
  constructor(value: T) {
    this.#value = value;
  }
  get value(): T {
    return this.#value;
  }
}
interface Outcome {
  label: string;
  detail?: object | SaveError | Box<number> | null;
}
function report(outcome: Outcome): string {
  const detail = outcome.detail;
  if (detail instanceof SaveError) return `${outcome.label}: ${detail.name} ${detail.message} at ${detail.path} ${detail instanceof Error}`;
  if (detail instanceof Box) return `${outcome.label}: box ${detail.value + 1}`;
  return `${outcome.label}: ${JSON.stringify(detail)}`;
}
function runtime(): void {
  class Entry {
    readonly outcome: Outcome | undefined;
    constructor(outcome: Outcome | undefined) {
      this.outcome = outcome;
    }
  }
  const failure = new SaveError("/a.txt");
  const entries = [
    new Entry({ label: "error", detail: failure }),
    new Entry({ label: "box", detail: new Box(41) }),
    new Entry({ label: "plain", detail: { code: 7 } }),
    new Entry({ label: "none", detail: null }),
    new Entry(undefined),
  ];
  for (const entry of entries) console.log(entry.outcome ? report(entry.outcome) : "no outcome");
  console.log(entries[0]?.outcome?.detail === failure);
}
runtime();
