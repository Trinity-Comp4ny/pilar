import { fireEvent } from "@testing-library/react";

/** Digita no `DatePicker` como a pessoa faz: entra no campo, escreve dd/mm/aaaa e sai. */
export function digitarData(campo: HTMLElement, iso: string) {
  fireEvent.focus(campo);
  fireEvent.change(campo, { target: { value: iso.split("-").reverse().join("/") } });
  fireEvent.blur(campo);
}
