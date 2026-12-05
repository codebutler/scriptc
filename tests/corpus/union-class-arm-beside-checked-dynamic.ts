// A union of a class and an arm the checked-dynamic representation holds
// (`object`, a record with no static lowering): the class arm is held by
// reference, so identity, `instanceof`, private reads and writes, and method
// dispatch on the instance all survive.

class WindowDocument {
  #value: string;
  #edits = 0;
  constructor(value: string) {
    this.#value = value;
  }
  get value(): string {
    return this.#value;
  }
  edit(text: string): number {
    this.#value += text;
    return ++this.#edits;
  }
  static isFresh(doc: WindowDocument): boolean {
    return #edits in doc && doc.#edits === 0;
  }
}

class TextDocument extends WindowDocument {
  override edit(text: string): number {
    return super.edit(text.toUpperCase());
  }
}

interface MountOptions {
  title: string;
  document?: object | WindowDocument | null;
}

function describe(options: MountOptions, shown: WindowDocument): string {
  const doc = options.document;
  if (doc instanceof WindowDocument) {
    const fresh = WindowDocument.isFresh(doc);
    const edits = doc.edit("!");
    return `${options.title}: ${doc.value} same=${doc === shown} fresh=${fresh} edits=${edits} text=${doc instanceof TextDocument}`;
  }
  if (doc === null) return `${options.title}: null`;
  if (doc === undefined) return `${options.title}: none`;
  return `${options.title}: config ${JSON.stringify(doc)}`;
}

function runtime(): void {
  // A class declared in a function holds the union in a field.
  class ProcessRecord {
    readonly entry: MountOptions | undefined;
    constructor(entry: MountOptions | undefined) {
      this.entry = entry;
    }
  }
  const shown = new WindowDocument("notes");
  const records = [
    new ProcessRecord({ title: "window", document: shown }),
    new ProcessRecord({ title: "again", document: shown }),
    new ProcessRecord({ title: "text", document: new TextDocument("draft") }),
    new ProcessRecord({ title: "config", document: { app: "text", drafts: ["a"] } }),
    new ProcessRecord({ title: "null", document: null }),
    new ProcessRecord({ title: "absent" }),
    new ProcessRecord(undefined),
  ];
  for (const record of records)
    console.log(record.entry ? describe(record.entry, shown) : "no entry");
  // Edits made through the union reached the instance itself.
  console.log(shown.value, shown.edit("?"));
}
runtime();
