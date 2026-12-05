/* Private fields that construction can touch before their declaration
 * installs them.
 *
 * Node installs an instance's private fields one by one, in declaration
 * order, each as its initializer finishes; a derived class's fields come
 * after its base constructor returns. Until then the instance has no such
 * field: a read or a write throws a TypeError, and `#x in obj` answers
 * false. tsc does not check code that construction runs through `this`:
 *
 *   class Widget { constructor() { this.changed(); } changed(): void {} }
 *   class Table extends Widget {
 *     #depth = 0;
 *     changed(): void { if (#depth in this) console.log(this.#depth); }
 *   }
 *
 * nor a callback an earlier initializer hands to other code, which may call
 * it at once:
 *
 *   readonly #reset = new Command().onRun(() => this.reset()); // reads #panels
 *   readonly #panels = new Map<string, Panel>();
 *
 * When construction can reach such an access (construction-reads.ts
 * beforePrivateInitialization), the field gets a hidden installed word
 * beside its slot: 0 when the instance is allocated, 1 once the field's
 * initializer has run (lower-classes.ts fieldInitStmts). Every read and
 * write of the field tests the word and throws Node's TypeError while it is
 * 0, and `#x in obj` answers it. Fields construction cannot touch early keep
 * their plain slot and no word. */
import {
  F64,
  BOOL,
  VOID,
  type IrExpr,
  type IrFunction,
  type IrStmt,
  type IrType,
} from "../../ir/ir.js";
import { nodeThrowExpr } from "../../ir/build.js";
import { transformStmtList } from "../../ir/traverse.js";
import type { SrcLoc } from "../../ir/ir.js";
import type { Lowerer } from "./lowerer.js";

/** A field's installed word, and its spelling for error messages. */
export interface PrivateInstallGuard {
  /** The hidden F64 field: 0 until the private field is installed, then 1. */
  readonly guard: string;
  /** The private name as written (`#depth`), for Node's messages. */
  readonly sourceName: string;
}

/** The installed word's field name for the private field stored as `field`. */
export function privateInstallGuardName(field: string): string {
  return `%installed:${field}`;
}

/** Whether `obj`'s private field guarded by `guard` is installed. `obj`
 * must be safe to evaluate again (a local). */
export function privateInstalled(
  obj: IrExpr,
  className: string,
  guard: PrivateInstallGuard,
  loc: SrcLoc,
): IrExpr {
  return {
    kind: "bin",
    op: "!==",
    left: { kind: "fieldGet", obj, className, field: guard.guard, type: F64, loc },
    right: { kind: "numLit", value: 0, type: F64, loc },
    type: BOOL,
    loc,
  };
}

/** V8's messages for an access to a private field the object does not have. */
function readMessage(guard: PrivateInstallGuard): string {
  return `Cannot read private member ${guard.sourceName} from an object whose class did not declare it`;
}
function writeMessage(guard: PrivateInstallGuard): string {
  return `Cannot write private member ${guard.sourceName} to an object whose class did not declare it`;
}

/** Every guarded private field, by its stored name. Private names are keyed
 * by their declaration (private-field-names.ts), so one name is one field
 * whatever class a receiver's static type names. */
function guardedFields(lowerer: Lowerer): Map<string, PrivateInstallGuard> {
  const guards = new Map<string, PrivateInstallGuard>();
  for (const info of lowerer.classes.values())
    for (const [field, guard] of info.privateInstallGuards ?? []) guards.set(field, guard);
  return guards;
}

/** Tests the installed word before every read and write of a guarded
 * private field, in every function the lowering produced: the member reads
 * and writes, compound assignments and increments, and the reads of the
 * brand-checked helpers that serve untyped receivers. A field's own
 * initializer store (`define`) is its installation and is not tested.
 * Programs without a guarded field are not walked. */
export function guardUninstalledPrivateFields(lowerer: Lowerer, functions: IrFunction[]): void {
  const guards = guardedFields(lowerer);
  if (guards.size === 0) return;
  for (const fn of functions) {
    const local = (type: IrType, loc: SrcLoc): Extract<IrExpr, { kind: "varRef" }> => {
      const id = `%privateInstalled.${fn.locals.length}`;
      fn.locals.push({ id, name: id, type, mutable: false });
      return { kind: "varRef", localId: id, type, loc };
    };
    const checked = new Set<IrExpr | IrStmt>();
    fn.body = transformStmtList(fn.body, {
      stmt: (statement) => {
        if (statement.kind !== "fieldSet" || statement.define === true || checked.has(statement))
          return statement;
        const guard = guards.get(statement.field);
        if (guard === undefined) return statement;
        // Node evaluates the receiver and the value, then finds the field
        // missing.
        const loc = statement.loc;
        const obj = local(statement.obj.type, loc);
        const value = local(statement.value.type, loc);
        const write: IrStmt = { ...statement, obj, value };
        checked.add(write);
        return {
          kind: "block",
          body: [
            { kind: "varDecl", localId: obj.localId, init: statement.obj, loc },
            { kind: "varDecl", localId: value.localId, init: statement.value, loc },
            {
              kind: "if",
              cond: {
                kind: "unary",
                op: "!",
                operand: privateInstalled(obj, statement.className, guard, loc),
                type: BOOL,
                loc,
              },
              then: [
                {
                  kind: "exprStmt",
                  expr: nodeThrowExpr(1, "", writeMessage(guard), VOID, loc),
                  loc,
                },
              ],
              else_: null,
              loc,
            },
            write,
          ],
          loc,
        };
      },
      expr: (e) => {
        if ((e.kind !== "fieldGet" && e.kind !== "fieldIncDec") || checked.has(e)) return e;
        const guard = guards.get(e.field);
        if (guard === undefined) return e;
        const loc = e.loc;
        const obj = local(e.obj.type, loc);
        const access: IrExpr = { ...e, obj };
        checked.add(access);
        return {
          kind: "seqExpr",
          stmts: [{ kind: "varDecl", localId: obj.localId, init: e.obj, loc }],
          result: {
            kind: "ternary",
            cond: privateInstalled(obj, e.className, guard, loc),
            then: access,
            else_: nodeThrowExpr(1, "", readMessage(guard), e.type, loc),
            type: e.type,
            loc,
          },
          type: e.type,
          loc,
        };
      },
    });
  }
}
