import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const ouvir = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/usePushNotificacoes", () => ({ usePushMensagensSW: ouvir }));

import { PushMensagensMount } from "./PushMensagensMount";

describe("PushMensagensMount", () => {
  it("liga o ouvinte do service worker sem desenhar nada", () => {
    const { container } = render(<PushMensagensMount />);
    expect(ouvir).toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
