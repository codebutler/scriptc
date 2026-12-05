// A field initializer hands an arrow function that reads a later private
// field to other code. Stored and called after construction, it reads the
// field. Called at once, while the later field is not installed yet, it
// throws Node's TypeError, which the caller here catches.

class Command {
  #run: (() => void) | null = null;
  readonly label: string;
  constructor(label: string) {
    this.label = label;
  }
  onRun(run: () => void): this {
    this.#run = run;
    return this;
  }
  run(): void {
    this.#run?.();
  }
}

function measured(label: string, measure: () => number): string {
  try {
    return `${label} ${measure()}`;
  } catch (error) {
    return `${label} failed: ${error instanceof TypeError} ${(error as Error).message}`;
  }
}

class DockLayout {
  readonly #reset = new Command("Reset Layout").onRun(() => this.reset());
  readonly #early = measured("early", () => this.#panels.size);
  readonly #panels = new Map<string, string>();
  readonly #late = measured("late", () => this.#panels.size);

  panel(id: string, title: string): this {
    this.#panels.set(id, title);
    return this;
  }

  reset(): void {
    console.log(`reset ${[...this.#panels.keys()].join(",")}`);
    this.#panels.clear();
  }

  report(): void {
    console.log(this.#early);
    console.log(this.#late);
    this.#reset.run();
    console.log(`after reset: ${this.#panels.size} panels`);
  }
}

const layout = new DockLayout().panel("tools", "Tools").panel("history", "History");
layout.report();
