import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { destinoDePush } from "./destino.ts";

Deno.test("destinoDePush: só serviços de push conhecidos", () => {
  assertEquals(destinoDePush("https://fcm.googleapis.com/fcm/send/abc"), true);
  assertEquals(destinoDePush("https://updates.push.services.mozilla.com/wpush/v2/abc"), true);
  assertEquals(destinoDePush("https://web.push.apple.com/abc"), true);
  assertEquals(destinoDePush("https://wns2-by3p.notify.windows.com/w/?token=a"), true);
  assertEquals(destinoDePush("https://exemplo.invalid/x"), false);
  assertEquals(destinoDePush("https://fcm.googleapis.com.exemplo.invalid/x"), false);
  assertEquals(destinoDePush("http://fcm.googleapis.com/x"), false);
  assertEquals(destinoDePush("nada"), false);
});
