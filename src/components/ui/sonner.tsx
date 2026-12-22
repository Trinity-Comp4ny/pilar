import { useEffect, useRef } from "react";
import { Toaster as Sonner, toast, useSonner } from "sonner";
import { analytics } from "@/lib/analytics";

type ToasterProps = React.ComponentProps<typeof Sonner>;

/** Mede todo aviso de erro num ponto só, em vez de em cada tela. O texto só sai se estiver no código. */
function MedirAvisosDeErro() {
  const { toasts } = useSonner();
  const vistos = useRef(new Set<string | number>());
  useEffect(() => {
    for (const t of toasts) {
      if (t.type !== "error" || vistos.current.has(t.id)) continue;
      vistos.current.add(t.id);
      analytics.track("aviso_erro_exibido", { rotulo: typeof t.title === "string" ? t.title : null });
    }
  }, [toasts]);
  return null;
}

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <>
      <MedirAvisosDeErro />
      <Sonner
        theme="light"
        className="toaster group"
        closeButton
        mobileOffset={{ bottom: "calc(5rem + env(safe-area-inset-bottom))" }}
        toastOptions={{
          classNames: {
            toast: "group toast glass group-[.toaster]:text-foreground",
            description: "group-[.toast]:text-muted-foreground",
            actionButton:
              "group-[.toast]:!bg-brand group-[.toast]:!text-ink group-[.toast]:!rounded-control group-[.toast]:!px-3.5 group-[.toast]:!h-8 group-[.toast]:!text-sm group-[.toast]:!font-medium hover:group-[.toast]:!bg-brand/90",
            cancelButton:
              "group-[.toast]:!bg-muted group-[.toast]:!text-muted-foreground group-[.toast]:!rounded-control",
          },
        }}
        {...props}
      />
    </>
  );
};

export { Toaster, toast };
