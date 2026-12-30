import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from "./dropdown-menu";

describe("DropdownMenu", () => {
  it("fica acima das janelas de diálogo, como o Popover", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem>Ver histórico</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
    expect(screen.getByRole("menu").className).toContain("z-80");
  });
});
