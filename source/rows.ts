import type { MorphCSS } from "./types.ts";

type Scalar = string | number | boolean | null | undefined;
type Field<T> = (item: T) => Scalar;
type PlanResult = { html: string; css: string; turns: number };
class RenderedRows {
  #result: PlanResult;
  constructor(result: PlanResult) {
    this.#result = result;
  }
  static read(value: unknown) {
    return typeof value === "object" && value !== null && #result in value
      ? value.#result
      : undefined;
  }
}

export const rowSnapshot = RenderedRows.read;

/**
 * Compile a homogeneous list. Capture fixed CSS now and evaluate all field
 * selectors synchronously when the returned function receives the rows.
 * Like html, fields are raw markup. Use html for lazy or effectful values.
 */
export function compileRows<T>(
  parts: TemplateStringsArray,
  ...slots: (MorphCSS | Field<T>)[]
) {
  const fields: Field<T>[] = [];
  const text = [parts[0]];
  let style = "";
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (typeof slot === "function") {
      fields.push(slot);
      text.push(parts[i + 1]);
    } else {
      if (slot?.isCSS !== true) {
        throw new TypeError("Expected fixed CSS or a field selector");
      }
      text[fields.length] += slot.name + parts[i + 1];
      style += slot.str;
    }
  }
  return (items: readonly T[]) => {
    let html = "";
    const count = items.length;
    for (let i = 0; i < count; i++) {
      const item = items[i];
      html += text[0];
      for (let j = 0; j < fields.length; j++) {
        const field = fields[j];
        const value = field(item);
        if (value != null && value !== false) {
          if (
            typeof value !== "string" && typeof value !== "number" &&
            value !== true
          ) {
            throw new TypeError("Row fields must be scalar");
          }
          html += value;
        }
        html += text[j + 1];
      }
    }
    // Parallel rows share one completion boundary. Two turns per part,
    // the final template await, Promise.all reaction, then its consumer.
    return new RenderedRows({
      html,
      css: style.repeat(count),
      turns: count ? 2 * parts.length + 3 : 1,
    });
  };
}
