// A base constructor calls a method a derived class overrides. The override
// runs before the derived class's private fields are installed, so it asks
// `#field in this` first; a field it reads without asking throws Node's
// TypeError. Fields install one by one, in declaration order.

class Widget {
  readonly name: string;
  constructor(name: string) {
    this.name = name;
    this.changed("layout");
    this.changed("children");
  }
  protected changed(area: string): void {
    console.log(`${this.name}: base saw ${area}`);
  }
}

class Table extends Widget {
  #batchDepth = 0;
  #rows: string[] = [];
  #updating = false;

  constructor() {
    super("table");
    this.changed("rows");
    this.#batchDepth++;
    this.#rows.push("first");
    this.changed("rows");
  }

  protected override changed(area: string): void {
    if (#updating in this && !this.#updating && this.#batchDepth === 0)
      console.log(`table settles ${area} (${this.#rows.length} rows)`);
    else if (#updating in this) console.log(`table batches ${area} at depth ${this.#batchDepth}`);
    else console.log(`table not ready for ${area}`);
    super.changed(area);
  }
}

class Eager extends Widget {
  #count = 1;
  readonly #seen = new Set<string>();
  #label = "eager";
  #areas: string[] = [];

  protected override changed(area: string): void {
    for (const attempt of ["read", "write", "compound", "label", "areas"]) {
      try {
        if (attempt === "read") console.log(this.#count);
        else if (attempt === "write") this.#count = 2;
        else if (attempt === "compound") this.#count += 1;
        else if (attempt === "label") this.#label = `${area} label`;
        else this.#areas = [area];
        console.log(`eager ${attempt} succeeded`);
      } catch (error) {
        console.log(`${area} ${attempt}:`, error instanceof TypeError, (error as Error).message);
      }
    }
    console.log(`#seen present: ${#seen in this}`);
  }

  report(): string {
    this.#seen.add("report");
    this.#label = `${this.#label} (${this.name})`;
    this.#areas = [...this.#areas, "report"];
    return `${this.#label} count ${this.#count}, seen ${[...this.#seen].join(",")}, areas ${this.#areas.join(",")}`;
  }
}

new Table();
const eager = new Eager("eager");
console.log(eager.report());

// A generic class and a mixin's class get the same installation order.
class Pending<T> extends Widget {
  #value?: T;
  protected override changed(area: string): void {
    try {
      console.log(`pending ${area}`, this.#value);
    } catch (error) {
      console.log(`pending ${area}:`, (error as Error).message);
    }
  }
  settle(value: T): T | undefined {
    this.#value = value;
    return this.#value;
  }
}

type Ctor<T = object> = new (...args: any[]) => T;
function Tracked<B extends Ctor<Widget>>(Base: B) {
  return class extends Base {
    #log: string[] = [];
    protected override changed(area: string): void {
      if (#log in this) this.#log.push(area);
      else console.log(`tracked not ready for ${area}`);
    }
    log(): string {
      this.changed("log");
      return this.#log.join(",");
    }
  };
}

console.log(new Pending<number>("pending").settle(4));
const TrackedWidget = Tracked(Widget);
console.log(new TrackedWidget("tracked").log());
