import { describe, expect, it } from "vitest";
import { urlHttp } from "./urlSegura";

describe("urlHttp", () => {
  it("aceita http e https", () => {
    expect(urlHttp("https://drive.google.com/file/d/1")).toBe("https://drive.google.com/file/d/1");
    expect(urlHttp("http://exemplo.com.br/nota")).toBe("http://exemplo.com.br/nota");
  });
  it("assume https quando falta o esquema", () => {
    expect(urlHttp("drive.google.com/file/d/1")).toBe("https://drive.google.com/file/d/1");
    expect(urlHttp("exemplo.com:8080/nota")).toBe("https://exemplo.com:8080/nota");
  });
  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<b>x</b>",
    "vbscript:x",
    "file:///etc/passwd",
    "java\nscript:alert(1)",
  ])("recusa %s", (v) => {
    expect(urlHttp(v)).toBeNull();
  });
  it("vazio e nulo viram null", () => {
    expect(urlHttp("")).toBeNull();
    expect(urlHttp("   ")).toBeNull();
    expect(urlHttp(null)).toBeNull();
    expect(urlHttp(undefined)).toBeNull();
  });
});
