import { createGuardianLink, removeGuardianLink } from "@/lib/guardian-links-cloud";
import { AccessWorkspace, type AccessProps } from "./AccessWorkspace";

export function AccessPanel(props: Omit<AccessProps, "operations" | "practice">) {
  return (
    <AccessWorkspace
      {...props}
      operations={{ create: createGuardianLink, remove: removeGuardianLink }}
    />
  );
}
